// @file Grass tufts: a group of leaf blades sharing one dome-shaped normal field, bent by one global wind in the vertex shader.
// The planet's grass is one instanced mesh (thousands of tufts, one draw call).
//
// Shared normals: every vertex's normal points out of a soft dome over the tuft (not the blade's own face), so a tuft
// shades as one mass and all tufts light alike (RENDERING.md, "projected normals for foliage").
// Wind: one uniform for all grass (direction in world space, strength, time); blades bend more toward the tip.
import * as THREE from 'three';
import type { RenderTerrainInput } from './renderTerrain';
import { renderTerrain_cellDirection } from './renderTerrain';

const BLADES = 9;
const HEIGHT = 0.32;

const uniforms = {
  uTime: { value: 0 },
  /** World-space wind direction times strength (0 = calm). */
  uWind: { value: new THREE.Vector3(1, 0, 0.3) },
};

let geometry: THREE.BufferGeometry | null = null;
let material: THREE.MeshStandardMaterial | null = null;

/** One tuft (origin at its root, +Y up). All tufts share the geometry and the material. */
export function renderGrass_build(): THREE.Object3D {
  const mesh = new THREE.Mesh(renderGrass_geometry(), renderGrass_material());
  mesh.userData.noShadowCast = true; // many thin blades: receive shadows only
  return mesh;
}

/** All the planet's grass: `grass[cell]` tufts per cell, each turned, shifted and sized by a hash of the cell (drawing only). */
export function renderGrass_field(world: RenderTerrainInput, grass: Uint8Array): THREE.InstancedMesh | null {
  let total = 0;
  for (let c = 0; c < grass.length; c++) total += grass[c];
  if (total === 0) return null;
  const mesh = new THREE.InstancedMesh(renderGrass_geometry(), renderGrass_material(), total);
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const yAxis = new THREE.Vector3(0, 1, 0);
  const tangent = new THREE.Vector3();
  const bitangent = new THREE.Vector3();
  let i = 0;
  for (let c = 0; c < grass.length; c++) {
    if (grass[c] === 0) continue;
    const up = renderTerrain_cellDirection(world, c);
    tangent.set(Math.abs(up.y) < 0.9 ? 0 : 1, Math.abs(up.y) < 0.9 ? 1 : 0, 0).cross(up).normalize();
    bitangent.crossVectors(up, tangent);
    const radius = world.radius + world.ground[c] * world.zUnitSize - 0.04; // roots slightly in the ground (it is not flat)
    for (let k = 0; k < grass[c]; k++) {
      const h = renderGrass_hash(c * 4 + k);
      const angle = (h & 1023) / 1023 * Math.PI * 2;
      const distance = k === 0 && grass[c] === 1 ? 0.06 : 0.1 + ((h >> 10) & 255) / 255 * 0.12;
      position.copy(up).multiplyScalar(radius).addScaledVector(tangent, Math.cos(angle) * distance).addScaledVector(bitangent, Math.sin(angle) * distance);
      quaternion.setFromUnitVectors(yAxis, up);
      quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(yAxis, ((h >> 18) & 255) / 255 * Math.PI * 2));
      scale.setScalar(0.75 + ((h >> 26) & 31) / 31 * 0.55);
      mesh.setMatrixAt(i++, matrix.compose(position, quaternion, scale));
    }
  }
  mesh.receiveShadow = true;
  mesh.frustumCulled = false; // spread over the whole planet
  mesh.raycast = () => {}; // never blocks the camera
  return mesh;
}

function renderGrass_hash(n: number): number {
  let x = (n * 2654435761) >>> 0;
  x ^= x >>> 15;
  x = Math.imul(x, 2246822519) >>> 0;
  x ^= x >>> 13;
  return x >>> 0;
}

/** The planet's grass color and wind strength (0..1, 0 without air). */
export function renderGrass_setLook(color: number, windStrength: number): void {
  renderGrass_material().color.setHex(color);
  uniforms.uWind.value.setLength(Math.max(0.0001, windStrength));
}

/** Each frame: advance the wind (direction turns slowly so gusts come from changing sides). */
export function renderGrass_tick(dt: number): void {
  uniforms.uTime.value += dt;
  const t = uniforms.uTime.value * 0.05;
  const strength = uniforms.uWind.value.length();
  uniforms.uWind.value.set(Math.cos(t), Math.sin(t * 0.7) * 0.4, Math.sin(t)).setLength(strength);
}

function renderGrass_geometry(): THREE.BufferGeometry {
  if (geometry) return geometry;
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  let seed = 7;
  const renderGrass_rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const renderGrass_vertex = (x: number, y: number, z: number, shade: number) => {
    positions.push(x, y, z);
    // Dome normal: up, leaning outward with distance from the tuft's center.
    const n = new THREE.Vector3(x * 2.2, 1, z * 2.2).normalize();
    normals.push(n.x, n.y, n.z);
    colors.push(shade, shade, shade);
  };
  for (let i = 0; i < BLADES; i++) {
    const angle = (i / BLADES) * Math.PI * 2 + renderGrass_rand();
    const spread = 0.04 + renderGrass_rand() * 0.12;
    const cx = Math.cos(angle) * spread;
    const cz = Math.sin(angle) * spread;
    const height = HEIGHT * (0.6 + renderGrass_rand() * 0.6);
    const lean = 0.08 + renderGrass_rand() * 0.1;
    const width = 0.035 + renderGrass_rand() * 0.02;
    const side = angle + Math.PI / 2;
    const wx = Math.cos(side) * width;
    const wz = Math.sin(side) * width;
    // A leaf: wide base, pointed tip leaning outward. Darker at the root.
    renderGrass_vertex(cx - wx, 0, cz - wz, 0.55);
    renderGrass_vertex(cx + wx, 0, cz + wz, 0.55);
    renderGrass_vertex(cx + Math.cos(angle) * lean, height, cz + Math.sin(angle) * lean, 1.15);
  }
  geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeBoundingSphere();
  return geometry;
}

function renderGrass_material(): THREE.MeshStandardMaterial {
  if (material) return material;
  material = new THREE.MeshStandardMaterial({ color: 0x5a9a3a, vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uWind = uniforms.uWind;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform vec3 uWind;')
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
          float tip = clamp(position.y / ${HEIGHT.toFixed(3)}, 0.0, 1.5);
          float gust = 0.6 + 0.4 * sin(uTime * 1.3 + dot(root, vec3(0.7, 0.5, 0.9)));
          float flutter = sin(uTime * 7.0 + root.x * 3.0 + position.x * 20.0) * 0.15;
          transformed += localWind * (tip * tip) * 0.16 * (gust + flutter);
        }`,
      );
  };
  return material;
}
