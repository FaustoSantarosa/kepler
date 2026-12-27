// @file Precipitation drawn: rain streaks (storm: denser) and snow flakes (blizzard: denser) under raining clouds.
//
// One instanced object per body for all of it (decision 0058): an instance is a shower of a few drops or flakes under
// one of a cloud's puffs, or a far cloud's curtain; the shader (renderWeatherFallShader) places every drop. Here: which
// clouds rain, how much, and which way. Drops start at the cloud's own level, under its puffs (the cloud's footprint; a
// raining cluster rains from every member), and fall straight to the ground's sphere, leaning with the wind at the cloud
// (`rainTilt`, `snowTilt`: sideways units per unit of fall at 100 % wind; snow is lighter and leans more). Flakes fall
// slower and sway. Rain turns to snow (and back) by the cloud's `snow` share, eased by renderWeather. Clouds nearest
// the viewer first; in low quality only near ones get drops, far ones a curtain (renderWeatherCurtain). Numbers in
// renderWeather.config.json; colors and opacities per precipitation liquid in its `falls` (water, methane, ammonia,
// carbon = CO₂; worldBodyGame_fall).
import * as THREE from 'three';
import { renderWeatherFallShader_DROPS, renderWeatherFallShader_KIND, renderWeatherFallShader_material, renderWeatherFallShader_model, renderWeatherFallShader_uniforms } from './renderWeatherFallShader';
import type { RenderWeatherFallShaderUniforms } from './renderWeatherFallShader';
import config from './renderWeather.config.json';
import { renderUpload_first } from './renderUpload';

export interface RenderWeatherFall {
  mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  uniforms: RenderWeatherFallShaderUniforms;
  /** This frame's instances, and the drops, flakes and curtains in them. */
  n: number;
  d: number;
  f: number;
  curtains: number;
  time: number;
  /** This frame's raining clouds (pooled; the first `asked`). */
  asks: RenderWeatherFallAsk[];
  asked: number;
  /** This frame's rain and snow look (the planet's precipitation liquid). */
  look: RenderWeatherFallLook;
}

/** One liquid's rain and snow (renderWeather.config.json `falls`). */
export type RenderWeatherFallLook = (typeof config.falls)['water'];

/** One raining cloud as the fall needs it (planet frame); shares 0 … 1, eased. */
export interface RenderWeatherFallCloud {
  id: number;
  size: number;
  rain: number;
  storm: number;
  snow: number;
  /** Wind at the cloud (planet frame, 1 = 100 %). */
  wind: THREE.Vector3;
  center: THREE.Vector3;
  up: THREE.Vector3;
  east: THREE.Vector3;
  north: THREE.Vector3;
  /** The ground's radius (where the fall ends). */
  ground: number;
  /** Where the fall starts: its puffs' discs at the cloud's center level (the first `spots` of the list). A raining
   * cluster rains from every member, so its fall covers the cluster's whole footprint. */
  footprint: readonly RenderWeatherFallSpot[];
  spots: number;
}

/** One puff's disc: its middle (planet frame, at the cloud's center level) and radius. */
export interface RenderWeatherFallSpot {
  at: THREE.Vector3;
  r: number;
}

/** A cloud kept for the end of the frame (own copies: the caller reuses its vectors). */
interface RenderWeatherFallAsk extends RenderWeatherFallCloud {
  footprint: RenderWeatherFallSpot[];
  /** How far its footprint reaches from its center. */
  extent: number;
  /** Distance from the viewer to the nearest edge of its footprint (0 = under it). */
  away: number;
}

/** Last frame's counts on the viewer's planet (for the bench): drops, flakes, curtains, clouds drawn with drops (near), as curtains (far). */
export const renderWeatherFall_LAST = { drops: 0, flakes: 0, curtains: 0, near: 0, far: 0 };

/** Most drops and flakes drawn on one planet (nearest clouds first; read once, at the layer's creation). */
const MAX_DROPS = config.maxDrops;
const MAX_FLAKES = config.maxFlakes;
/** Room for them in full showers, and for one part-filled shower of each and a curtain per cloud. */
const MOST = Math.ceil((MAX_DROPS + MAX_FLAKES) / renderWeatherFallShader_DROPS) + 3 * 64;
/** The sway repeats after this angle (its slower part goes at 0.7 of it). */
const SWING = 20 * Math.PI;
const v = new THREE.Vector3();
const way = new THREE.Vector3();
const side = new THREE.Vector3();

export function renderWeatherFall_create(parent: THREE.Object3D): RenderWeatherFall {
  const uniforms = renderWeatherFallShader_uniforms();
  const mesh = new THREE.Mesh(renderWeatherFallShader_model(MOST), renderWeatherFallShader_material(uniforms));
  mesh.frustumCulled = false;
  parent.add(mesh);
  return { mesh, uniforms, n: 0, d: 0, f: 0, curtains: 0, time: 0, asks: [], asked: 0, look: config.falls.water };
}

export function renderWeatherFall_dispose(fall: RenderWeatherFall): void {
  fall.mesh.parent?.remove(fall.mesh);
  fall.mesh.geometry.dispose();
}

export function renderWeatherFall_show(fall: RenderWeatherFall, visible: boolean): void {
  fall.mesh.visible = visible;
}

/** The rain and snow look of a precipitation liquid (`falls` in the config; unknown or missing = water). */
export function renderWeatherFall_look(liquid: string | undefined): RenderWeatherFallLook {
  const falls = config.falls as Record<string, RenderWeatherFallLook>;
  return falls[liquid ?? 'water'] ?? falls.water;
}

/** Each frame, before the clouds: time moves on, counts restart, colors follow the config and the planet's liquid. */
export function renderWeatherFall_begin(fall: RenderWeatherFall, dt: number, liquid?: string): void {
  const c = config;
  const look = (fall.look = renderWeatherFall_look(liquid));
  fall.time += dt;
  fall.n = fall.d = fall.f = fall.curtains = fall.asked = 0;
  const u = fall.uniforms;
  u.uRainColor.value.set(look.rainColor);
  u.uRainOpacity.value = look.rainOpacity;
  u.uSnowColor.value.set(look.snowColor);
  u.uSnowOpacity.value = look.snowOpacity;
  u.uShape.value.set(c.dropWidth, c.dropLength, c.flakeSize, c.snowSway);
  u.uSwing.value = (fall.time * c.snowSwayRate) % SWING;
  u.uTime.value = fall.time;
  u.uCurtainOpacity.value = c.curtainOpacity;
  u.uRainSpeed.value = c.dropSpeed;
  u.uSnowSpeed.value = c.snowSpeed;
  u.uColumns.value = c.curtainColumns;
  u.uDots.value = c.curtainDots;
}

/** One raining cloud: kept until renderWeatherFall_end, which draws the nearest first. */
export function renderWeatherFall_cloud(fall: RenderWeatherFall, cloud: RenderWeatherFallCloud): void {
  const ask = fall.asks[fall.asked] ?? (fall.asks[fall.asked] = {
    ...cloud, wind: new THREE.Vector3(), center: new THREE.Vector3(), up: new THREE.Vector3(), east: new THREE.Vector3(), north: new THREE.Vector3(), footprint: [], extent: 0, away: 0,
  });
  fall.asked++;
  Object.assign(ask, { id: cloud.id, size: cloud.size, rain: cloud.rain, storm: cloud.storm, snow: cloud.snow, ground: cloud.ground, spots: cloud.spots });
  for (const key of ['wind', 'center', 'up', 'east', 'north'] as const) ask[key].copy(cloud[key]);
  let extent = cloud.size * 0.55;
  for (let k = 0; k < cloud.spots; k++) {
    const spot = ask.footprint[k] ?? (ask.footprint[k] = { at: new THREE.Vector3(), r: 0 });
    spot.at.copy(cloud.footprint[k].at);
    spot.r = cloud.footprint[k].r;
    extent = Math.max(extent, spot.at.distanceTo(cloud.center) + spot.r);
  }
  ask.extent = extent;
}

/**
 * Each frame, after the clouds: the fall, nearest clouds first (so the drop and flake caps never leave the sky over the
 * viewer empty). `rich` (high quality): every raining cloud's drops and flakes. Otherwise (low quality, renderQuality
 * 'richFall' given up) only clouds within `lowNear` of the viewer get them, nearest first while fewer than `lowBudget`
 * are drawn (`lowDensity` of the count, at most `lowCap` each), the rest one animated curtain each
 * (renderWeatherCurtain). `viewer`: the viewer's ground point.
 */
export function renderWeatherFall_end(fall: RenderWeatherFall, viewer: THREE.Vector3 | null, rich: boolean): void {
  const c = config;
  const asks = fall.asks.slice(0, fall.asked);
  for (const ask of asks) {
    // Along the ground under the cloud: the viewer against the cloud's center brought down to the ground.
    ask.away = viewer ? Math.max(0, v.copy(ask.up).multiplyScalar(ask.ground).distanceTo(viewer) - ask.extent) : 0;
  }
  asks.sort((a, b) => a.away - b.away);
  if (viewer) fall.uniforms.uViewer.value.set(viewer.x, viewer.y, viewer.z, 1);
  else fall.uniforms.uViewer.value.w = 0;
  // Counted for the viewer's planet only (other bodies' layers have no viewer).
  const last = viewer ? renderWeatherFall_LAST : { drops: 0, flakes: 0, curtains: 0, near: 0, far: 0 };
  last.near = last.far = 0;
  for (const ask of asks) {
    // Low quality: drops only for clouds near the viewer, nearest first, until the budget is spent; the rest are curtains.
    // Other bodies (no viewer on them) are all curtains.
    const near = rich || (viewer !== null && ask.away <= c.lowNear && fall.d + fall.f < c.lowBudget);
    if (!near) {
      renderWeatherFall_curtain(fall, ask);
      last.far++;
      continue;
    }
    last.near++;
    const share = rich ? 1 : c.lowDensity;
    const drops = Math.floor(share * c.dropsPerSize * ask.size * ask.rain * (1 - ask.snow) * (1 + (c.stormDrops - 1) * ask.storm));
    const flakes = Math.floor(share * c.snowPerSize * ask.size * ask.rain * ask.snow * (1 + (c.blizzardFlakes - 1) * ask.storm));
    const cap = rich ? Infinity : c.lowCap;
    if (drops > 0) renderWeatherFall_showers(fall, ask, drops, false, cap);
    if (flakes > 0) renderWeatherFall_showers(fall, ask, flakes, true, cap);
  }
  Object.assign(last, { drops: fall.d, flakes: fall.f, curtains: fall.curtains });
  const g = fall.mesh.geometry;
  g.instanceCount = fall.n;
  renderUpload_first(fall.n, ...['aFrom', 'aWay', 'aKind'].map((name) => g.getAttribute(name) as THREE.InstancedBufferAttribute));
}

/** Writes one instance: where it starts and how wide, how long its way is (`way`), its kind, seed, amount and phase. */
function renderWeatherFall_put(fall: RenderWeatherFall, at: THREE.Vector3, wide: number, length: number, kind: number, seed: number, amount: number, phase: number): void {
  if (fall.n >= MOST) return;
  const { aFrom, aWay, aKind } = fall.mesh.geometry.attributes as Record<string, THREE.InstancedBufferAttribute>;
  aFrom.setXYZW(fall.n, at.x, at.y, at.z, wide);
  aWay.setXYZW(fall.n, way.x, way.y, way.z, length);
  aKind.setXYZW(fall.n++, kind, seed, amount, phase);
}

/** A far cloud in low quality: one curtain from its center level to the ground along the fall's way, as wide as its footprint. */
function renderWeatherFall_curtain(fall: RenderWeatherFall, ask: RenderWeatherFallAsk): void {
  const snow = ask.snow >= 0.5;
  const length = renderWeatherFall_way(ask, snow);
  const { snowCurtain, rainCurtain } = renderWeatherFallShader_KIND;
  renderWeatherFall_put(fall, ask.center, ask.extent * 2, length, snow ? snowCurtain : rainCurtain, ask.id % 97, ask.rain * (1 + ask.storm), 0);
  fall.curtains++;
}

/** The way down for a cloud (into `way`: −up plus the wind's sideways part × tilt; straight down in still air) and its length to the ground. */
function renderWeatherFall_way(cloud: RenderWeatherFallCloud, snow: boolean): number {
  const c = config;
  side.copy(cloud.wind).addScaledVector(cloud.up, -cloud.wind.dot(cloud.up)).multiplyScalar(snow ? c.snowTilt : c.rainTilt);
  way.copy(cloud.up).negate().add(side).normalize();
  const height = Math.max(0.5, cloud.center.length() - cloud.ground);
  return height / Math.max(0.15, -way.dot(cloud.up));
}

/** `count` drops or flakes of one cloud (at most `cap`), in showers under its puffs in turn. */
function renderWeatherFall_showers(fall: RenderWeatherFall, cloud: RenderWeatherFallCloud, count: number, snow: boolean, cap: number): void {
  const length = renderWeatherFall_way(cloud, snow);
  const phase = (fall.time * (snow ? config.snowSpeed : config.dropSpeed) / length) % 1;
  const kind = snow ? renderWeatherFallShader_KIND.snow : renderWeatherFallShader_KIND.rain;
  const total = Math.min(count, cap, snow ? MAX_FLAKES - fall.f : MAX_DROPS - fall.d);
  for (let k = 0; k * renderWeatherFallShader_DROPS < total; k++) {
    const spot = cloud.spots > 0 ? cloud.footprint[k % cloud.spots] : null;
    const seed = Math.floor(renderWeatherFall_hash(cloud.id * 131 + k * 7 + (snow ? 50000 : 0)) * 1000) * renderWeatherFallShader_DROPS;
    renderWeatherFall_put(fall, spot?.at ?? cloud.center, spot?.r ?? cloud.size * 0.55, length, kind, seed, Math.min(renderWeatherFallShader_DROPS, total - k * renderWeatherFallShader_DROPS), phase);
  }
  if (snow) fall.f += Math.max(0, total);
  else fall.d += Math.max(0, total);
}

/** 0 … 1 from an integer (drawing only). */
function renderWeatherFall_hash(n: number): number {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}
