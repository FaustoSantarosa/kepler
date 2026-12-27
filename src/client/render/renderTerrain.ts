// @file The planet's ground drawn from the grid: one vertex per cell, the icosphere's triangles (holes cut out), colors
// per material and height; the caves under it (renderCave); its sea (renderLiquid's shader over the whole sphere) and cloud shell.
import * as THREE from 'three';
import { renderCaveMask_build } from './renderCaveMask';
import { renderCave_build, renderCave_seaTriangles, renderCave_surfaceTriangles } from './renderCave';
import { renderRelief_apply } from './renderRelief';
import { type RenderIceInput, renderIce_onSea, renderIce_sheet } from './renderIce';
import { renderLiquid_PRESETS, renderLiquid_seaGeometry, renderLiquid_seaMaterial } from './renderLiquid';

/**
 * Seas here are a few z units deep (half under 0.1 units on some planets); the liquid presets are tuned for the lab's
 * basin, so the sea's depth counts 8 times over for its color, foam and calm.
 */
const SEA_DEPTH_SCALE = 8;

export interface RenderTerrainInput {
  radius: number;
  zUnitSize: number;
  positions: Int32Array;
  positionScale: number;
  triangles: Uint32Array;
  ground: Int16Array;
  material: Uint8Array;
  /** Colors per material id (0xRRGGBB). Missing ids use the first. */
  palette: number[];
  /** Water surface height in z units, or null for no sea. */
  seaLevel: number | null;
  /** The sea's liquid preset (renderLiquid.config.json: water, methane, lava); default water. */
  liquid?: string;
  /** Highest the tide lifts the sea (world units), so the shore it floods is drawn too. */
  tideReach?: number;
  /** How strongly the sea's liquid answers the tide (worldTide_response / 100; default 1). */
  tideResponse?: number;
  /** The ice that comes and goes over the sea; missing = none. */
  ice?: RenderIceInput;
  /** Ceiling layers above (cloud tops), drawn as a faint shell; null = none. */
  cloudLevel: number | null;
  /** Optional per cell [r, g, b, amount 0..1]: a color mixed into the ground (grass over it). */
  tint?: Float32Array;
  /** The caves under the ground (z units; renderCave_KIND per cell); missing = none. */
  cave?: RenderTerrainCave;
  /** Seen from space only (another planet or moon, renderBodies): no rock mask and no relief, which belong to the planet stood on. */
  far?: boolean;
  /** The caves come later (renderTerrain_addCaves, on approach): until then the ground is drawn without holes. */
  cavesLater?: boolean;
}

export interface RenderTerrainCave {
  kind: Uint8Array;
  floor: Int16Array;
  ceiling: Int16Array;
  /** Cave (pocket) id per cell, -1 none: the index into `seas`. */
  pocket: Int16Array;
  /** 1 where the surface lies below the sea's level but stays dry (holes, rims). */
  dry: Uint8Array;
  seas: ({ level: number; preset: string; tideResponse: number } | null)[];
}

/** Unit vector of a cell (float, for drawing). */
export function renderTerrain_cellDirection(input: Pick<RenderTerrainInput, 'positions' | 'positionScale'>, cell: number): THREE.Vector3 {
  const p = input.positions;
  return new THREE.Vector3(p[cell * 3], p[cell * 3 + 1], p[cell * 3 + 2]).divideScalar(input.positionScale).normalize();
}

export function renderTerrain_build(input: RenderTerrainInput): THREE.Group {
  const group = new THREE.Group();
  const cellCount = input.ground.length;
  const vertices = new Float32Array(cellCount * 3);
  const colors = new Float32Array(cellCount * 3);
  const color = new THREE.Color();
  for (let c = 0; c < cellCount; c++) {
    const dir = renderTerrain_cellDirection(input, c);
    const r = input.radius + input.ground[c] * input.zUnitSize;
    vertices.set([dir.x * r, dir.y * r, dir.z * r], c * 3);
    color.setHex(input.palette[input.material[c]] ?? input.palette[0]);
    const tint = input.tint;
    if (tint && tint[c * 4 + 3] > 0) color.lerp(new THREE.Color(tint[c * 4], tint[c * 4 + 1], tint[c * 4 + 2]), tint[c * 4 + 3]);
    const shade = 0.85 + Math.min(0.3, Math.max(-0.3, input.ground[c] / 400));
    colors.set([color.r * shade, color.g * shade, color.b * shade], c * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(new THREE.BufferAttribute(input.cavesLater ? input.triangles : renderCave_surfaceTriangles(input.triangles, input.cave?.kind), 1));
  geometry.computeVertexNormals();
  const ground = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  ground.castShadow = true; // hills shade valleys, and the planet itself makes night
  ground.receiveShadow = true;
  if (!input.far) renderRelief_apply(ground);
  group.add(ground);

  if (input.seaLevel !== null) {
    // The sea: the liquid shader over the whole sphere, its shore cut along the ground's own triangles.
    const directions = new Float32Array(cellCount * 3);
    const heights = new Float32Array(cellCount);
    for (let c = 0; c < cellCount; c++) {
      const dir = renderTerrain_cellDirection(input, c);
      directions.set([dir.x, dir.y, dir.z], c * 3);
      heights[c] = input.radius + input.ground[c] * input.zUnitSize;
    }
    const seaRadius = input.radius + input.seaLevel * input.zUnitSize;
    const look = renderLiquid_PRESETS[input.liquid ?? 'seaWater'] ?? renderLiquid_PRESETS.seaWater;
    const sea = new THREE.Mesh(renderLiquid_seaGeometry(directions, renderCave_seaTriangles(input.triangles, input.cave?.dry), heights, seaRadius, (input.tideReach ?? 0) + 0.1), renderLiquid_seaMaterial(look, SEA_DEPTH_SCALE));
    (sea.material as THREE.ShaderMaterial).uniforms.uTideResponse.value = input.tideResponse ?? 1;
    sea.renderOrder = 2;
    group.add(sea);
    if (input.ice) {
      renderIce_onSea(sea, input.ice);
      group.add(renderIce_sheet(input, input.ice, directions));
    }
  }
  if (input.cave && !input.cavesLater) group.add(renderTerrain_caves(input, input.cave));
  if (input.cloudLevel !== null) {
    const clouds = new THREE.Mesh(
      new THREE.IcosahedronGeometry(input.radius + input.cloudLevel * input.zUnitSize, 3),
      new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, side: THREE.BackSide, depthWrite: false }),
    );
    group.add(clouds);
  }
  return group;
}

/** The caves of a planet built with `cavesLater`: its ground's holes cut, floors, ceilings and liquids under it. */
export function renderTerrain_addCaves(group: THREE.Group, input: RenderTerrainInput): void {
  if (!input.cave) return;
  const ground = (group.children[0] as THREE.Mesh).geometry; // renderTerrain_build adds it first
  ground.dispose(); // sent to the graphics card again with the holes
  ground.setIndex(new THREE.BufferAttribute(renderCave_surfaceTriangles(input.triangles, input.cave.kind), 1));
  ground.computeVertexNormals();
  group.add(renderTerrain_caves(input, input.cave));
}

/** The caves under the ground, in the surface's frame (renderCave), colored as the planet's rock. */
export function renderTerrain_caves(input: RenderTerrainInput, cave: RenderTerrainCave): THREE.Group {
  const n = input.ground.length;
  const directions = new Float32Array(n * 3);
  const floor = new Float32Array(n);
  const ceiling = new Float32Array(n);
  const surface = new Float32Array(n);
  for (let c = 0; c < n; c++) {
    const dir = renderTerrain_cellDirection(input, c);
    directions.set([dir.x, dir.y, dir.z], c * 3);
    surface[c] = input.radius + input.ground[c] * input.zUnitSize;
    floor[c] = input.radius + cave.floor[c] * input.zUnitSize;
    ceiling[c] = input.radius + cave.ceiling[c] * input.zUnitSize;
  }
  const rock = input.palette[ROCK_MATERIAL] ?? input.palette[0];
  const pull = (input.tideReach ?? 0) / (input.tideResponse || 1); // the tide's reach for a liquid answering fully
  const caves = renderCave_build({
    directions, triangles: input.triangles, kind: cave.kind, floor, ceiling, pocket: cave.pocket,
    seas: cave.seas.map((sea) => (sea ? { radius: input.radius + sea.level * input.zUnitSize, preset: sea.preset, tideResponse: sea.tideResponse, tideReach: pull * sea.tideResponse } : null)),
    floorColor: rock, ceilingColor: new THREE.Color(rock).multiplyScalar(0.8).getHex(),
    dark: true,
  });
  if (input.far) return caves;
  for (const name of ['caveFloor', 'caveCeiling']) renderRelief_apply(caves.getObjectByName(name) as THREE.Mesh);
  caves.add(renderCaveMask_build(directions, input.triangles, cave.kind, surface, floor, ceiling));
  return caves;
}

/** The rock material's color id (the game's worldPlanet_MATERIAL.rock). */
const ROCK_MATERIAL = 2;
