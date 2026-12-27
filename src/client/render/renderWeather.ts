// @file The weather drawn: the game's clouds as puffs (renderCloudsField: one instance per cloud) and their rain.
//
// Plain data in (client/game's worldWeatherClouds, converted by the app): each cloud's spot at this weather step and
// the next, its size, how grown it is, raining or not, how dark. Drawn between the two steps at the frame's fractional
// tick. Forming, a cloud's puffs gather from scattered and tiny; fading, they drift apart and shrink (how far:
// `spread`). Darker with local density; raining, darker and bigger, with rain or snow falling from it
// (renderWeatherFall, leaning with the wind); a storm or blizzard, darker still with denser fall, and a storm's
// lightning (renderWeatherBolt) on the entered planet. Numbers in renderWeather.config.json. The wind at the viewer goes to the grass (renderGrassWind) and, strong, shows as streaks (renderWeatherWind).
import * as THREE from 'three';
import type { RenderCloudsCloud, RenderCloudsLook } from './renderClouds';
import { renderClouds_CONFIG, renderClouds_puffs } from './renderClouds';
import type { RenderCloudsField } from './renderCloudsField';
import { renderCloudsField_PUFFS, renderCloudsField_begin, renderCloudsField_create, renderCloudsField_dispose, renderCloudsField_end, renderCloudsField_put } from './renderCloudsField';
import { renderGrassWind_setTarget } from './renderGrassWind';
import type { RenderWeatherBoltStrike } from './renderWeatherBolt';
import { renderWeatherBolt_build, renderWeatherBolt_glow, renderWeatherBolt_glowing, renderWeatherBolt_update } from './renderWeatherBolt';
import type { RenderWeatherFall, RenderWeatherFallSpot } from './renderWeatherFall';
import { renderWeatherFall_begin, renderWeatherFall_cloud, renderWeatherFall_create, renderWeatherFall_dispose, renderWeatherFall_end, renderWeatherFall_show } from './renderWeatherFall';
import { renderWeatherWind_build } from './renderWeatherWind';
import { renderPopOut_clouds } from './renderPopOut';
import { renderQuality_on } from './renderQuality';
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
  /** Raining at the storm density or over: denser rain (or snow), lightning. */
  storm: boolean;
  /** The ground under it freezes: snow (blizzard when `storm`) instead of rain. */
  snow: boolean;
  /** The wind at the cloud (planet frame, 1 = 100 %): the fall leans with it. */
  wind: RenderWeatherVec3;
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
  /** Where the viewer stands: its direction from the planet's center (planet frame); null = nowhere (space view). */
  viewer?: RenderWeatherVec3 | null;
  /** Lightning strikes near now (the entered planet only; renderWeatherBolt). */
  strikes?: readonly RenderWeatherBoltStrike[];
  /** What the rain and snow are made of: a key of `falls` in renderWeather.config.json (water, methane, ammonia,
   * carbon; worldBodyGame_fall); missing = water. */
  fall?: string;
}

export type RenderWeatherConfig = typeof config;
export const renderWeather_CONFIG: RenderWeatherConfig = config;

/** How high over the surface the highest puff of the biggest cloud can reach (world units): the top of its band plus
 * its puffs over its center, grown (full radius, rise) or still gathering (rise spread out, no radius), raining bigger. */
export function renderWeather_top(look: RenderCloudsLook): number {
  const k = renderClouds_CONFIG;
  const size = look.maxSize ?? k.size[1];
  const reach = size * config.rainGrow * Math.max(k.rise * (1 + config.spread), k.rise + k.puffRadius[1] * k.flatten);
  return look.altitude + (look.spread ?? k.altitudeSpread) + reach;
}

const UP = new THREE.Vector3(0, 1, 0);

/** Per cloud: its puffs (from its id) and the eased rain and darkness. */
interface RenderWeatherShown {
  look: RenderCloudsCloud;
  lift: number;
  rain: number;
  storm: number;
  snow: number;
  dark: number;
  seen: number;
}

/** One planet's clouds and rain (the entered planet's, or another body's in the space view). */
export interface RenderWeatherLayer {
  clouds: RenderCloudsField | null;
  fall: RenderWeatherFall | null;
  radius: number;
  look: RenderCloudsLook | null;
  time: number;
  frameCount: number;
  shown: Map<number, RenderWeatherShown>;
}

/** The entered planet's layer (renderWeather_build / _update). */
const main: RenderWeatherLayer = renderWeather_empty();
/** Glowing clouds' puff centers this frame (where their bolts start). */
const glowing = new Map<number, { puffs: THREE.Vector3[]; size: number }>();
const color = new THREE.Color();
const m = new THREE.Matrix4();
const q = new THREE.Quaternion();
const spin = new THREE.Quaternion();
const v = new THREE.Vector3();
const dir = new THREE.Vector3();
const east = new THREE.Vector3();
const north = new THREE.Vector3();
const center = new THREE.Vector3();
const wind = new THREE.Vector3();
const cloudWind = new THREE.Vector3();
const viewerAt = new THREE.Vector3();
/** One raining cloud's puff discs this frame (reused). */
const footprint: RenderWeatherFallSpot[] = [];

/** Sets up the cloud and rain meshes for a planet (null look = clear sky: nothing drawn). */
export function renderWeather_build(parent: THREE.Object3D, radius: number, cloudLook: RenderCloudsLook | null): void {
  renderWeather_dispose(main);
  renderWeather_fill(main, parent, radius, cloudLook);
  renderWeatherBolt_build(parent);
  renderWeatherWind_build(parent);
}

/** Another body's clouds and rain (space view), drawn with renderWeather_drawLayer; free with renderWeather_dispose. */
export function renderWeather_layer(parent: THREE.Object3D, radius: number, cloudLook: RenderCloudsLook | null): RenderWeatherLayer {
  const layer = renderWeather_empty();
  renderWeather_fill(layer, parent, radius, cloudLook);
  return layer;
}

/** Removes a layer's meshes and frees them. */
export function renderWeather_dispose(layer: RenderWeatherLayer): void {
  if (layer.clouds) renderCloudsField_dispose(layer.clouds);
  if (layer.fall) renderWeatherFall_dispose(layer.fall);
  layer.clouds = null;
  layer.fall = null;
  layer.shown.clear();
}

function renderWeather_empty(): RenderWeatherLayer {
  return { clouds: null, fall: null, radius: 10, look: null, time: 0, frameCount: 0, shown: new Map() };
}

function renderWeather_fill(layer: RenderWeatherLayer, parent: THREE.Object3D, radius: number, cloudLook: RenderCloudsLook | null): void {
  layer.radius = radius;
  layer.look = cloudLook;
  if (!cloudLook) return;
  layer.clouds = renderCloudsField_create(parent);
  layer.fall = renderWeatherFall_create(parent);
}

/** Labs: hide the clouds or the rain. */
export function renderWeather_show(clouds: boolean, rain: boolean): void {
  if (main.clouds) main.clouds.mesh.visible = clouds;
  if (main.fall) renderWeatherFall_show(main.fall, rain);
}

/** Each frame: clouds between their two steps at the fractional tick `t`; rain falls; the grass gets the wind. */
export function renderWeather_update(frame: RenderWeatherFrame | null, t: number, dt: number): void {
  renderGrassWind_setTarget(frame?.wind ? wind.set(...frame.wind) : null);
  renderPopOut_clouds();
  renderWeather_drawLayer(main, frame, t, dt);
}

/** Each frame: one layer's clouds between their two steps at the fractional tick `t`; its rain falls. */
export function renderWeather_drawLayer(layer: RenderWeatherLayer, frame: RenderWeatherFrame | null, t: number, dt: number): void {
  const { clouds, fall, look, shown } = layer;
  if (!clouds || !fall || !look) return;
  layer.time += dt;
  const frameCount = ++layer.frameCount;
  const c = config;
  const f = frame ? THREE.MathUtils.clamp((t - frame.fromTick) / Math.max(1, frame.stepTicks), 0, 1) : 0;
  const ease = 1 - Math.exp(-dt * c.ease);
  renderCloudsField_begin(clouds, renderWeatherBolt_glow());
  renderWeatherFall_begin(fall, dt, frame?.fall);
  const isMain = layer === main;
  const strikes = isMain ? (frame?.strikes ?? []) : [];
  const flashing = renderWeatherBolt_glowing(strikes, t);
  glowing.clear();
  for (const cloud of frame?.clouds ?? []) {
    const s = renderWeather_shown(shown, cloud);
    s.seen = frameCount;
    s.rain += ((cloud.raining ? 1 : 0) - s.rain) * ease;
    s.storm += ((cloud.storm ? 1 : 0) - s.storm) * ease;
    s.snow += ((cloud.snow ? 1 : 0) - s.snow) * ease;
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
    const darkness = Math.min(c.darkCap, s.dark * c.densityDark + s.rain * c.rainDark + s.storm * c.stormDark);
    color.set(look.color).multiplyScalar(1 - darkness);
    // A cloud throwing a bolt glows in the bolt's color and lends its puffs as the bolt's start.
    const lit = flashing.has(cloud.id);
    renderCloudsField_put(clouds, { puffs: s.look.puffs, center, turn: q, reach: spread * big, full: grow * big, color, glows: lit });
    // Where each puff is, only for a cloud that needs it: the fall's footprint (its disc at the cloud's center level), the bolt's start.
    let spots = 0;
    const starts: THREE.Vector3[] = [];
    if (lit || s.rain > 0.01) {
      for (const puff of s.look.puffs) {
        v.copy(puff.at).multiplyScalar(spread * big).applyQuaternion(q).add(center);
        if (lit) starts.push(v.clone());
        const spot = footprint[spots] ?? (footprint[spots] = { at: new THREE.Vector3(), r: 0 });
        spot.at.copy(v).addScaledVector(dir, -(v.dot(dir) - center.dot(dir)));
        spot.r = puff.r * grow * big;
        spots++;
      }
    }
    if (lit) glowing.set(cloud.id, { puffs: starts, size: cloud.size });
    if (s.rain > 0.01) {
      renderWeatherFall_cloud(fall, {
        id: cloud.id, size: cloud.size, rain: s.rain, storm: s.storm, snow: s.snow, wind: cloudWind.set(...(cloud.wind ?? [0, 0, 0])),
        center, up: dir, east, north, ground: layer.radius, footprint, spots,
      });
    }
  }
  for (const [id, s] of shown) if (s.seen !== frameCount) shown.delete(id);
  if (isMain) renderWeatherBolt_update(strikes, t, (id) => glowing.get(id), layer.radius);
  const viewer = frame?.viewer ? viewerAt.set(...frame.viewer).normalize().multiplyScalar(layer.radius) : null;
  renderWeatherFall_end(fall, viewer, renderQuality_on('richFall'));
  renderCloudsField_end(clouds);
}

function renderWeather_shown(shown: Map<number, RenderWeatherShown>, cloud: RenderWeatherCloud): RenderWeatherShown {
  let s = shown.get(cloud.id);
  if (s) return s;
  let seed = (cloud.id * 48271) % 2147483646 + 1;
  const renderWeather_rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const k = renderClouds_CONFIG;
  // Bigger clouds have more puffs (the config's range spread over the weather's sizes).
  const count = Math.min(renderCloudsField_PUFFS, Math.round(k.puffs[0] + Math.min(1, cloud.size / 2.6) * (k.puffs[1] - k.puffs[0]) + renderWeather_rand() * 1.5));
  const puffsOf = renderClouds_puffs(cloud.size, count, renderWeather_rand, k);
  const mid = puffsOf.reduce((sum, puff) => sum.add(puff.at), new THREE.Vector3()).divideScalar(puffsOf.length);
  for (const puff of puffsOf) puff.at.sub(mid);
  spin.setFromAxisAngle(UP, renderWeather_rand() * Math.PI * 2);
  s = { look: { puffs: puffsOf, center: new THREE.Vector3(), turn: spin.clone() }, lift: renderWeather_rand(), rain: cloud.raining ? 1 : 0, storm: cloud.storm ? 1 : 0, snow: cloud.snow ? 1 : 0, dark: Math.min(1, cloud.density), seen: 0 };
  shown.set(cloud.id, s);
  return s;
}
