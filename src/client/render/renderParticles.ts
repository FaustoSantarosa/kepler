// @file Particle systems for drawing only: small instanced spheres puffed out of sources that push out, slow down, rise or fall, drift with the wind, change color and fade.
//
// Each browser makes its own particles with Math.random from what it already draws (a firing thruster, …): nothing
// here is in the game state or sent over the network, so two players see different puffs from the same thruster.
// Every kind of particle is a named entry in renderParticles.config.json (tuned in the parametric lab, decision 0013).
// A user (renderGas for the jetpack) makes a system from its kind and a material, calls renderParticles_emit for each
// source every frame, then renderParticles_update once. Per particle the mesh carries two instanced attributes for the
// material: `tint` (rgb color and opacity at its age) and `center` (the middle of its source's particles: a plume, so a
// plume can shade as one soft mass).
import * as THREE from 'three';
import { renderGrassWind_vector } from './renderGrassWind';
import config from './renderParticles.config.json';
import { renderUpload_first } from './renderUpload';

/** How one kind of particle looks and moves. Pairs are [lowest, highest] (each particle picks at random between them) or [start, end] of its life. */
export interface RenderParticlesKind {
  /** Most particles alive at once (the instanced mesh's size). */
  max: number;
  /** Particles per second per source (at strength 1). */
  rate: number;
  /** Life (seconds). */
  life: [number, number];
  /** Biggest radius (units, for a source drawn at size 1). */
  size: [number, number];
  /** Push-out speed along the source's direction (units/s, for a source drawn at size 1, at strength 1). */
  speed: [number, number];
  /** How fast they slow (per second); also caps rising or falling at rise / drag. */
  drag: number;
  /** Random sideways push (units/s, for a source drawn at size 1). */
  spread: number;
  /** Size over life: radius × sin(π·t)^swell (smaller = grows faster and stays big longer). */
  swell: number;
  /** Push up (+, smoke) or down (−, dust, gravity) away from the planet's center (units/s²). */
  rise: number;
  /** Drift with the planet's wind (the one the grass sways in), units/s at full wind; 0 = none. */
  wind: number;
  /** Roundness of the spheres (subdivisions; default 1, enough for small puffs). */
  detail?: number;
  /** Color at birth and at death, 0..255 each. */
  colorStart: [number, number, number];
  colorEnd: [number, number, number];
  /** Opacity at birth and at death (0..1). */
  opacity: [number, number];
}

/** The config file: one kind per name. */
export type RenderParticlesConfig = Record<string, RenderParticlesKind>;

/** The kinds as they are in the config file. */
export const renderParticles_KINDS = config as unknown as RenderParticlesConfig;

interface RenderParticlesOne {
  at: THREE.Vector3;
  velocity: THREE.Vector3;
  age: number;
  life: number;
  size: number;
  source: object;
}

export interface RenderParticles {
  kind: RenderParticlesKind;
  mesh: THREE.InstancedMesh;
  list: RenderParticlesOne[];
  /** Fractional particles owed per source. */
  owed: WeakMap<object, number>;
}

const scratch = new THREE.Matrix4();
const one = new THREE.Quaternion();
const scale = new THREE.Vector3();
const up = new THREE.Vector3();
const wind = new THREE.Vector3();
const toLocal = new THREE.Quaternion();
const start = new THREE.Color();
const end = new THREE.Color();

/** A system whose particles live in `parent`'s frame (its origin is the planet's center: "up" points away from it). */
export function renderParticles_create(parent: THREE.Object3D, kind: RenderParticlesKind, material: THREE.Material): RenderParticles {
  const geometry = new THREE.IcosahedronGeometry(1, kind.detail ?? 1);
  geometry.setAttribute('center', new THREE.InstancedBufferAttribute(new Float32Array(kind.max * 3), 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('tint', new THREE.InstancedBufferAttribute(new Float32Array(kind.max * 4), 4).setUsage(THREE.DynamicDrawUsage));
  const mesh = new THREE.InstancedMesh(geometry, material, kind.max);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  parent.add(mesh);
  return { kind, mesh, list: [], owed: new WeakMap() };
}

/** Removes the system's mesh and frees its buffers. */
export function renderParticles_dispose(system: RenderParticles): void {
  system.mesh.removeFromParent();
  system.mesh.geometry.dispose();
  system.mesh.dispose();
  system.list.length = 0;
}

/**
 * New particles from one source this frame: `at` and `direction` (unit) in the parent's frame, `size` scales size,
 * speed and spread, `strength` scales how many and how fast (0 = none, 1 = as in the config, more = a burst).
 * `source` is any object that stays the same from frame to frame (it keeps fractional particles owed and groups the plume).
 * `cone` (radians): each particle's own direction lies within this half-angle of `direction` (0 = all along it).
 * `carry`: the source's own velocity (parent frame, units/s), given to every new particle (a moving ship's puffs).
 */
export function renderParticles_emit(system: RenderParticles, source: object, at: THREE.Vector3, direction: THREE.Vector3, size: number, dt: number, strength = 1, cone = 0, carry?: THREE.Vector3): void {
  const { kind, list, owed } = system;
  let due = (owed.get(source) ?? Math.random()) + kind.rate * strength * Math.min(dt, 0.1);
  while (due >= 1 && list.length < kind.max) {
    due -= 1;
    const velocity = (cone > 0 ? renderParticles_inCone(direction, cone) : direction.clone()).multiplyScalar(renderParticles_between(kind.speed) * size * strength);
    if (carry) velocity.add(carry);
    velocity.add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(kind.spread * 2 * size));
    list.push({ at: at.clone(), velocity, age: Math.random() * dt, life: renderParticles_between(kind.life), size: renderParticles_between(kind.size) * size, source });
  }
  owed.set(source, due);
}

/** Once a frame, after emitting: every particle moves, grows or shrinks, changes color; dead ones drop out. */
export function renderParticles_update(system: RenderParticles, dt: number): void {
  const { kind, mesh, list } = system;
  const tint = mesh.geometry.getAttribute('tint') as THREE.InstancedBufferAttribute;
  const slow = Math.exp(-kind.drag * dt);
  if (kind.wind && mesh.parent) {
    mesh.parent.getWorldQuaternion(toLocal).invert();
    renderGrassWind_vector(wind).applyQuaternion(toLocal).multiplyScalar(kind.wind * dt);
  } else wind.set(0, 0, 0);
  // The config's colors are sRGB like a color picker's; the shader works in linear light.
  const { r: r0, g: g0, b: b0 } = start.setRGB(kind.colorStart[0] / 255, kind.colorStart[1] / 255, kind.colorStart[2] / 255, THREE.SRGBColorSpace);
  const { r: r1, g: g1, b: b1 } = end.setRGB(kind.colorEnd[0] / 255, kind.colorEnd[1] / 255, kind.colorEnd[2] / 255, THREE.SRGBColorSpace);
  let alive = 0;
  for (const p of list) {
    p.age += dt;
    if (p.age >= p.life) continue;
    if (kind.rise) p.velocity.addScaledVector(up.copy(p.at).normalize(), kind.rise * dt);
    p.at.addScaledVector(p.velocity, dt).add(wind);
    p.velocity.multiplyScalar(slow);
    const t = p.age / p.life;
    scale.setScalar(p.size * Math.sin(Math.PI * t) ** kind.swell);
    mesh.setMatrixAt(alive, scratch.compose(p.at, one, scale));
    tint.setXYZW(alive, r0 + (r1 - r0) * t, g0 + (g1 - g0) * t, b0 + (b1 - b0) * t, kind.opacity[0] + (kind.opacity[1] - kind.opacity[0]) * t);
    list[alive++] = p;
  }
  list.length = alive;
  mesh.count = alive;
  renderUpload_first(alive, mesh.instanceMatrix, tint);
  renderParticles_centers(system);
}

/** Each particle's plume middle: the average place of the particles from the same source. */
function renderParticles_centers({ mesh, list }: RenderParticles): void {
  const centers = mesh.geometry.getAttribute('center') as THREE.InstancedBufferAttribute;
  const sums = new Map<object, { at: THREE.Vector3; n: number }>();
  for (const p of list) {
    const sum = sums.get(p.source) ?? { at: new THREE.Vector3(), n: 0 };
    sum.at.add(p.at);
    sum.n++;
    sums.set(p.source, sum);
  }
  for (const sum of sums.values()) sum.at.divideScalar(sum.n);
  list.forEach((p, i) => {
    const middle = (sums.get(p.source) as { at: THREE.Vector3 }).at;
    centers.setXYZ(i, middle.x, middle.y, middle.z);
  });
  renderUpload_first(list.length, centers);
}

/** A random unit direction within `cone` radians of `axis` (unit), spread evenly over the cone's disc. */
function renderParticles_inCone(axis: THREE.Vector3, cone: number): THREE.Vector3 {
  const side = Math.abs(axis.x) < 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const u = side.cross(axis).normalize();
  const v = new THREE.Vector3().crossVectors(axis, u);
  const angle = cone * Math.sqrt(Math.random());
  const around = Math.random() * 2 * Math.PI;
  return axis.clone().multiplyScalar(Math.cos(angle)).addScaledVector(u, Math.sin(angle) * Math.cos(around)).addScaledVector(v, Math.sin(angle) * Math.sin(around));
}

function renderParticles_between([low, high]: [number, number]): number {
  return low + Math.random() * (high - low);
}
