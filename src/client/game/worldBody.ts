// @file A planet's or moon's physical values (notes WORLD.md §7, §11): their shape, the body config and its random
// stream. Rolled once per system by worldBodyRoll (core and surface -> gravity-magnetism -> atmosphere -> pressure ->
// orbit and temperature -> ocean -> caves); worldBodyMap turns them into per-cell maps. Integers only; lengths in
// tenths of a world unit (r10). Ranges in worldBody.config.json.
import config from './worldBody.config.json';
import { gameRandom_PURPOSE, gameRandom_below, gameRandom_range } from './gameRandom';
import type { WorldSystem, WorldSystemBody } from './worldSystem';

export type WorldBodyCore = 'hydrogen' | 'nickel' | 'silicate';
export type WorldBodyAir = 'nitrogen' | 'methane' | 'helium' | 'oxygen' | 'carbon';
export type WorldBodyLiquid = 'methane' | 'water' | 'ammonia';

export const worldBody_CORES: readonly WorldBodyCore[] = ['hydrogen', 'nickel', 'silicate'];
export const worldBody_AIRS: readonly WorldBodyAir[] = ['nitrogen', 'methane', 'helium', 'oxygen', 'carbon'];
export const worldBody_LIQUIDS: readonly WorldBodyLiquid[] = ['methane', 'water', 'ammonia'];

export interface WorldBodyValues {
  index: number;
  kind: 'planet' | 'moon';
  /** Radii (r10: tenths of a world unit). The surface is the body's size (radius = size / 2 units). */
  surfaceRadius: number;
  coreRadius: number;
  core: WorldBodyCore;
  density: number;
  /** Placeholder surface material 0..n-1 (PH1…). */
  surfaceMaterial: number;
  /** The core is bigger than the surface: its lava is the outer shell, surface material only as islands. */
  lavaWorld: boolean;
  /** Share of a lava world's outside that is islands (0 otherwise). */
  islandPercent: number;
  /** surface + core × density / divisor; and the game's gravity step 0 (very low) … 4 (high). */
  gravityMagnetism: number;
  gravityStep: number;
  air: WorldBodyAir | null;
  airDensity: number;
  /** The drawn height (r10): what the sea's cap and the pressure read, as before atmospheres grew. */
  airBase: number;
  /** The atmosphere shell's height over the surface (r10): base × heightScale + heightLift (0 without air). */
  airHeight: number;
  /** How its swirls look (drawing only): 0 long calm bands … 100 tight round swirls (0 without air). */
  airMorph: number;
  /** density × (airHeight − heightLift) / densityDivisor: the taller shell is thinner, the pressure stays (0 without air). */
  pressure: number;
  ocean: WorldBodyLiquid | null;
  /** Sea level against the ground: 0 lowest ground, 100 highest, above 100 submerged. */
  oceanLevelPercent: number;
  /** Sea surface radius (r10), 0 without a sea. */
  oceanLevel: number;
  /** Room for caves (surface − core ≥ the margin); each cave's floor is the map's (worldBodyMap pockets). */
  caves: boolean;
  holes: number;
  stalactites: 'smooth' | 'pointy';
  /** Which way along the body's +X faces the sun for good (1 locked planet, -1 locked moon of a locked planet), 0 none. */
  hotSide: number;
  /** Locked planet with a locked moon held toward the sun: that moon, and its shadow's radius on this body (r10). */
  shadowMoon: number;
  shadowRadius: number;
  /** Before latitude and facing: from distance, pulled toward denseMean by pressure. */
  baseTemperature: number;
  /** How much of every temperature contrast is left (100 = no air … near 0 = very dense). */
  dampPercent: number;
  /** Day/night swing (± °C) everywhere; 0 on a body locked to the sun (notes WORLD.md §12). */
  swingDay: number;
  /** Season swing (± °C) at the poles, none at the equator: from the axial tilt (a moon's own, once per orbit round its planet). */
  swingSeason: number;
  /** What this body must have (WORLD.md §11): a habitable zone (the first body), an atmosphere (the second), or nothing. */
  need: WorldBodyNeed;
}

export type WorldBodyNeed = 'habitable' | 'air' | null;

export interface WorldBodyConfig {
  planets: { coreRadius: number[]; groundRange: number };
  moons: { coreRadius: number[]; groundRange: number };
  core: Record<WorldBodyCore, number> & { divisor: number; surfaceMaterials: number; lavaIslandPercent: number[] };
  gravity: { steps: number[] };
  atmosphere: Record<WorldBodyAir, number> & {
    minGravity: number; fullGravity: number; chanceAtMin: number; height: number[]; morph: number[]; heightScale: number; heightLift: number; densityDivisor: number;
  };
  clouds: { altitude: number; spread: number; room: number; lowest: number };
  habitable: { gravity: number[]; temperature: number[] };
  ocean: { minPressure: number; fullPressure: number; chanceAtMin: number; levelPercent: number[]; coreGap: number; airGap: number; depressions: number[] };
  /**
   * Caves (notes WORLD.md §7): holesRadius = surface radius per possible extra hole; holeCells (surface cells) and
   * pocketCells (cave cells, half the grid) as ranges; joinRings = the wall band's width in cave rings; roundness = how
   * much a cell with more selected neighbors is preferred while growing; roof, stalactiteDepth, floorNoise and minClear
   * in z units (64 per world unit).
   */
  caves: {
    margin: number; holesRadius: number; holeCells: number[]; pocketCells: number[]; joinRings: number[]; roundness: number;
    roof: number; stalactiteDepth: number; floorNoise: number; minClear: number; floorBelowCore: number; roofGap: number; seaPercent: number;
  };
  /**
   * sunHeat: heat at the first orbit of an average system, scaled by two factors (factorPercent, average 100): the suns'
   * summed sizes and summed color heats (colorHeat per kind, red … white-blue), each mapped [least, average, most] by
   * sizeSum / heatSum. bandMargin: degrees kept over the habitable minimum when an orbit is narrowed to it. dayNight: the
   * day/night swing (±) with no air; season: the season swing (±) at the poles at the stage's biggest axial tilt; both
   * shrink under a larger, denser air (pressure × air height). swingCap: the largest day/night swing a habitable body
   * without caves may have (its air narrowed for it); the band keeps that much room on both sides (notes WORLD.md §12).
   */
  temperature: {
    sunHeat: number; colorHeat: number[]; sizeSum: number[]; heatSum: number[]; factorPercent: number[]; bandMargin: number; dayNight: number; season: number; swingCap: number;
    coolPer100: number; jitter: number[]; pole: number; lockHot: number; lockCold: number;
    dampPressure: number; denseMean: number; habitable: number; hotCave: number; caveInsulation: number; shadowRing: number;
  };
  /** °C; `carbon` (CO₂) only for precipitation on bodies with no sea and no cave liquid (worldBodyGame_fall). */
  freezing: Record<WorldBodyLiquid | 'carbon', number>;
  tides: Record<WorldBodyLiquid | 'lava', number> & { referenceGravity: number };
}

export const worldBody_CONFIG = config as unknown as WorldBodyConfig;

export interface WorldBodyRng {
  range: (min: number, max: number) => number;
  below: (n: number) => number;
}

/** Draws in a fixed order for one body; `stream` keeps the values (0), the maps (1) and the air's morph (2) apart. */
export function worldBody_rng(seed: number, index: number, stream: number): WorldBodyRng {
  let serial = 0;
  const tick = index * 4 + stream;
  return {
    range: (min, max) => gameRandom_range(min, max, seed, tick, ++serial, gameRandom_PURPOSE.body),
    below: (n) => gameRandom_below(n, seed, tick, ++serial, gameRandom_PURPOSE.body),
  };
}

/** A chance (%) rising from `atMin` at `min` to 100 at `full`; 0 below `min`. */
export function worldBody_chance(value: number, min: number, full: number, atMin: number): number {
  if (value < min) return 0;
  if (value >= full) return 100;
  return atMin + Math.floor(((100 - atMin) * (value - min)) / Math.max(1, full - min));
}

/** The values of a planet or moon (null for a sun), rolled with the system (worldSystemRoll). */
export function worldBody_values(system: WorldSystem, index: number): WorldBodyValues | null {
  return system.values[index] ?? null;
}

/**
 * The cloud band (r10 over the surface): clouds rise from `altitude` up to `altitude + spread`, and the band (plus
 * `room` for the clouds' own height) always fits inside the atmosphere: a thin one pulls it down, never below `lowest`
 * (over the highest ground). Null without air.
 */
export function worldBody_clouds(values: WorldBodyValues, settings: WorldBodyConfig = worldBody_CONFIG): { altitude: number; spread: number } | null {
  if (!values.air) return null;
  const C = settings.clouds;
  const top = values.airHeight - C.room;
  const spread = Math.max(0, Math.min(C.spread, top - C.lowest));
  return { altitude: Math.max(C.lowest, Math.min(C.altitude, top - spread)), spread };
}

/**
 * Which way along +X faces the sun for good. A locked planet's +X faces the center. A locked moon of a locked planet
 * is held between it and the sun (worldSystem), its +X facing the planet, so the sun is at its -X.
 */
export function worldBody_hotSide(system: WorldSystem, body: WorldSystemBody): number {
  if (!body.tideLocked) return 0;
  if (body.kind === 'planet') return 1;
  return system.bodies[body.parent]?.tideLocked ? -1 : 0;
}
