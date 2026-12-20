// @file The planet's grass: one instanced mesh per grass kind (blades + tip faces, two materials), bent by one global wind.
//
// Kinds come from the seed (gameGrass); their tuft geometry from renderGrassShape. Wind: one uniform for all grass
// (direction in world space, strength, time); each kind sways by its own height and stiffness, more toward the tip.
// The ground under grass takes the blades' color (renderGrass_groundTint), so a meadow looks full.
import * as THREE from 'three';
import type { RenderGrassShapeKind } from './renderGrassShape';
import { renderGrassShape_build } from './renderGrassShape';
import type { RenderTerrainInput } from './renderTerrain';
import { renderTerrain_cellDirection } from './renderTerrain';

export type RenderGrassKind = RenderGrassShapeKind;

/** The planet's grass: kinds, and per cell which kind (index + 1, 0 = none) and how many tufts. */
export interface RenderGrassField {
  kinds: RenderGrassKind[];
  kind: Uint8Array;
  count: Uint8Array;
}

const uniforms = {
  uTime: { value: 0 },
  /** World-space wind direction times strength (0 = calm). */
  uWind: { value: new THREE.Vector3(1, 0, 0.3) },
};

/** The look of a lone `grass` thing (lineups, a thing placed by hand). */
const DEFAULT_KIND: RenderGrassKind = {
  shapeSeed: 7, blades: 9, height: 32, width: 40, levels: 3, profile: 0, spread: 10, lean: 15, bend: 20, stiffness: 50,
  hue: 100, sat: 50, light: 40, tipShape: 0, tipEvery: 0, tipSize: 6, tipHue: 50, tipSat: 70, tipLight: 70, tipShine: 20,
};

/** What the last field built, freed when the planet changes. */
let built: { geometry: THREE.BufferGeometry; materials: THREE.Material[] }[] = [];

/** One tuft of the default kind. */
export function renderGrass_build(): THREE.Object3D {
  const mesh = new THREE.Mesh(renderGrassShape_build(DEFAULT_KIND), renderGrass_materials(DEFAULT_KIND));
  mesh.userData.noShadowCast = true; // many thin blades: receive shadows only
  return mesh;
}

/**
 * One cell's grass of a kind on flat ground (parametric lab): `count` tufts placed, turned and sized as on a planet
 * cell. Each tuft is its own mesh, blades and tips named for the hover text.
 */
export function renderGrass_patch(kind: RenderGrassKind, count: number, cell = 0): THREE.Group {
  const group = new THREE.Group();
  const geometry = renderGrassShape_build(kind);
  const materials = renderGrass_materials(kind);
  for (let t = 0; t < count; t++) {
    const at = renderGrass_tuft(cell, t, count);
    const mesh = new THREE.Mesh(geometry, materials);
    mesh.position.set(Math.cos(at.angle) * at.distance, 0, Math.sin(at.angle) * at.distance);
    mesh.rotation.y = at.twist;
    mesh.scale.setScalar(at.scale);
    mesh.name = `tuft${t + 1}`;
    mesh.userData.groupNames = ['blades', 'tips'];
    mesh.userData.noShadowCast = true;
    group.add(mesh);
  }
  return group;
}

/** All the planet's grass: one instanced mesh per kind; each tuft turned, shifted and sized by a hash of its cell. */
export function renderGrass_field(world: RenderTerrainInput, field: RenderGrassField): THREE.Group | null {
  for (const old of built) {
    old.geometry.dispose();
    for (const m of old.materials) m.dispose();
  }
  built = [];
  if (field.kinds.length === 0) return null;
  const group = new THREE.Group();
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const twist = new THREE.Quaternion();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const yAxis = new THREE.Vector3(0, 1, 0);
  const tangent = new THREE.Vector3();
  const bitangent = new THREE.Vector3();
  field.kinds.forEach((kind, k) => {
    let total = 0;
    for (let c = 0; c < field.kind.length; c++) if (field.kind[c] === k + 1) total += field.count[c];
    if (total === 0) return;
    const geometry = renderGrassShape_build(kind);
    const materials = renderGrass_materials(kind);
    built.push({ geometry, materials });
    const mesh = new THREE.InstancedMesh(geometry, materials, total);
    let i = 0;
    for (let c = 0; c < field.kind.length; c++) {
      if (field.kind[c] !== k + 1) continue;
      const up = renderTerrain_cellDirection(world, c);
      tangent.set(Math.abs(up.y) < 0.9 ? 0 : 1, Math.abs(up.y) < 0.9 ? 1 : 0, 0).cross(up).normalize();
      bitangent.crossVectors(up, tangent);
      const radius = world.radius + world.ground[c] * world.zUnitSize - 0.04; // roots slightly in the ground (it is not flat)
      const n = field.count[c];
      for (let t = 0; t < n; t++) {
        const at = renderGrass_tuft(c, t, n);
        position.copy(up).multiplyScalar(radius).addScaledVector(tangent, Math.cos(at.angle) * at.distance).addScaledVector(bitangent, Math.sin(at.angle) * at.distance);
        quaternion.setFromUnitVectors(yAxis, up).multiply(twist.setFromAxisAngle(yAxis, at.twist));
        scale.setScalar(at.scale);
        mesh.setMatrixAt(i++, matrix.compose(position, quaternion, scale));
      }
    }
    mesh.receiveShadow = true;
    mesh.userData.noShadowCast = true;
    mesh.frustumCulled = false; // spread over the whole planet
    mesh.raycast = () => {}; // never blocks the camera
    group.add(mesh);
  });
  return group;
}

/**
 * Per cell [r, g, b, amount] (0..1): the color the ground takes under grass (darker than the blades, like their roots)
 * and how much (more tufts = more), for renderTerrain.
 */
export function renderGrass_groundTint(field: RenderGrassField, cellCount: number): Float32Array {
  const tint = new Float32Array(cellCount * 4);
  const colors = field.kinds.map((k) => new THREE.Color().setHSL(k.hue / 360, k.sat / 100, (k.light / 100) * 0.75));
  for (let c = 0; c < cellCount; c++) {
    const kind = field.kind[c];
    if (kind === 0) continue;
    const color = colors[kind - 1];
    tint.set([color.r, color.g, color.b, Math.min(0.8, 0.45 + field.count[c] * 0.12)], c * 4);
  }
  return tint;
}

/** Wind strength 0..1 (0 without air). */
export function renderGrass_setWind(windStrength: number): void {
  uniforms.uWind.value.setLength(Math.max(0.0001, windStrength));
}

/** Each frame: advance the wind (direction turns slowly so gusts come from changing sides). */
export function renderGrass_tick(dt: number): void {
  uniforms.uTime.value += dt;
  const t = uniforms.uTime.value * 0.05;
  const strength = uniforms.uWind.value.length();
  uniforms.uWind.value.set(Math.cos(t), Math.sin(t * 0.7) * 0.4, Math.sin(t)).setLength(strength);
}

/** Where tuft t of the n on a cell sits (angle and distance from the cell's middle), its turn and its size. */
function renderGrass_tuft(cell: number, t: number, n: number): { angle: number; distance: number; twist: number; scale: number } {
  const h = renderGrass_hash(cell * 4 + t);
  return {
    angle: ((h & 1023) / 1023) * Math.PI * 2,
    distance: n === 1 ? 0.06 * ((h >> 10) & 3) : 0.1 + (((h >> 10) & 255) / 255) * 0.12,
    twist: (((h >> 18) & 255) / 255) * Math.PI * 2,
    scale: 0.75 + (((h >> 26) & 31) / 31) * 0.55,
  };
}

function renderGrass_hash(n: number): number {
  let x = (n * 2654435761) >>> 0;
  x ^= x >>> 15;
  x = Math.imul(x, 2246822519) >>> 0;
  x ^= x >>> 13;
  return x >>> 0;
}

/** [blade material, tip material] for a kind, both bent by the wind. */
function renderGrass_materials(kind: RenderGrassKind): THREE.MeshStandardMaterial[] {
  // How far a tip moves in full wind: taller grass moves more, stiff grass less.
  const sway = 0.55 * (kind.height / 100) * (1.25 - kind.stiffness / 100);
  const blade = new THREE.MeshStandardMaterial({
    color: new THREE.Color().setHSL(kind.hue / 360, kind.sat / 100, kind.light / 100),
    vertexColors: true, side: THREE.DoubleSide, roughness: 0.9,
  });
  const tipColor = new THREE.Color().setHSL(kind.tipHue / 360, kind.tipSat / 100, kind.tipLight / 100);
  const tip = new THREE.MeshStandardMaterial({
    color: tipColor, emissive: tipColor.clone().multiplyScalar(0.03), side: THREE.DoubleSide,
    roughness: 0.95 - (kind.tipShine / 100) * 0.7, metalness: 0,
  });
  for (const material of [blade, tip]) renderGrass_wind(material, sway);
  return [blade, tip];
}

function renderGrass_wind(material: THREE.MeshStandardMaterial, sway: number): void {
  const uSway = { value: sway };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uWind = uniforms.uWind;
    shader.uniforms.uSway = uSway;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform vec3 uWind;\nuniform float uSway;\nattribute float along;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          mat4 tuftMatrix = modelMatrix;
          #ifdef USE_INSTANCING
            tuftMatrix = modelMatrix * instanceMatrix;
          #endif
          vec3 root = (tuftMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          // World wind into this tuft's frame, keeping only the sideways part (local XZ).
          vec3 localWind = (vec4(uWind, 0.0) * tuftMatrix).xyz;
          localWind.y = 0.0;
          float gust = 0.6 + 0.4 * sin(uTime * 1.3 + dot(root, vec3(0.7, 0.5, 0.9)));
          float flutter = sin(uTime * 7.0 + root.x * 3.0 + position.x * 20.0) * 0.15;
          vec3 push = localWind * (along * along) * uSway * (gust + flutter);
          transformed += push;
          transformed.y -= dot(push, push) * 1.5; // a bent blade gets lower, not longer
        }`,
      );
  };
  material.customProgramCacheKey = () => 'grassWind';
}
