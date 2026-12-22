// @file A body's caves drawn (notes WORLD.md §7, decision 0023): the cave floor (faces out), the stalactite ceiling
// (faces in, toward the floor) and each cave's (pocket's) own liquid, all on the surface grid's own triangles, so the
// floor, the ceiling and the surface (with its holes cut by renderCave_surfaceTriangles) close up without seams.
// Plain data in (radii per cell), so the game (renderTerrain) and the planet lab draw caves the same way.
import * as THREE from 'three';
import { renderCaveLight_glow, renderCaveLight_material, renderCaveLight_openness } from './renderCaveLight';
import { renderLiquid_PRESETS, renderLiquid_seaGeometry, renderLiquid_seaMaterial } from './renderLiquid';

/** What lies under a cell (the game's worldCave_KIND): rock, open cave, hole (open to the sky), edge (floor = ceiling). */
export const renderCave_KIND = { rock: 0, open: 1, hole: 2, edge: 3 } as const;

export interface RenderCaveInput {
  /** Unit direction per cell (3 floats each). */
  directions: Float32Array;
  /** The surface grid's triangles (3 cell ids each, counter-clockwise seen from outside). */
  triangles: Uint32Array;
  /** renderCave_KIND per cell. */
  kind: Uint8Array;
  /** Cave floor and ceiling per cell: distance from the body's center (world units). */
  floor: Float32Array;
  ceiling: Float32Array;
  /** Cave (pocket, not cave system) id per cell (-1 none): which liquid patch a cell's floor belongs to. */
  pocket: Int16Array;
  /** Per cave (pocket): its liquid's radius and preset (renderLiquid.config.json), or null for none. */
  seas: ({ radius: number; preset: string; tideResponse?: number; tideReach?: number } | null)[];
  /** The game: daylight only near the holes, lava lights the rock (renderCaveLight). Missing: evenly lit (the planet lab's sections). */
  dark?: boolean;
  floorColor: number;
  ceilingColor: number;
}

/** The surface's triangles without the holes: every triangle touching a hole cell is left out. */
export function renderCave_surfaceTriangles(triangles: Uint32Array, kind: Uint8Array | null | undefined): Uint32Array {
  if (!kind) return triangles;
  const kept: number[] = [];
  const H = renderCave_KIND.hole;
  for (let t = 0; t < triangles.length; t += 3) {
    const a = triangles[t], b = triangles[t + 1], c = triangles[t + 2];
    if (kind[a] !== H && kind[b] !== H && kind[c] !== H) kept.push(a, b, c);
  }
  return Uint32Array.from(kept);
}

/** The triangles closing the planet's rock: the surface without its holes, the cave floors (faces out) and ceilings (faces in). */
export function renderCave_rockTriangles(triangles: Uint32Array, kind: Uint8Array): { surface: Uint32Array; floor: number[]; ceiling: number[] } {
  const K = renderCave_KIND;
  const floor: number[] = [];
  const ceiling: number[] = [];
  for (let t = 0; t < triangles.length; t += 3) {
    const a = triangles[t], b = triangles[t + 1], c = triangles[t + 2];
    const ka = kind[a], kb = kind[b], kc = kind[c];
    if (ka === K.rock || kb === K.rock || kc === K.rock) continue;
    const opens = ka === K.open || kb === K.open || kc === K.open;
    // The floor shows under open cave and holes; the ceiling over open cave only (a hole is the sky).
    if (opens || ka === K.hole || kb === K.hole || kc === K.hole) floor.push(a, b, c);
    if (opens && ka !== K.hole && kb !== K.hole && kc !== K.hole) ceiling.push(a, c, b); // faces inward
  }
  return { surface: renderCave_surfaceTriangles(triangles, kind), floor, ceiling };
}

/** The triangles the sea may cover: none touching a dry cave's hole or rim (`dry` per cell), which lie below its level. */
export function renderCave_seaTriangles(triangles: Uint32Array, dry: Uint8Array | null | undefined): Uint32Array {
  if (!dry) return triangles;
  const kept: number[] = [];
  for (let t = 0; t < triangles.length; t += 3) {
    const a = triangles[t], b = triangles[t + 1], c = triangles[t + 2];
    if (!dry[a] && !dry[b] && !dry[c]) kept.push(a, b, c);
  }
  return Uint32Array.from(kept);
}

/** Floor, ceiling and liquids of every cave. */
export function renderCave_build(input: RenderCaveInput): THREE.Group {
  const group = new THREE.Group();
  group.name = 'caves';
  const { kind, triangles } = input;
  const { floor: floorTriangles, ceiling: ceilingTriangles } = renderCave_rockTriangles(triangles, kind);
  const open = input.dark ? renderCaveLight_openness(triangles, kind) : null;
  const floor = renderCave_mesh(input, input.floor, floorTriangles, input.floorColor, 0.9, open);
  floor.name = 'caveFloor';
  const ceiling = renderCave_mesh(input, input.ceiling, ceilingTriangles, input.ceilingColor, 0.75, open);
  ceiling.name = 'caveCeiling';
  group.add(floor, ceiling);

  // Each cave's liquid: the liquid shader over that cave's floor triangles, cut at its own shore.
  input.seas.forEach((sea, id) => {
    if (!sea) return;
    const own: number[] = [];
    for (let t = 0; t < floorTriangles.length; t += 3) {
      if (input.pocket[floorTriangles[t]] === id || input.pocket[floorTriangles[t + 1]] === id || input.pocket[floorTriangles[t + 2]] === id) {
        own.push(floorTriangles[t], floorTriangles[t + 1], floorTriangles[t + 2]);
      }
    }
    if (own.length === 0) return;
    const look = renderLiquid_PRESETS[sea.preset] ?? renderLiquid_PRESETS.seaWater;
    const material = renderLiquid_seaMaterial(look, 8);
    material.uniforms.uTideResponse.value = sea.tideResponse ?? 1;
    const liquid = new THREE.Mesh(renderLiquid_seaGeometry(input.directions, Uint32Array.from(own), input.floor, sea.radius, sea.tideReach ?? 0), material);
    if (open) {
      liquid.geometry.setAttribute('aOpen', new THREE.BufferAttribute(open, 1));
      material.defines.CAVE = 1;
    }
    liquid.name = 'caveSea';
    liquid.renderOrder = 2;
    group.add(liquid);
  });
  return group;
}

/** One cave surface: a vertex per cell at `radii`, the given triangles, a color shaded a little by depth. */
function renderCave_mesh(input: RenderCaveInput, radii: Float32Array, triangles: number[], hex: number, light: number, open: Float32Array | null): THREE.Mesh {
  const n = radii.length;
  const position = new Float32Array(n * 3);
  const colors = new Float32Array(n * 3);
  const base = new THREE.Color(hex);
  let mean = 0;
  let count = 0;
  for (let c = 0; c < n; c++) if (input.kind[c] !== renderCave_KIND.rock) (mean += radii[c], count++);
  mean = count > 0 ? mean / count : 0;
  for (let c = 0; c < n; c++) {
    for (let k = 0; k < 3; k++) position[c * 3 + k] = input.directions[c * 3 + k] * radii[c];
    const shade = light * (1 + Math.max(-0.25, Math.min(0.25, (radii[c] - mean) * 0.25)));
    colors.set([base.r * shade, base.g * shade, base.b * shade], c * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  if (open) {
    geometry.setAttribute('aOpen', new THREE.BufferAttribute(open, 1));
    geometry.setAttribute('aGlow', new THREE.BufferAttribute(renderCave_glow(input, radii), 3));
    renderCaveLight_material(material);
  }
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Light on each cell's rock from its cave's glowing liquid (lava): its color, weaker with the height over it. */
function renderCave_glow(input: RenderCaveInput, radii: Float32Array): Float32Array {
  const glow = new Float32Array(radii.length * 3);
  const color = new THREE.Color();
  for (let c = 0; c < radii.length; c++) {
    const sea = input.seas[input.pocket[c]];
    const look = sea ? renderLiquid_PRESETS[sea.preset] : undefined;
    if (!sea || !look || look.emissive <= 0) continue;
    color.set(look.emissiveColor).multiplyScalar(renderCaveLight_glow(radii[c] - sea.radius));
    color.toArray(glow, c * 3);
  }
  return glow;
}
