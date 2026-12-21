// @file The weather drawn: the game's clouds as puffs (instanced, the cloud look of renderClouds) and their rain.
//
// Plain data in (client/game's worldWeatherClouds, converted by the app): each cloud's spot at this weather step and
// the next, its size, how grown it is, raining or not, how dark. Drawn between the two steps at the frame's fractional
// tick. Forming, a cloud's puffs gather from scattered and tiny; fading, they drift apart and shrink (how far:
// `spread`). Darker with local density; raining, darker and bigger, with falling streaks under it. Numbers in
// renderWeather.config.json (weather lab). The wind at the viewer goes to the grass (renderGrassWind).
import * as THREE from 'three';
import type { RenderCloudsCloud, RenderCloudsLook } from './renderClouds';
import { renderClouds_CONFIG, renderClouds_puffMaterial, renderClouds_puffs } from './renderClouds';
import { renderGrassWind_setTarget } from './renderGrassWind';
import config from './renderWeather.config.json';

type RenderWeatherVec3 = [number, number, number];

export interface RenderWeatherCloud {
  id: number;
  /** Direction from the planet's center (its own frame) at this step and the next. */
  from: RenderWeatherVec3;
  to: RenderWeatherVec3;
  /** World units. */
  size: number;
  /** 0 (scattered, tiny) … 1 (gathered, full size), at this step and the next. */
  growFrom: number;
  growTo: number;
  raining: boolean;
  /** Local density over the rain threshold (0 … 1+). */
  density: number;
}

export interface RenderWeatherFrame {
  clouds: readonly RenderWeatherCloud[];
  /** The tick the `from` step starts at, and ticks per step. */
  fromTick: number;
  stepTicks: number;
  /** The wind where the viewer stands (planet frame, 1 = 100 %), for the grass; null = calm. */
  wind: RenderWeatherVec3 | null;
}

export type RenderWeatherConfig = typeof config;
export const renderWeather_CONFIG: RenderWeatherConfig = config;

const MAX_PUFFS = 640;
const MAX_DROPS = 3000;
const UP = new THREE.Vector3(0, 1, 0);

/** Per cloud: its puffs (from its id) and the eased rain and darkness. */
interface RenderWeatherShown {
  look: RenderCloudsCloud;
  lift: number;
  rain: number;
  dark: number;
  seen: number;
}

/** One planet's clouds and rain (the entered planet's, or another body's in the space view). */
export interface RenderWeatherLayer {
  puffs: THREE.InstancedMesh | null;
  drops: THREE.InstancedMesh | null;
  radius: number;
  look: RenderCloudsLook | null;
  time: number;
  frameCount: number;
  shown: Map<number, RenderWeatherShown>;
}

/** The entered planet's layer (renderWeather_build / _update). */
const main: RenderWeatherLayer = renderWeather_empty();
const color = new THREE.Color();
const m = new THREE.Matrix4();
const q = new THREE.Quaternion();
const spin = new THREE.Quaternion();
const v = new THREE.Vector3();
const dir = new THREE.Vector3();
const east = new THREE.Vector3();
const north = new THREE.Vector3();
const center = new THREE.Vector3();
const scale = new THREE.Vector3();
const wind = new THREE.Vector3();

/** Sets up the cloud and rain meshes for a planet (null look = clear sky: nothing drawn). */
export function renderWeather_build(parent: THREE.Object3D, radius: number, cloudLook: RenderCloudsLook | null): void {
  renderWeather_dispose(main);
  renderWeather_fill(main, parent, radius, cloudLook);
}

/** Another body's clouds and rain (space view), drawn with renderWeather_drawLayer; free with renderWeather_dispose. */
export function renderWeather_layer(parent: THREE.Object3D, radius: number, cloudLook: RenderCloudsLook | null): RenderWeatherLayer {
  const layer = renderWeather_empty();
  renderWeather_fill(layer, parent, radius, cloudLook);
  return layer;
}

/** Removes a layer's meshes and frees them. */
export function renderWeather_dispose(layer: RenderWeatherLayer): void {
  for (const mesh of [layer.puffs, layer.drops]) {
    if (!mesh) continue;
    mesh.parent?.remove(mesh);
    mesh.geometry.dispose();
  }
  layer.puffs = layer.drops = null;
  layer.shown.clear();
}

function renderWeather_empty(): RenderWeatherLayer {
  return { puffs: null, drops: null, radius: 10, look: null, time: 0, frameCount: 0, shown: new Map() };
}

function renderWeather_fill(layer: RenderWeatherLayer, parent: THREE.Object3D, radius: number, cloudLook: RenderCloudsLook | null): void {
  layer.radius = radius;
  layer.look = cloudLook;
  if (!cloudLook) return;
  const sphere = new THREE.IcosahedronGeometry(1, 2);
  sphere.setAttribute('center', new THREE.InstancedBufferAttribute(new Float32Array(MAX_PUFFS * 3), 3));
  sphere.setAttribute('tint', new THREE.InstancedBufferAttribute(new Float32Array(MAX_PUFFS * 4), 4));
  const puffs = new THREE.InstancedMesh(sphere, renderClouds_puffMaterial(), MAX_PUFFS);
  puffs.castShadow = true;
  puffs.frustumCulled = false;
  puffs.count = 0;
  const streak = new THREE.CylinderGeometry(0.5, 0.5, 1, 3, 1, true);
  const drops = new THREE.InstancedMesh(streak, new THREE.MeshBasicMaterial({ color: config.rainColor, transparent: true, opacity: config.rainOpacity, depthWrite: false }), MAX_DROPS);
  drops.frustumCulled = false;
  drops.count = 0;
  layer.puffs = puffs;
  layer.drops = drops;
  parent.add(puffs, drops);
}

/** Labs: hide the clouds or the rain. */
export function renderWeather_show(clouds: boolean, rain: boolean): void {
  if (main.puffs) main.puffs.visible = clouds;
  if (main.drops) main.drops.visible = rain;
}

/** Each frame: clouds between their two steps at the fractional tick `t`; rain falls; the grass gets the wind. */
export function renderWeather_update(frame: RenderWeatherFrame | null, t: number, dt: number): void {
  renderGrassWind_setTarget(frame?.wind ? wind.set(...frame.wind) : null);
  renderWeather_drawLayer(main, frame, t, dt);
}

/** Each frame: one layer's clouds between their two steps at the fractional tick `t`; its rain falls. */
export function renderWeather_drawLayer(layer: RenderWeatherLayer, frame: RenderWeatherFrame | null, t: number, dt: number): void {
  const { puffs, drops, look, shown } = layer;
  if (!puffs || !drops || !look) return;
  layer.time += dt;
  const frameCount = ++layer.frameCount;
  const c = config;
  const f = frame ? THREE.MathUtils.clamp((t - frame.fromTick) / Math.max(1, frame.stepTicks), 0, 1) : 0;
  const ease = 1 - Math.exp(-dt * c.ease);
  const centers = puffs.geometry.getAttribute('center') as THREE.InstancedBufferAttribute;
  const tints = puffs.geometry.getAttribute('tint') as THREE.InstancedBufferAttribute;
  (drops.material as THREE.MeshBasicMaterial).color.set(c.rainColor);
  (drops.material as THREE.MeshBasicMaterial).opacity = c.rainOpacity;
  let p = 0;
  let d = 0;
  for (const cloud of frame?.clouds ?? []) {
    const s = renderWeather_shown(shown, cloud);
    s.seen = frameCount;
    s.rain += ((cloud.raining ? 1 : 0) - s.rain) * ease;
    s.dark += (Math.min(1, cloud.density) - s.dark) * ease;
    const grow = cloud.growFrom + (cloud.growTo - cloud.growFrom) * f;
    if (grow <= 0.001) continue;
    dir.set(...cloud.from).lerp(v.set(...cloud.to), f).normalize();
    const shell = layer.radius + look.altitude + s.lift * (look.spread ?? renderClouds_CONFIG.altitudeSpread);
    center.copy(dir).multiplyScalar(shell);
    // The cloud's frame: up from the planet, then turned by its own angle (from its id).
    east.crossVectors(Math.abs(dir.y) > 0.95 ? v.set(1, 0, 0) : UP, dir).normalize();
    north.crossVectors(east, dir);
    q.setFromRotationMatrix(m.makeBasis(east, dir, north)).multiply(s.look.turn);
    const big = 1 + (c.rainGrow - 1) * s.rain;
    const spread = 1 + (1 - grow) * c.spread;
    const darkness = Math.min(c.darkCap, s.dark * c.densityDark + s.rain * c.rainDark);
    color.set(look.color).multiplyScalar(1 - darkness);
    for (const puff of s.look.puffs) {
      if (p >= MAX_PUFFS) break;
      const r = puff.r * grow * big;
      v.copy(puff.at).multiplyScalar(spread * big).applyQuaternion(q).add(center);
      puffs.setMatrixAt(p, m.compose(v, q, scale.set(r, r * renderClouds_CONFIG.flatten, r)));
      centers.setXYZ(p, center.x, center.y, center.z);
      tints.setXYZW(p, color.r, color.g, color.b, 1);
      p++;
    }
    d = renderWeather_rain(layer, cloud, s, center, shell, d);
  }
  for (const [id, s] of shown) if (s.seen !== frameCount) shown.delete(id);
  puffs.count = p;
  drops.count = d;
  puffs.instanceMatrix.needsUpdate = true;
  drops.instanceMatrix.needsUpdate = true;
  centers.needsUpdate = true;
  tints.needsUpdate = true;
}

/** Falling streaks under a raining cloud (each from its own spot in the cloud's disc, at its own phase). */
function renderWeather_rain(layer: RenderWeatherLayer, cloud: RenderWeatherCloud, s: RenderWeatherShown, at: THREE.Vector3, shell: number, d: number): number {
  const c = config;
  const drops = layer.drops;
  const count = Math.floor(c.dropsPerSize * cloud.size * s.rain);
  if (count <= 0 || !drops) return d;
  const fall = Math.max(0.5, shell - layer.radius);
  q.setFromUnitVectors(UP, dir);
  for (let k = 0; k < count && d < MAX_DROPS; k++) {
    const h1 = renderWeather_hash(cloud.id * 131 + k * 7 + 1);
    const h2 = renderWeather_hash(cloud.id * 131 + k * 7 + 2);
    const h3 = renderWeather_hash(cloud.id * 131 + k * 7 + 3);
    const rr = Math.sqrt(h1) * cloud.size * 0.55;
    const a = h2 * Math.PI * 2;
    const phase = (layer.time * c.dropSpeed / fall + h3) % 1;
    v.copy(east).multiplyScalar(Math.cos(a) * rr).addScaledVector(north, Math.sin(a) * rr).addScaledVector(dir, -phase * fall).add(at);
    drops.setMatrixAt(d++, m.compose(v, q, scale.set(c.dropWidth, c.dropLength, c.dropWidth)));
  }
  return d;
}

function renderWeather_shown(shown: Map<number, RenderWeatherShown>, cloud: RenderWeatherCloud): RenderWeatherShown {
  let s = shown.get(cloud.id);
  if (s) return s;
  let seed = (cloud.id * 48271) % 2147483646 + 1;
  const renderWeather_rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const k = renderClouds_CONFIG;
  // Bigger clouds have more puffs (the config's range spread over the weather's sizes).
  const count = Math.round(k.puffs[0] + Math.min(1, cloud.size / 2.6) * (k.puffs[1] - k.puffs[0]) + renderWeather_rand() * 1.5);
  const puffsOf = renderClouds_puffs(cloud.size, count, renderWeather_rand, k);
  const mid = puffsOf.reduce((sum, puff) => sum.add(puff.at), new THREE.Vector3()).divideScalar(puffsOf.length);
  for (const puff of puffsOf) puff.at.sub(mid);
  spin.setFromAxisAngle(UP, renderWeather_rand() * Math.PI * 2);
  s = { look: { puffs: puffsOf, center: new THREE.Vector3(), turn: spin.clone() }, lift: renderWeather_rand(), rain: cloud.raining ? 1 : 0, dark: Math.min(1, cloud.density), seen: 0 };
  shown.set(cloud.id, s);
  return s;
}

/** 0 … 1 from an integer (drawing only). */
function renderWeather_hash(n: number): number {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}
