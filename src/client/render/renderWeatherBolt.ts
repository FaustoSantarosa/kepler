// @file Lightning drawn: each strike (from the game's worldWeatherStorm) as a zigzag tree of triangular prisms that grows
// from one of its cloud's puffs down to its ground cells in a blink, then vanishes at once; the cloud glows in the bolt's
// light color meanwhile, and halos ride the bolt, its ends and the cloud. The bolt itself is a very thin line in its own
// `coreColor` (deep black: it cuts hard through its glow), drawn over the halos and the lit rain (`coreOnTop`). Each bolt also lights the rain near it, a while
// longer than it shows (`rainFadeSeconds`, flickering: `renderWeatherBolt_LIGHTS`, read by renderWeatherFallLight).
//
// The tree: n ground ends = n − 1 bifurcations, always in two (ends split into two groups along a random side, each
// group carried on from the split point). Shape and timing are drawing only, from the strike's id, so every browser
// draws nearly the same bolt. Numbers in renderWeatherBolt.config.json (no lab yet: tune by hand).
import * as THREE from 'three';
import { config_TICK_RATE_HZ } from '../../shared/config';
import { renderCells_top } from './renderCells';
import { renderHalo_texture } from './renderHalo';
import type { RenderWeatherFallLightBolt } from './renderWeatherFallLight';
import { renderWeatherFallLight_boltColor } from './renderWeatherFallLight';
import config from './renderWeatherBolt.config.json';
import { renderUpload_first } from './renderUpload';

type RenderWeatherBoltVec3 = [number, number, number];

export interface RenderWeatherBoltStrike {
  id: number;
  /** The cloud it comes out of (its puffs glow while the bolt shows). */
  cloud: number;
  /** The tick it strikes at. */
  tick: number;
  /** Which puff it comes out of: 0 … 1 of the cloud's puffs. */
  puff: number;
  /** Ground cells it ends on: the cell and its direction from the planet's center (any length). */
  ends: { cell: number; dir: RenderWeatherBoltVec3 }[];
}

export type RenderWeatherBoltConfig = typeof config;
export const renderWeatherBolt_CONFIG: RenderWeatherBoltConfig = config;

const MAX_SEGMENTS = 1200;
const MAX_HALOS = 160;
const UP = new THREE.Vector3(0, 1, 0);

/** One prism: from a to b, its distance along the bolt from the cloud at a and b, its width. */
interface RenderWeatherBoltSegment {
  a: THREE.Vector3;
  b: THREE.Vector3;
  from: number;
  to: number;
  width: number;
}

interface RenderWeatherBoltShape {
  segments: RenderWeatherBoltSegment[];
  origin: THREE.Vector3;
  ends: THREE.Vector3[];
  length: number;
}

let segmentsMesh: THREE.InstancedMesh | null = null;
let halos: THREE.Sprite[] = [];
let haloMaterial: THREE.SpriteMaterial | null = null;
const shapes = new Map<number, RenderWeatherBoltShape>();
const m = new THREE.Matrix4();
const q = new THREE.Quaternion();
const v = new THREE.Vector3();
const scale = new THREE.Vector3();
const color = new THREE.Color();
/** The bolts lighting the rain this frame (world frame; the first `renderWeatherBolt_LIT.count`). */
export const renderWeatherBolt_LIGHTS: RenderWeatherFallLightBolt[] = [];
export const renderWeatherBolt_LIT = { count: 0 };

/** The bolt's color now: a flashing cloud glows in it (renderCloudsField). */
export const renderWeatherBolt_glow = (): THREE.Color => renderWeatherBolt_color();

/** The bolt's own line: `coreColor`, unlit; drawn after every see-through thing (halos, rain) so it lies over its glow. */
function renderWeatherBolt_coreMaterial(): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color: renderWeatherBolt_core(), toneMapped: false, transparent: true, depthWrite: false });
}

function renderWeatherBolt_core(): THREE.Color {
  return new THREE.Color(config.coreColor[0] / 255, config.coreColor[1] / 255, config.coreColor[2] / 255);
}

/** Sets up the bolt meshes under the entered planet's frame. */
export function renderWeatherBolt_build(parent: THREE.Object3D): void {
  renderWeatherBolt_dispose();
  const prism = new THREE.CylinderGeometry(1, 1, 1, 3, 1, false);
  segmentsMesh = new THREE.InstancedMesh(prism, renderWeatherBolt_coreMaterial(), MAX_SEGMENTS);
  segmentsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  segmentsMesh.renderOrder = config.coreOnTop ? 10 : 0;
  segmentsMesh.frustumCulled = false;
  segmentsMesh.count = 0;
  haloMaterial = new THREE.SpriteMaterial({ map: renderHalo_texture(), color: renderWeatherBolt_color(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  halos = Array.from({ length: MAX_HALOS }, () => {
    const sprite = new THREE.Sprite(haloMaterial!);
    sprite.visible = false;
    sprite.raycast = () => {};
    parent.add(sprite);
    return sprite;
  });
  parent.add(segmentsMesh);
}

export function renderWeatherBolt_dispose(): void {
  segmentsMesh?.parent?.remove(segmentsMesh);
  segmentsMesh?.geometry.dispose();
  for (const sprite of halos) sprite.parent?.remove(sprite);
  halos = [];
  segmentsMesh = null;
  shapes.clear();
}

/** How long a strike has shown (seconds) at the fractional tick t; < 0 before it, > grow + hold after it. */
function renderWeatherBolt_age(strike: RenderWeatherBoltStrike, t: number): number {
  return (t - strike.tick) / config_TICK_RATE_HZ;
}

function renderWeatherBolt_showing(strike: RenderWeatherBoltStrike, t: number): boolean {
  const age = renderWeatherBolt_age(strike, t);
  return age >= 0 && age < config.growSeconds + config.holdSeconds;
}

/** The clouds glowing now (a bolt of theirs shows). */
export function renderWeatherBolt_glowing(strikes: readonly RenderWeatherBoltStrike[], t: number): Set<number> {
  const out = new Set<number>();
  for (const strike of strikes) if (renderWeatherBolt_showing(strike, t)) out.add(strike.cloud);
  return out;
}

/**
 * Each frame: the bolts showing at fractional tick t. `puffsOf` gives a glowing cloud's puff centers (planet frame) and
 * its size; `radius` is the ground's when a cell has no top drawn.
 */
export function renderWeatherBolt_update(strikes: readonly RenderWeatherBoltStrike[], t: number, puffsOf: (cloud: number) => { puffs: THREE.Vector3[]; size: number } | undefined, radius: number): void {
  renderWeatherBolt_LIT.count = 0;
  if (!segmentsMesh || !haloMaterial) return;
  renderWeatherFallLight_boltColor(renderWeatherBolt_color());
  haloMaterial.color.copy(renderWeatherBolt_color());
  haloMaterial.opacity = Math.min(1, config.haloOpacity);
  (segmentsMesh.material as THREE.MeshBasicMaterial).color.copy(renderWeatherBolt_core());
  segmentsMesh.renderOrder = config.coreOnTop ? 10 : 0;
  let s = 0;
  let h = 0;
  const live = new Set<number>();
  for (const strike of strikes) {
    if (!renderWeatherBolt_showing(strike, t)) {
      // Gone, but still lighting the rain for a moment.
      const after = renderWeatherBolt_age(strike, t) - config.growSeconds - config.holdSeconds;
      const shape = shapes.get(strike.id);
      if (shape && after >= 0 && after < config.rainFadeSeconds) {
        live.add(strike.id);
        const f = after / Math.max(0.001, config.rainFadeSeconds);
        renderWeatherBolt_light(shape, (1 - f) * (1 - f) * (1 - config.rainFlicker * 0.5 * (1 - Math.cos(f * 22 + strike.id))));
      }
      continue;
    }
    const cloud = puffsOf(strike.cloud);
    let shape = shapes.get(strike.id);
    if (!shape) {
      if (!cloud || cloud.puffs.length === 0) continue;
      shape = renderWeatherBolt_shape(strike, cloud.puffs[Math.min(cloud.puffs.length - 1, Math.floor(strike.puff * cloud.puffs.length))], radius);
      shapes.set(strike.id, shape);
    }
    live.add(strike.id);
    renderWeatherBolt_light(shape, 1 - config.rainFlicker * 0.25 * (1 + Math.sin(renderWeatherBolt_age(strike, t) * 90 + strike.id)));
    const front = shape.length * Math.min(1, renderWeatherBolt_age(strike, t) / Math.max(0.001, config.growSeconds));
    for (const seg of shape.segments) {
      if (seg.from >= front || s >= MAX_SEGMENTS) continue;
      const part = Math.min(1, (front - seg.from) / Math.max(1e-6, seg.to - seg.from));
      const end = v.copy(seg.b).sub(seg.a).multiplyScalar(part).add(seg.a);
      const along = end.clone().sub(seg.a);
      const length = along.length();
      if (length < 1e-4) continue;
      q.setFromUnitVectors(UP, along.divideScalar(length));
      segmentsMesh.setMatrixAt(s++, m.compose(seg.a.clone().add(end).multiplyScalar(0.5), q, scale.set(seg.width, length, seg.width)));
      if (s % Math.max(1, config.haloEvery) === 0) h = renderWeatherBolt_halo(h, end, config.haloSize * seg.width / config.width);
    }
    h = renderWeatherBolt_halo(h, shape.origin, config.haloCloudSize * (cloud?.size ?? 1));
    if (front >= shape.length) for (const at of shape.ends) h = renderWeatherBolt_halo(h, at, config.haloEndSize);
  }
  for (const id of shapes.keys()) if (!live.has(id)) shapes.delete(id);
  for (let k = h; k < halos.length; k++) halos[k].visible = false;
  segmentsMesh.count = s;
  renderUpload_first(s, segmentsMesh.instanceMatrix);
}

/** One bolt as light for the rain: the line from its cloud to the middle of its ends, in the world frame. */
function renderWeatherBolt_light(shape: RenderWeatherBoltShape, strength: number): void {
  const k = renderWeatherBolt_LIT.count++;
  const light = renderWeatherBolt_LIGHTS[k] ?? (renderWeatherBolt_LIGHTS[k] = { a: new THREE.Vector3(), b: new THREE.Vector3(), strength: 0 });
  light.b.set(0, 0, 0);
  for (const end of shape.ends) light.b.add(end);
  light.b.divideScalar(Math.max(1, shape.ends.length));
  light.a.copy(shape.origin);
  const frame = segmentsMesh?.parent;
  if (frame) {
    light.a.applyMatrix4(frame.matrixWorld);
    light.b.applyMatrix4(frame.matrixWorld);
  }
  light.strength = strength;
}

function renderWeatherBolt_halo(h: number, at: THREE.Vector3, size: number): number {
  if (h >= halos.length) return h;
  const sprite = halos[h];
  sprite.visible = true;
  sprite.position.copy(at);
  sprite.scale.setScalar(size);
  return h + 1;
}

function renderWeatherBolt_color(): THREE.Color {
  return color.setRGB(config.color[0] / 255, config.color[1] / 255, config.color[2] / 255).multiplyScalar(config.brightness);
}

/** The bolt's tree from the cloud's puff to its ground ends (seeded by the strike's id). */
function renderWeatherBolt_shape(strike: RenderWeatherBoltStrike, origin: THREE.Vector3, radius: number): RenderWeatherBoltShape {
  // Always 1 … 2147483646: strikes from before tick 0 have negative ids, and a negative seed would make rand() negative.
  let seed = (((strike.id % 2147483646) + 2147483646) % 2147483646) + 1;
  const renderWeatherBolt_rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const ends = strike.ends.map((end) => {
    const top = renderCells_top(end.cell);
    return new THREE.Vector3(...end.dir).normalize().multiplyScalar(Number.isFinite(top) && top > 0 ? top : radius);
  });
  const segments: RenderWeatherBoltSegment[] = [];
  const shape = { segments, origin: origin.clone(), ends, length: 0 };
  renderWeatherBolt_branch(shape, origin.clone(), 0, ends, config.width, renderWeatherBolt_rand);
  shape.length = segments.reduce((most, seg) => Math.max(most, seg.to), 0);
  return shape;
}

/** From `start` (at distance `from` along the bolt) to every end: one zigzag to a lone end, else a run to a split and two branches. */
function renderWeatherBolt_branch(shape: RenderWeatherBoltShape, start: THREE.Vector3, from: number, ends: THREE.Vector3[], width: number, rand: () => number): void {
  if (ends.length === 0) return; // never split nothing: it would recurse forever
  if (ends.length === 1) {
    renderWeatherBolt_zigzag(shape, start, ends[0], from, width, rand);
    return;
  }
  const mid = ends.reduce((sum, e) => sum.add(e), new THREE.Vector3()).divideScalar(ends.length);
  const split = start.clone().lerp(mid, config.splitAt[0] + rand() * (config.splitAt[1] - config.splitAt[0]));
  const reached = renderWeatherBolt_zigzag(shape, start, split, from, width, rand);
  // Two groups: ends sorted along a random side direction, cut at a random place (each group keeps one or more).
  const down = mid.clone().sub(start).normalize();
  const side = renderWeatherBolt_perpendicular(down, rand);
  const sorted = [...ends].sort((a, b) => a.dot(side) - b.dot(side));
  const cut = 1 + Math.floor(rand() * (sorted.length - 1));
  renderWeatherBolt_branch(shape, split, reached, sorted.slice(0, cut), width * config.branchWidth, rand);
  renderWeatherBolt_branch(shape, split, reached, sorted.slice(cut), width * config.branchWidth, rand);
}

/** A jagged run of prisms from a to b (ends exact, the joints pushed sideways); returns the distance along the bolt at b. */
function renderWeatherBolt_zigzag(shape: RenderWeatherBoltShape, a: THREE.Vector3, b: THREE.Vector3, from: number, width: number, rand: () => number): number {
  const line = b.clone().sub(a);
  const n = Math.max(1, Math.ceil(line.length() / Math.max(0.05, config.segmentLength)));
  const dir = line.clone().normalize();
  let prev = a.clone();
  let at = from;
  for (let k = 1; k <= n; k++) {
    const next = a.clone().addScaledVector(line, k / n);
    if (k < n) next.addScaledVector(renderWeatherBolt_perpendicular(dir, rand), (rand() * 2 - 1) * config.jitter * config.segmentLength);
    const length = next.distanceTo(prev);
    shape.segments.push({ a: prev, b: next, from: at, to: at + length, width });
    at += length;
    prev = next;
  }
  return at;
}

/** A random unit vector at right angles to `dir`. */
function renderWeatherBolt_perpendicular(dir: THREE.Vector3, rand: () => number): THREE.Vector3 {
  const any = Math.abs(dir.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const a = new THREE.Vector3().crossVectors(dir, any).normalize();
  const b = new THREE.Vector3().crossVectors(dir, a);
  const angle = rand() * Math.PI * 2;
  return a.multiplyScalar(Math.cos(angle)).addScaledVector(b, Math.sin(angle));
}
