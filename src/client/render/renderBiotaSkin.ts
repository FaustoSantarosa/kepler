// @file Lets the graphics card pose a species' hundreds of individuals: a material that bends each corner by its bone, read from the species' picture of motions (renderBiotaBake) at the moment that individual is in, fading over from what it did before. Its shadow bends the same way.
import * as THREE from 'three';
import type { RenderBiotaBake } from './renderBiotaBake';
import type { RenderBiotaGlowLook } from './renderBiotaGlow';
import { renderBiotaGlow_paint } from './renderBiotaGlow';
import { renderGlow_make } from './renderGlow';
import { renderSeeThrough_add } from './renderSeeThrough';

/** Seconds one motion takes to fade into the next. */
export const renderBiotaSkin_BLEND = 0.35;
/** The clock all individuals' motions are told by (renderThings'). */
const time = { value: 0 };

/** What an individual shows: [first row, rows (negative: once, then its last), when it began, rows a second]; what it showed before; when it changed. */
export interface RenderBiotaSkinPose {
  now: [number, number, number, number];
  before: [number, number, number, number];
  since: number;
  /** Not yet with the graphics card. */
  dirty: boolean;
}

const HEAD = `
attribute float biotaBone;
attribute vec4 biotaNow;
attribute vec4 biotaBefore;
attribute float biotaSince;
uniform highp sampler2D biotaPoses;
uniform float biotaTime;
mat4 biotaRow(float row) {
  ivec2 at = ivec2(int(biotaBone + 0.5) * 3, int(row + 0.5));
  return transpose(mat4(texelFetch(biotaPoses, at, 0), texelFetch(biotaPoses, at + ivec2(1, 0), 0), texelFetch(biotaPoses, at + ivec2(2, 0), 0), vec4(0.0, 0.0, 0.0, 1.0)));
}
mat4 biotaClip(vec4 clip) {
  float rows = max(1.0, abs(clip.y)); // none given (held things and stand-ins): the first row
  float at = max(0.0, (biotaTime - clip.z) * clip.w);
  at = clip.y > 0.0 ? mod(at, rows) : min(at, rows - 1.0);
  float row = min(floor(at), rows - 1.0);
  float next = clip.y > 0.0 ? mod(row + 1.0, rows) : min(row + 1.0, rows - 1.0);
  float share = at - row;
  return biotaRow(clip.x + row) * (1.0 - share) + biotaRow(clip.x + next) * share;
}`;
const MAIN = `void main() {
  mat4 biotaPose = biotaClip(biotaNow);
  float biotaShare = (biotaTime - biotaSince) / ${renderBiotaSkin_BLEND.toFixed(2)};
  if (biotaShare < 1.0 && abs(biotaBefore.y) > 0.5) biotaPose = biotaClip(biotaBefore) * (1.0 - max(0.0, biotaShare)) + biotaPose * max(0.0, biotaShare);`;

export function renderBiotaSkin_tick(clock: number): void {
  time.value = clock;
}

/** Bends a material by the species' motions, on top of what else was done to it. */
function renderBiotaSkin_bend<T extends THREE.Material>(material: T, bake: RenderBiotaBake): T {
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey;
  const poses = { value: bake.texture };
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.uniforms.biotaPoses = poses;
    shader.uniforms.biotaTime = time;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>${HEAD}`)
      .replace('void main() {', MAIN)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = mat3(biotaPose) * objectNormal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = (biotaPose * vec4(transformed, 1.0)).xyz;');
  };
  // One program for all species: only their picture differs.
  material.customProgramCacheKey = () => `${key.call(material)}|biota`;
  return material;
}

/** A species' material of a color, as renderModel_material's; `glow`: of one that glows (its shapes say where). */
export function renderBiotaSkin_material(color: number, bake: RenderBiotaBake, glow: RenderBiotaGlowLook | null = null): THREE.MeshStandardMaterial {
  const plain = renderSeeThrough_add(new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
  const material = renderBiotaSkin_bend(glow ? renderBiotaGlow_paint(plain, glow) : plain, bake);
  material.userData.own = true; // the species': freed with its batch
  return material;
}

/** The material of a species' halos: they go with its glowing parts. */
export function renderBiotaSkin_halo(bake: RenderBiotaBake): THREE.ShaderMaterial {
  const material = renderBiotaSkin_bend(renderGlow_make(), bake);
  material.userData.own = true;
  return material;
}

/** What it writes into shadow maps. */
export function renderBiotaSkin_depth(bake: RenderBiotaBake): THREE.MeshDepthMaterial {
  return renderBiotaSkin_bend(new THREE.MeshDepthMaterial(), bake);
}

/** Room for `count` individuals' motions, the same for all of a species' meshes. */
export function renderBiotaSkin_room(geometries: readonly THREE.BufferGeometry[], count: number): void {
  for (const [name, size] of [['biotaNow', 4], ['biotaBefore', 4], ['biotaSince', 1]] as const) {
    const attribute = new THREE.InstancedBufferAttribute(new Float32Array(count * size), size).setUsage(THREE.DynamicDrawUsage);
    for (const geometry of geometries) geometry.setAttribute(name, attribute);
  }
}

/** Writes individual `i`'s motion; renderBiotaSkin_send once all are written. */
export function renderBiotaSkin_write(geometry: THREE.BufferGeometry, i: number, pose: RenderBiotaSkinPose): void {
  (geometry.getAttribute('biotaNow').array as Float32Array).set(pose.now, i * 4);
  (geometry.getAttribute('biotaBefore').array as Float32Array).set(pose.before, i * 4);
  (geometry.getAttribute('biotaSince').array as Float32Array)[i] = pose.since;
  pose.dirty = false;
}

export function renderBiotaSkin_send(geometry: THREE.BufferGeometry): void {
  for (const name of ['biotaNow', 'biotaBefore', 'biotaSince']) (geometry.getAttribute(name) as THREE.InstancedBufferAttribute).needsUpdate = true;
}
