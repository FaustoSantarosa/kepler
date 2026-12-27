// @file Clouds: born from evaporation (random places tried each step, each kept by its chance: far higher over open
// sea than over land, higher the warmer the ground is right now: worldWeather_birthWeight), forming, drifting with the wind (small ones faster), raining
// in clusters once a member's local density passes a threshold (worldWeatherCluster; all raining clouds move alike; a
// higher one makes the cluster a storm), then fading.
// Over freezing ground the rain is snow and the storm a blizzard (params.cold). Integers only.
//
// A pure function of the weather's params and the step: the same clouds in every browser, with nothing stored in the
// state or the snapshot. Each params object keeps its own run (stepped forward, with checkpoints for going back), and
// starts `warmSteps` before tick 0 so a flight begins under a lived-in sky. How a cloud's puffs gather and scatter is
// drawing (renderWeather): here a cloud is a point, a target size, a phase and how grown it is.
import { gameRandom_PURPOSE, gameRandom_range } from './gameRandom';
import type { WorldWeatherParams, WorldWeatherVec } from './worldWeather';
import { worldWeather_birthWeight, worldWeather_maxBirthWeight, worldWeather_wind } from './worldWeather';
import { gameTrig_ONE } from './gameTrig';
import { worldWeatherCluster_drain, worldWeatherCluster_link } from './worldWeatherCluster';

/** forming → drifting → (raining →) fading → gone. */
export const worldWeatherClouds_PHASE = { forming: 0, drifting: 1, raining: 2, fading: 3 } as const;

/** Position: a point on the unit sphere × worldWeatherClouds_SCALE (the body's own frame). */
export const worldWeatherClouds_SCALE = 1 << 20;

export interface WorldWeatherCloudsCloud {
  id: number;
  at: WorldWeatherVec;
  /** Target size, world units × 100. */
  size: number;
  phase: number;
  /** 0 (puffs scattered and tiny) … 1000 (gathered, full size). */
  grow: number;
  /** Left in this phase: steps (drifting), hundredths of a step (raining: worldWeatherCluster_drain). */
  timer: number;
  /** Local density last step (its cluster rains once a member reaches settings.rainDensity). */
  density: number;
  /** Its cluster (lowest member id), member count, and 1 when the cluster rains / is a storm (worldWeatherCluster). */
  cluster: number;
  members: number;
  wet: number;
  storm: number;
}

interface WorldWeatherCloudsRun {
  step: number;
  nextId: number;
  clouds: WorldWeatherCloudsCloud[];
}

/** Clouds at a step and the next one (to draw between them). */
export interface WorldWeatherCloudsAt {
  step: number;
  now: readonly WorldWeatherCloudsCloud[];
  next: readonly WorldWeatherCloudsCloud[];
}

/** One cloud as drawing takes it (renderWeather's cloud): directions, world units, 0…1 fractions. */
export interface WorldWeatherCloudsView {
  id: number;
  from: [number, number, number];
  to: [number, number, number];
  size: number;
  growFrom: number;
  growTo: number;
  raining: boolean;
  /** Raining with the local density at the storm threshold or over (denser rain, lightning: worldWeatherStorm). */
  storm: boolean;
  /** The ground under it is freezing: snow (blizzard when `storm`) instead of rain (storm). */
  snow: boolean;
  /** The wind at the cloud (planet frame, 1 = 100 %): precipitation leans with it. */
  wind: [number, number, number];
  /** Local density over the rain threshold. */
  density: number;
}

const CHECKPOINT_EVERY = 256;
/** Random draws for the birth tries sit above every cloud's own (id × 64 + …), 64 per try. */
const TRY_THINGS = 1 << 28;
const P = worldWeatherClouds_SCALE;

interface WorldWeatherCloudsCache {
  run: WorldWeatherCloudsRun;
  checkpoints: Map<number, WorldWeatherCloudsRun>;
  at: WorldWeatherCloudsAt | null;
  /** The run one step past `run`, worked out early (worldWeatherClouds_prepare) so the step change costs a copy only. */
  ahead: WorldWeatherCloudsRun | null;
}

const cache = new WeakMap<WorldWeatherParams, WorldWeatherCloudsCache>();

/** The weather step a tick falls in. */
export function worldWeatherClouds_step(p: WorldWeatherParams, tick: number): number {
  return Math.floor(tick / p.settings.stepTicks);
}

/** The clouds at the step holding `tick`, and at the step after. */
export function worldWeatherClouds_at(p: WorldWeatherParams, tick: number): WorldWeatherCloudsAt {
  const step = worldWeatherClouds_step(p, tick);
  let c = cache.get(p);
  if (!c) {
    const start = { step: -p.settings.warmSteps, nextId: 1, clouds: [] };
    c = { run: start, checkpoints: new Map([[start.step, worldWeatherClouds_copy(start)]]), at: null, ahead: null };
    cache.set(p, c);
  }
  if (c.at?.step === step) return c.at;
  if (c.at?.step === step - 1) {
    if (c.ahead?.step === step + 1) {
      c.run = c.ahead;
      c.ahead = null;
    } else worldWeatherClouds_advance(p, c, step + 1);
    c.at = { step, now: c.at.next, next: worldWeatherClouds_copy(c.run).clouds };
    return c.at;
  }
  worldWeatherClouds_advance(p, c, step);
  const now = worldWeatherClouds_copy(c.run).clouds;
  worldWeatherClouds_advance(p, c, step + 1);
  c.at = { step, now, next: worldWeatherClouds_copy(c.run).clouds };
  return c.at;
}

/**
 * Works out the next weather step ahead of time, when the clouds at `tick` are already known and the step after next
 * is not: the step change then costs a copy only. Called for one body per frame (appBodies), so every body's step
 * lands on a different frame. Changes no result. Returns whether it did a step.
 */
export function worldWeatherClouds_prepare(p: WorldWeatherParams, tick: number): boolean {
  const c = cache.get(p);
  const step = worldWeatherClouds_step(p, tick);
  if (!c || c.at?.step !== step || c.ahead || c.run.step !== step + 1) return false;
  const ahead = worldWeatherClouds_copy(c.run);
  worldWeatherClouds_tick(p, ahead);
  if (ahead.step % CHECKPOINT_EVERY === 0) c.checkpoints.set(ahead.step, worldWeatherClouds_copy(ahead));
  c.ahead = ahead;
  return true;
}

/** The clouds at the step holding `tick` and the next one, as plain data for drawing (between the two steps). */
export function worldWeatherClouds_view(p: WorldWeatherParams, tick: number): { clouds: WorldWeatherCloudsView[]; fromTick: number; stepTicks: number } {
  const at = worldWeatherClouds_at(p, tick);
  const next = new Map(at.next.map((c) => [c.id, c]));
  const worldWeatherClouds_unit = (v: readonly number[]): [number, number, number] => [v[0] / P, v[1] / P, v[2] / P];
  const clouds = at.now.map((c): WorldWeatherCloudsView => {
    const after = next.get(c.id);
    return {
      id: c.id, from: worldWeatherClouds_unit(c.at), to: worldWeatherClouds_unit((after ?? c).at), size: c.size / 100,
      growFrom: c.grow / 1000, growTo: (after?.grow ?? 0) / 1000,
      raining: c.phase === worldWeatherClouds_PHASE.raining, storm: worldWeatherClouds_storm(p, c),
      snow: c.phase === worldWeatherClouds_PHASE.raining && worldWeatherClouds_snow(p, c, at.step),
      wind: worldWeather_wind(p, at.step * p.settings.stepTicks, c.at).map((w) => w / gameTrig_ONE) as [number, number, number], density: c.density / Math.max(1, p.settings.rainDensity),
    };
  });
  return { clouds, fromTick: at.step * p.settings.stepTicks, stepTicks: p.settings.stepTicks };
}

/** Whether a cloud is a storm now: raining, in a cluster with a member at the storm density or over. */
export function worldWeatherClouds_storm(_p: WorldWeatherParams, cloud: WorldWeatherCloudsCloud): boolean {
  return cloud.phase === worldWeatherClouds_PHASE.raining && cloud.storm === 1;
}

const snowCache = new WeakMap<WorldWeatherParams, { step: number; snow: Map<number, boolean> }>();

/** Whether a cloud's precipitation is snow at a step (the ground under it freezing; asked once per cloud and step). */
export function worldWeatherClouds_snow(p: WorldWeatherParams, cloud: WorldWeatherCloudsCloud, step: number): boolean {
  if (!p.cold) return false;
  let c = snowCache.get(p);
  if (!c || c.step !== step) snowCache.set(p, (c = { step, snow: new Map() }));
  let snow = c.snow.get(cloud.id);
  if (snow === undefined) c.snow.set(cloud.id, (snow = p.cold(cloud.at, step * p.settings.stepTicks)));
  return snow;
}

/** Runs the clouds to `step` (from the closest checkpoint when going back). */
function worldWeatherClouds_advance(p: WorldWeatherParams, c: WorldWeatherCloudsCache, step: number): void {
  c.ahead = null;
  if (c.run.step > step) {
    let best = -Infinity;
    for (const k of c.checkpoints.keys()) if (k <= step && k > best) best = k;
    if (best === -Infinity) best = -p.settings.warmSteps;
    c.run = worldWeatherClouds_copy(c.checkpoints.get(best) ?? { step: best, nextId: 1, clouds: [] });
  }
  while (c.run.step < Math.max(step, -p.settings.warmSteps)) {
    worldWeatherClouds_tick(p, c.run);
    if (c.run.step % CHECKPOINT_EVERY === 0) c.checkpoints.set(c.run.step, worldWeatherClouds_copy(c.run));
  }
}

/** One weather step: new clouds, density, phases, drift. */
function worldWeatherClouds_tick(p: WorldWeatherParams, run: WorldWeatherCloudsRun): void {
  const s = p.settings;
  const step = run.step;
  const worldWeatherClouds_roll = (min: number, max: number, thing: number) => gameRandom_range(min, max, p.seed ^ (p.body * 7919), step, thing, gameRandom_PURPOSE.weather);
  // Evaporation: places tried per 100 steps = evaporation × the highest weight / 100 (the whole part every step, the rest
  // by chance); each is kept with chance weight / highest (open sea at 0 °C keeps `evaporation` clouds per 100 steps).
  const most = worldWeather_maxBirthWeight(s);
  const rate = Math.floor((p.evaporation * most) / 100);
  const tries = Math.floor(rate / 100) + (worldWeatherClouds_roll(0, 99, 0) < rate % 100 ? 1 : 0);
  const tick0 = step * s.stepTicks;
  for (let k = 0; k < tries && run.clouds.length < p.maxClouds; k++) {
    const thing = TRY_THINGS + k * 64;
    const at = worldWeatherClouds_randomPoint(worldWeatherClouds_roll, thing);
    const weight = p.ground ? worldWeather_birthWeight(s, p.ground(at, tick0)) : 100;
    if (worldWeatherClouds_roll(0, most - 1, thing + 63) >= weight) continue;
    const id = run.nextId++;
    run.clouds.push({ id, at, size: worldWeatherClouds_roll(s.size[0], s.size[1], id * 8 + 4), phase: worldWeatherClouds_PHASE.forming, grow: 0, timer: 0, density: 0, cluster: id, members: 1, wet: 0, storm: 0 });
  }
  worldWeatherClouds_density(p, run.clouds);
  worldWeatherCluster_link(p, run.clouds, P, worldWeatherClouds_PHASE.raining, worldWeatherClouds_PHASE.fading);
  const tick = step * s.stepTicks;
  const kept: WorldWeatherCloudsCloud[] = [];
  for (const cloud of run.clouds) {
    if (cloud.phase === worldWeatherClouds_PHASE.forming) {
      cloud.grow = Math.min(1000, cloud.grow + Math.ceil(1000 / Math.max(1, s.formSteps)));
      if (cloud.grow >= 1000) Object.assign(cloud, { phase: worldWeatherClouds_PHASE.drifting, timer: worldWeatherClouds_roll(s.lifeSteps[0], s.lifeSteps[1], cloud.id * 8 + 5) });
    } else if (cloud.phase === worldWeatherClouds_PHASE.drifting) {
      // Its whole cluster rains once a member is dense enough (or already rains): it joins.
      if (cloud.wet) Object.assign(cloud, { phase: worldWeatherClouds_PHASE.raining, timer: worldWeatherClouds_roll(s.rainSteps[0], s.rainSteps[1], cloud.id * 8 + 6) * 100 });
      else if (--cloud.timer <= 0) cloud.phase = worldWeatherClouds_PHASE.fading;
    } else if (cloud.phase === worldWeatherClouds_PHASE.raining) {
      cloud.timer -= worldWeatherCluster_drain(p, cloud.members);
      if (cloud.timer <= 0) cloud.phase = worldWeatherClouds_PHASE.fading;
    } else {
      cloud.grow -= Math.ceil(1000 / Math.max(1, s.fadeSteps));
      if (cloud.grow <= 0) continue;
    }
    worldWeatherClouds_move(p, tick, cloud);
    kept.push(cloud);
  }
  run.clouds = kept;
  run.step++;
}

/** Each cloud's local density: the sizes of the clouds around it (itself too), less with distance, by how grown. */
function worldWeatherClouds_density(p: WorldWeatherParams, clouds: WorldWeatherCloudsCloud[]): void {
  const reach = p.settings.densityReach;
  for (const a of clouds) {
    let sum = 0;
    for (const b of clouds) {
      const d = [a.at[0] - b.at[0], a.at[1] - b.at[1], a.at[2] - b.at[2]];
      // Chord on the shell in world units × 100 (positions are in units of P per shell radius).
      const distance = Math.floor((Math.floor(Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2])) * p.radius) / P);
      if (distance < reach) sum += Math.floor((b.size * b.grow * (reach - distance)) / (1000 * reach));
    }
    a.density = sum;
  }
}

/** Drift with the wind: small clouds faster; raining clouds all at the same speed. Kept on the shell. */
function worldWeatherClouds_move(p: WorldWeatherParams, tick: number, cloud: WorldWeatherCloudsCloud): void {
  const s = p.settings;
  const wind = worldWeather_wind(p, tick, cloud.at);
  const raining = cloud.phase === worldWeatherClouds_PHASE.raining;
  const at = [0, 1, 2].map((k) => cloud.at[k] + (raining ? Math.trunc((wind[k] * s.rainSpeed) / 100) : Math.trunc((wind[k] * s.speed) / Math.max(1, cloud.size))));
  const length = Math.max(1, Math.floor(Math.sqrt(at[0] * at[0] + at[1] * at[1] + at[2] * at[2])));
  cloud.at = at.map((v) => Math.trunc((v * P) / length)) as WorldWeatherVec;
}

/** A random point on the shell (× P): a random point in the cube, kept if inside the ball, pushed out to its surface. */
function worldWeatherClouds_randomPoint(worldWeatherClouds_roll: (min: number, max: number, thing: number) => number, thing: number): WorldWeatherVec {
  for (let k = 0; k < 16; k++) {
    const v = [0, 1, 2].map((axis) => worldWeatherClouds_roll(-1024, 1024, thing + k * 3 + axis + 1));
    const l2 = v[0] * v[0] + v[1] * v[1] + v[2] * v[2];
    if (l2 > 1024 * 1024 || l2 < 64 * 64) continue;
    const length = Math.floor(Math.sqrt(l2));
    return v.map((x) => Math.trunc((x * P) / length)) as WorldWeatherVec;
  }
  return [0, P, 0];
}

function worldWeatherClouds_copy(run: WorldWeatherCloudsRun): WorldWeatherCloudsRun {
  return { step: run.step, nextId: run.nextId, clouds: run.clouds.map((c) => ({ ...c, at: [...c.at] as WorldWeatherVec })) };
}
