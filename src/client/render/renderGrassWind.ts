// @file The one wind that bends all grass: a vertex-shader patch for grass materials (drawn and shadow depth) and its uniforms.
//
// Wind: one uniform for all grass (direction in world space, strength, time); each kind sways by its own height and
// stiffness, more toward the tip. The same patch goes on the shadow depth material, so shadows sway with their blades.
import * as THREE from 'three';
import type { RenderGrassShapeKind } from './renderGrassShape';

const uniforms = {
  uTime: { value: 0 },
  /** World-space wind direction times strength (0 = calm). */
  uWind: { value: new THREE.Vector3(1, 0, 0.3) },
};

/** Wind strength 0..1 (0 without air). */
export function renderGrassWind_set(windStrength: number): void {
  uniforms.uWind.value.setLength(Math.max(0.0001, windStrength));
}

/** The wind now (world space, length = strength 0..1), for other drifting things (renderParticles). */
export function renderGrassWind_vector(target: THREE.Vector3): THREE.Vector3 {
  return target.copy(uniforms.uWind.value).setLength(uniforms.uWind.value.length() < 0.001 ? 0 : uniforms.uWind.value.length());
}

/** The weather's wind where the viewer stands (world space, length = strength, 1 = 100 %); null = no weather. */
let target: THREE.Vector3 | null = null;

/** Sets (or clears) the weather's wind; the grass follows it with small gusts. */
export function renderGrassWind_setTarget(wind: THREE.Vector3 | null): void {
  if (!wind) target = null;
  else (target ??= new THREE.Vector3()).copy(wind).clampLength(0, 1.6);
}

/** Each frame: advance the wind (the weather's, with gusts; without weather it turns slowly round). */
export function renderGrassWind_tick(dt: number): void {
  uniforms.uTime.value += dt;
  const t = uniforms.uTime.value;
  if (target) {
    const gust = 1 + 0.25 * Math.sin(t * 1.3) * Math.sin(t * 0.37);
    uniforms.uWind.value.copy(target).multiplyScalar(gust);
    if (uniforms.uWind.value.lengthSq() < 1e-8) uniforms.uWind.value.set(0.0001, 0, 0);
    return;
  }
  const strength = uniforms.uWind.value.length();
  uniforms.uWind.value.set(Math.cos(t * 0.05), Math.sin(t * 0.035) * 0.4, Math.sin(t * 0.05)).setLength(strength);
}

/** What a kind's tufts write into shadow maps: their depth, bent by the same wind as their blades. */
export function renderGrassWind_depthMaterial(kind: RenderGrassShapeKind): THREE.MeshDepthMaterial {
  const depth = new THREE.MeshDepthMaterial(); // as three.js's own shadow depth material
  renderGrassWind_apply(depth, renderGrassWind_sway(kind));
  return depth;
}

/** How far a tip moves in full wind: taller grass moves more, stiff grass less. */
export function renderGrassWind_sway(kind: RenderGrassShapeKind): number {
  return 0.55 * (kind.height / 100) * (1.25 - kind.stiffness / 100);
}

/** Bends a material's vertices with the wind (more toward the tip, by the geometry's `along`), `sway` = tip reach. */
export function renderGrassWind_apply(material: THREE.Material, sway: number): void {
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
