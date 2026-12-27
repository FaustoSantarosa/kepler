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
import type { HexGrid } from './hexGrid';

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
  /** Randomness: how much the wind's direction wanders (0..100 % of wobbleDegrees), drawn per body. */
  directionWobble: number[];
  /** Randomness: how much the wind's strength wanders (± % of its base strength), drawn per body. */
  strengthWobble: number[];
  /** Axis lean at a full direction wobble (degrees). */
  wobbleDegrees: number;
  /** Randomness: steps between two wobble targets (low = fast changes), drawn per body. */
  periodSteps: number[];
  /** Evaporation: new clouds per 100 steps over open sea at 0 °C, drawn per body (each place's chance: worldWeather_birthWeight). */
  evaporation: number[];
  /** A place over land, ice or lava forms clouds at this % of the chance over open sea. */
  dryPercent: number;
  /** Extra chance (%) per degree of the ground's temperature right now (only above 0 °C), up to heatCeiling degrees. */
  heatPercentPerDegree: number;
  heatCeiling: number;
  /** Most clouds a body has at once, drawn per body [min, max]: no new cloud forms while it has this many. */
  maxClouds: number[];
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
  /** Density at which a raining cloud is a storm (denser rain, lightning). */
  stormDensity: number;
  /** Chance (%) per weather step that a storm cloud throws a lightning strike. */
  strikePercent: number;
  /** Ground cells a strike ends on, diced per strike [min, max]; n ends = n − 1 bifurcations. */
  strikeEnds: number[];
  /** How far from the cloud's foot the ends land, % of the cloud's size. */
  strikeSpreadPercent: number;
  /** Clouds whose drawn radii overlap (× this %) belong to one cluster: it rains, and storms, as a whole. */
  clusterLink: number;
  /** Each extra cloud in a raining cloud's cluster makes its rain run out this % faster (negative: slower). */
  clusterRainDrain: number;
  /** The slowest a rain timer may run out, % of normal (a floor for negative drains). */
  rainDrainMin: number;
  /** Whether blizzards (storms over freezing ground) throw lightning too. */
  blizzardLightning: boolean;
  /** A storm or blizzard within this distance of a crew member (world units × 100, on the cloud shell) jams the radio. */
  interferenceReach: number;
}

export const worldWeather_CONFIG = config as WorldWeatherConfig;

/** One body's weather inputs (a new object = a new weather: clouds are simulated again from the start). */
export interface WorldWeatherParams {
  seed: number;
  body: number;
  locked: boolean;
  /** Base wind % (0 = still air). */
  strength: number;
  /** Randomness: direction wobble 0..100 %, strength wobble ± %, and their period in steps. */
  directionWobble: number;
  strengthWobble: number;
  periodSteps: number;
  /** New clouds per 100 steps over open sea at 0 °C (other places: worldWeather_birthWeight). */
  evaporation: number;
  /** What lies under a point (any length) at a tick: open sea or not, and its temperature right now (set by
   * gameWeather; absent = open sea at 0 °C everywhere). */
  ground?: (at: WorldWeatherVec, tick: number) => WorldWeatherGround;
  /** Most clouds at once on this body. */
  maxClouds: number;
  /** Radius of the cloud shell (world units × 100), for distances between clouds. */
  radius: number;
  /** The season at a tick: −ONE (southern summer) … ONE (northern summer). */
  season: (tick: number) => number;
  /** Whether the ground under a point (any length) is at or under its liquid's freezing point at a tick: snow instead of
   * rain (set by gameWeather from the body's temperatures; absent = never). */
  cold?: (at: WorldWeatherVec, tick: number) => boolean;
  settings: WorldWeatherConfig;
}

/** The ground under a point for cloud birth. */
export interface WorldWeatherGround {
  sea: boolean;
  /** Degrees C right now (day and season swing included). */
  temperature: number;
}

/** The wind's axis, season and strength at a tick (the same for every point). */
export interface WorldWeatherNow {
  axis: WorldWeatherVec;
  season: number;
  strength: number;
}

const ONE = gameTrig_ONE;

/** A body's weather from the solar system; `air` false = none (where clouds form: `ground`, added by gameWeather). */
export function worldWeather_params(system: WorldSystem, index: number, air: boolean, radius: number, settings = worldWeather_CONFIG): WorldWeatherParams {
  const body = system.bodies[index];
  const worldWeather_pick = (range: number[], k: number) => gameRandom_range(range[0], range[1], system.seed, 70 + k, index, gameRandom_PURPOSE.weather);
  const degrees = Math.floor((Math.abs(body.axisTilt) * 360) / 4096);
  return {
    seed: system.seed, body: index, locked: body.tideLocked,
    strength: !air ? 0 : body.tideLocked ? settings.lockedStrength : Math.floor((degrees * settings.strengthPerDegree) / 10),
    directionWobble: worldWeather_pick(settings.directionWobble, 0), strengthWobble: worldWeather_pick(settings.strengthWobble, 4), periodSteps: Math.max(1, worldWeather_pick(settings.periodSteps, 1)),
    evaporation: air ? worldWeather_pick(settings.evaporation, 2) : 0, maxClouds: worldWeather_pick(settings.maxClouds, 3), radius,
    season: (tick) => worldWeather_season(system, index, tick), settings,
  };
}

/** A place's cloud birth weight (100 = open sea at 0 °C or colder): × dryPercent off the sea, + heatPercentPerDegree per degree above 0. */
export function worldWeather_birthWeight(settings: WorldWeatherConfig, ground: WorldWeatherGround): number {
  const heat = Math.min(Math.max(0, Math.floor(ground.temperature)), settings.heatCeiling);
  return Math.floor(((ground.sea ? 100 : settings.dryPercent) * (100 + heat * settings.heatPercentPerDegree)) / 100);
}

/** The highest birth weight (open sea at heatCeiling or hotter). */
export function worldWeather_maxBirthWeight(settings: WorldWeatherConfig): number {
  return 100 + Math.max(0, settings.heatCeiling) * settings.heatPercentPerDegree;
}

/**
 * The ground under points for cloud birth: the cell nearest each point (walking from the last one found), whether it
 * is open sea, and its temperature at the tick.
 */
export function worldWeather_ground(grid: HexGrid, sea: (cell: number, tick: number) => boolean, temperature: (cell: number, tick: number) => number): (at: WorldWeatherVec, tick: number) => WorldWeatherGround {
  let cell = 0;
  return (at, tick) => {
    cell = worldWeather_cellUnder(grid, at, cell);
    return { sea: sea(cell, tick), temperature: temperature(cell, tick) };
  };
}

/** The cell nearest a direction: from `from`, step to the neighbor closest to it until none is closer (the grid is convex). */
export function worldWeather_cellUnder(grid: HexGrid, at: WorldWeatherVec, from: number): number {
  const p = grid.positions;
  const worldWeather_dot = (c: number) => p[c * 3] * at[0] + p[c * 3 + 1] * at[1] + p[c * 3 + 2] * at[2];
  let cell = from < grid.cellCount ? from : 0;
  let best = worldWeather_dot(cell);
  for (let moved = true; moved;) {
    moved = false;
    const here = cell;
    for (let k = 0; k < grid.neighborCount[here]; k++) {
      const n = grid.neighbors[here * 6 + k];
      const d = worldWeather_dot(n);
      if (d > best) {
        best = d;
        cell = n;
        moved = true;
      }
    }
  }
  return cell;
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

/** The wind's axis (leaning by the direction wobble), season and strength (by the strength wobble) at a tick. */
export function worldWeather_now(p: WorldWeatherParams, tick: number): WorldWeatherNow {
  if (nowCache.params === p && nowCache.tick === tick) return nowCache.now;
  const s = p.settings;
  const span = p.periodSteps * s.stepTicks;
  const lean = Math.floor((s.wobbleDegrees * 4096) / 360);
  const a = Math.trunc((worldWeather_noise(p, tick, span, 0) * lean * p.directionWobble) / (100 * ONE));
  const b = Math.trunc((worldWeather_noise(p, tick, span, 1) * lean * p.directionWobble) / (100 * ONE));
  const ca = gameTrig_cos(a);
  const sa = gameTrig_sin(a);
  const cb = gameTrig_cos(b);
  const sb = gameTrig_sin(b);
  // Locked: the base axis is the facing one (+X); otherwise the spin axis (+Y). Both lean by the two wobble angles.
  const axis: WorldWeatherVec = p.locked
    ? [Math.trunc((ca * cb) / ONE), Math.trunc((sa * cb) / ONE), sb]
    : [Math.trunc((sa * cb) / ONE), Math.trunc((ca * cb) / ONE), sb];
  const gust = 100 * ONE + worldWeather_noise(p, tick, span, 2) * p.strengthWobble;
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
