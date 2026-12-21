// @file Weather: a body's wind field (one axis for the whole sphere, set by the season, wobbling by the body's
// randomness) and the numbers its clouds follow (worldWeatherClouds). Integers only, a pure function of the seed and tick.
//
// notes/WORLD.md §8. In the body's own frame (spin axis +Y): in a hemisphere's summer the wind flows from the summer
// pole to the winter pole (the axis projected on the surface); at the equinoxes it circles the equator (rotation about
// the axis, against the spin); between them both blend by the season. Strength ∝ axial tilt. A tide-locked body has no
// seasons: its wind always circles the twilight zone (rotation about its facing axis, +X). No air: no weather.
import config from './worldWeather.config.json';
import { gameRandom_PURPOSE, gameRandom_int, gameRandom_range } from './gameRandom';
import { gameTrig_ONE, gameTrig_cos, gameTrig_sin } from './gameTrig';
import type { WorldSystem } from './worldSystem';
import { worldSystem_position, worldSystem_spin } from './worldSystem';
import { worldSystemFrame_toBody } from './worldSystemFrame';

export type WorldWeatherVec = [number, number, number];

/** Numbers of worldWeather.config.json (lab: weather.html). Ranges are [min, max]; steps are weather steps. */
export interface WorldWeatherConfig {
  /** Ticks per weather step (clouds move, grow and rain once per step). */
  stepTicks: number;
  /** Steps simulated before tick 0, so a flight starts under a lived-in sky. */
  warmSteps: number;
  /** Wind % per degree of axial tilt, in tenths (40: 25° = 100 %). */
  strengthPerDegree: number;
  /** Wind % of a tide-locked body (it has no tilt). */
  lockedStrength: number;
  /** Randomness: how much the wind's axis and strength wander (0..100 %), drawn per body. */
  wobble: number[];
  /** Axis lean at a full wobble (degrees). */
  wobbleDegrees: number;
  /** Randomness: steps between two wobble targets (low = fast changes), drawn per body. */
  periodSteps: number[];
  /** Evaporation: new clouds per 100 steps, drawn per body (× dryPercent / 100 with no sea). */
  evaporation: number[];
  dryPercent: number;
  maxClouds: number;
  /** A cloud's target size (world units × 100). */
  size: number[];
  formSteps: number;
  fadeSteps: number;
  /** How long a cloud drifts before it fades on its own (unless it rains first). */
  lifeSteps: number[];
  rainSteps: number[];
  /** Drift per step = wind × speed / size; raining clouds all move by wind × rainSpeed / 100 (size no longer matters). */
  speed: number;
  rainSpeed: number;
  /** Local density: every cloud within this reach (world units × 100) adds its size, less with distance. */
  densityReach: number;
  /** Density at which a cloud starts raining. */
  rainDensity: number;
}

export const worldWeather_CONFIG = config as WorldWeatherConfig;

/** One body's weather inputs (a new object = a new weather: clouds are simulated again from the start). */
export interface WorldWeatherParams {
  seed: number;
  body: number;
  locked: boolean;
  /** Base wind % (0 = still air). */
  strength: number;
  /** Randomness: wobble 0..100 % and its period in steps. */
  wobble: number;
  periodSteps: number;
  /** New clouds per 100 steps. */
  evaporation: number;
  /** Radius of the cloud shell (world units × 100), for distances between clouds. */
  radius: number;
  /** The season at a tick: −ONE (southern summer) … ONE (northern summer). */
  season: (tick: number) => number;
  settings: WorldWeatherConfig;
}

/** The wind's axis, season and strength at a tick (the same for every point). */
export interface WorldWeatherNow {
  axis: WorldWeatherVec;
  season: number;
  strength: number;
}

const ONE = gameTrig_ONE;

/** A body's weather from the solar system; `air` false = none, `sea` = it has open liquid to evaporate. */
export function worldWeather_params(system: WorldSystem, index: number, air: boolean, sea: boolean, radius: number, settings = worldWeather_CONFIG): WorldWeatherParams {
  const body = system.bodies[index];
  const worldWeather_pick = (range: number[], k: number) => gameRandom_range(range[0], range[1], system.seed, 70 + k, index, gameRandom_PURPOSE.weather);
  const degrees = Math.floor((Math.abs(body.axisTilt) * 360) / 4096);
  const evaporation = Math.floor((worldWeather_pick(settings.evaporation, 2) * (sea ? 100 : settings.dryPercent)) / 100);
  return {
    seed: system.seed, body: index, locked: body.tideLocked,
    strength: !air ? 0 : body.tideLocked ? settings.lockedStrength : Math.floor((degrees * settings.strengthPerDegree) / 10),
    wobble: worldWeather_pick(settings.wobble, 0), periodSteps: Math.max(1, worldWeather_pick(settings.periodSteps, 1)),
    evaporation: air ? evaporation : 0, radius,
    season: (tick) => worldWeather_season(system, index, tick), settings,
  };
}

/** The season at a tick from where the sun stands: the sub-solar latitude over the axial tilt (−ONE … ONE). */
export function worldWeather_season(system: WorldSystem, index: number, tick: number): number {
  const body = system.bodies[index];
  const tiltSin = Math.abs(gameTrig_sin(body.axisTilt));
  if (body.tideLocked || tiltSin < 16) return 0;
  const here = worldSystem_position(system, index, tick);
  const length = Math.max(1, Math.floor(Math.sqrt(here[0] * here[0] + here[1] * here[1] + here[2] * here[2])));
  const toCenter: WorldWeatherVec = [Math.trunc((-here[0] * ONE) / length), Math.trunc((-here[1] * ONE) / length), Math.trunc((-here[2] * ONE) / length)];
  const sun = worldSystemFrame_toBody(body, worldSystem_spin(system, index, tick), toCenter);
  return Math.max(-ONE, Math.min(ONE, Math.trunc((sun[1] * ONE) / tiltSin)));
}

let nowCache: { params: WorldWeatherParams | null; tick: number; now: WorldWeatherNow } = { params: null, tick: 0, now: { axis: [0, ONE, 0], season: 0, strength: 0 } };

/** The wind's axis (leaning by the wobble), season and strength at a tick. */
export function worldWeather_now(p: WorldWeatherParams, tick: number): WorldWeatherNow {
  if (nowCache.params === p && nowCache.tick === tick) return nowCache.now;
  const s = p.settings;
  const span = p.periodSteps * s.stepTicks;
  const lean = Math.floor((s.wobbleDegrees * 4096) / 360);
  const a = Math.trunc((worldWeather_noise(p, tick, span, 0) * lean * p.wobble) / (100 * ONE));
  const b = Math.trunc((worldWeather_noise(p, tick, span, 1) * lean * p.wobble) / (100 * ONE));
  const ca = gameTrig_cos(a);
  const sa = gameTrig_sin(a);
  const cb = gameTrig_cos(b);
  const sb = gameTrig_sin(b);
  // Locked: the base axis is the facing one (+X); otherwise the spin axis (+Y). Both lean by the two wobble angles.
  const axis: WorldWeatherVec = p.locked
    ? [Math.trunc((ca * cb) / ONE), Math.trunc((sa * cb) / ONE), sb]
    : [Math.trunc((sa * cb) / ONE), Math.trunc((ca * cb) / ONE), sb];
  const gust = 100 * ONE + worldWeather_noise(p, tick, span, 2) * p.wobble;
  const strength = Math.max(0, Math.trunc((p.strength * gust) / (100 * ONE)));
  const now = { axis, season: p.locked ? 0 : p.season(tick), strength };
  nowCache = { params: p, tick, now };
  return now;
}

/** The wind at a point (any length; the body's own frame): a tangent vector, ONE = 100 % strength. */
export function worldWeather_wind(p: WorldWeatherParams, tick: number, at: WorldWeatherVec): WorldWeatherVec {
  const { axis, season, strength } = worldWeather_now(p, tick);
  if (strength <= 0) return [0, 0, 0];
  const length = Math.max(1, Math.floor(Math.sqrt(at[0] * at[0] + at[1] * at[1] + at[2] * at[2])));
  const n = at.map((v) => Math.trunc((v * ONE) / length)) as WorldWeatherVec;
  // Round the axis: axis × n (against the spin on a normal body).
  const round: WorldWeatherVec = [
    Math.trunc((axis[1] * n[2] - axis[2] * n[1]) / ONE),
    Math.trunc((axis[2] * n[0] - axis[0] * n[2]) / ONE),
    Math.trunc((axis[0] * n[1] - axis[1] * n[0]) / ONE),
  ];
  const along = Math.trunc((axis[0] * n[0] + axis[1] * n[1] + axis[2] * n[2]) / ONE);
  // Toward the winter pole: −season × (the axis projected on the surface).
  const zonal = ONE - Math.abs(season);
  const wind = [0, 1, 2].map((k) => {
    const projected = axis[k] - Math.trunc((along * n[k]) / ONE);
    return Math.trunc((-season * projected + zonal * round[k]) / ONE);
  });
  return wind.map((v) => Math.trunc((v * strength) / 100)) as WorldWeatherVec;
}

/** Smooth value noise in time (−ONE … ONE): a random target every `span` ticks, eased between them. */
function worldWeather_noise(p: WorldWeatherParams, tick: number, span: number, channel: number): number {
  const k = Math.floor(tick / span);
  const f = Math.floor(((tick - k * span) * ONE) / span);
  const eased = Math.floor((f * f * (3 * ONE - 2 * f)) / (ONE * ONE));
  const worldWeather_knot = (i: number) => (gameRandom_int(p.seed, i, p.body * 8 + channel, gameRandom_PURPOSE.weather) % (2 * ONE + 1)) - ONE;
  const from = worldWeather_knot(k);
  return from + Math.trunc(((worldWeather_knot(k + 1) - from) * eased) / ONE);
}
