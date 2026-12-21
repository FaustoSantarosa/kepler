// @file A planet's or moon's physical values from the seed, as one causal chain (notes WORLD.md §7): core and surface ->
// gravity-magnetism -> atmosphere -> pressure -> ocean -> caves -> base temperature. Integers only; lengths in tenths
// of a world unit (r10). Values only: worldBodyMap turns them into per-cell maps. Ranges in worldBody.config.json.
import config from './worldBody.config.json';
import { gameRandom_PURPOSE, gameRandom_below, gameRandom_range } from './gameRandom';
import type { WorldSystem, WorldSystemBody } from './worldSystem';
import { worldSystem_CONFIG } from './worldSystem';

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
  /** density × (airHeight − heightLift) / densityDivisor: the taller shell is thinner, the pressure stays (0 without air). */
  pressure: number;
  ocean: WorldBodyLiquid | null;
  /** Sea level against the ground: 0 lowest ground, 100 highest, above 100 submerged. */
  oceanLevelPercent: number;
  /** Sea surface radius (r10), 0 without a sea. */
  oceanLevel: number;
  caves: boolean;
  caveFloor: number;
  /** Cave floor below the core: too hot, lava seas in its low parts. */
  caveHot: boolean;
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
}

export interface WorldBodyConfig {
  planets: { coreRadius: number[]; groundRange: number };
  moons: { coreRadius: number[]; groundRange: number };
  core: Record<WorldBodyCore, number> & { divisor: number; surfaceMaterials: number; lavaIslandPercent: number[] };
  gravity: { steps: number[] };
  atmosphere: Record<WorldBodyAir, number> & {
    minGravity: number; fullGravity: number; chanceAtMin: number; height: number[]; heightScale: number; heightLift: number; densityDivisor: number;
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
  temperature: {
    starHeat: number[]; coolPer100: number; jitter: number[]; pole: number; lockHot: number; lockCold: number;
    dampPressure: number; denseMean: number; habitable: number; hotCave: number; caveInsulation: number; shadowRing: number;
  };
  freezing: Record<WorldBodyLiquid, number>;
  tides: Record<WorldBodyLiquid | 'lava', number> & { referenceGravity: number };
}

export const worldBody_CONFIG = config as unknown as WorldBodyConfig;

export interface WorldBodyRng {
  range: (min: number, max: number) => number;
  below: (n: number) => number;
}

/** Draws in a fixed order for one body; `stream` keeps the values (0) and the maps (1) apart. */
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

/** The values of a planet or moon (null for a sun). Same seed and settings: same values. */
export function worldBody_values(system: WorldSystem, index: number, settings: WorldBodyConfig = worldBody_CONFIG): WorldBodyValues | null {
  const body = system.bodies[index];
  if (!body || body.kind === 'star') return null;
  const rng = worldBody_rng(system.seed, index, 0);
  const kind = body.kind;
  const S = settings;
  const ranges = kind === 'moon' ? S.moons : S.planets;
  const surfaceRadius = body.size * 5;
  const coreRadius = rng.range(ranges.coreRadius[0], ranges.coreRadius[1]);
  const core = worldBody_CORES[rng.below(worldBody_CORES.length)];
  const density = S.core[core];
  const surfaceMaterial = rng.below(Math.max(1, S.core.surfaceMaterials));
  const lavaWorld = surfaceRadius < coreRadius;
  const islandPercent = lavaWorld ? rng.range(S.core.lavaIslandPercent[0], S.core.lavaIslandPercent[1]) : 0;
  const gravityMagnetism = surfaceRadius + Math.floor((coreRadius * density) / Math.max(1, S.core.divisor));
  const gravityStep = S.gravity.steps.filter((step) => gravityMagnetism >= step).length;

  const A = S.atmosphere;
  const hasAir = rng.below(100) < worldBody_chance(gravityMagnetism, A.minGravity, A.fullGravity, A.chanceAtMin);
  const air = hasAir ? worldBody_AIRS[rng.below(worldBody_AIRS.length)] : null;
  const airDensity = air ? A[air] : 0;
  const airBase = air ? rng.range(A.height[0], A.height[1]) : 0;
  const airHeight = air ? airBase * A.heightScale + A.heightLift : 0;
  const pressure = air ? Math.floor((airDensity * (airHeight - A.heightLift)) / Math.max(1, A.densityDivisor)) : 0;

  const hotSide = worldBody_hotSide(system, body);
  const O = S.ocean;
  const hasOcean = !lavaWorld && rng.below(100) < worldBody_chance(pressure, O.minPressure, O.fullPressure, O.chanceAtMin);
  let ocean: WorldBodyLiquid | null = hasOcean ? worldBody_LIQUIDS[rng.below(worldBody_LIQUIDS.length)] : null;
  let oceanLevelPercent = ocean ? rng.range(O.levelPercent[0], O.levelPercent[1]) : 0;
  // A body with a hot face is never submerged: its sun-facing 2/5 has no depressions.
  if (hotSide !== 0) oceanLevelPercent = Math.min(95, oceanLevelPercent);
  const low = surfaceRadius - (ranges.groundRange >> 1);
  let oceanLevel = 0;
  if (ocean) {
    const top = surfaceRadius + airBase - O.airGap;
    const bottom = coreRadius + O.coreGap;
    oceanLevel = Math.max(bottom, Math.min(top, low + Math.floor((oceanLevelPercent * ranges.groundRange) / 100)));
    oceanLevelPercent = Math.floor(((oceanLevel - low) * 100) / Math.max(1, ranges.groundRange));
    if (oceanLevelPercent <= 0 || top < bottom) {
      ocean = null;
      oceanLevel = 0;
      oceanLevelPercent = 0;
    }
  }

  const C = S.caves;
  const caves = surfaceRadius - coreRadius >= C.margin;
  const caveFloor = caves ? rng.range(Math.max(1, coreRadius - C.floorBelowCore), surfaceRadius - C.roofGap) : 0;
  const holes = caves ? 1 + rng.range(0, Math.floor(surfaceRadius / Math.max(1, C.holesRadius))) : 0;
  const stalactites = rng.below(2) === 0 ? 'smooth' : 'pointy';

  const T = S.temperature;
  const planet = kind === 'moon' ? system.bodies[body.parent] : body;
  const starHue = Math.max(0, Math.min(T.starHeat.length - 1, Math.floor((system.bodies[0].temperature - 3000) / 2000)));
  const fromDistance = T.starHeat[starHue] - Math.floor(((planet.orbitRadius - worldSystem_CONFIG.planets.firstOrbit) * T.coolPer100) / 100) + rng.range(T.jitter[0], T.jitter[1]);
  const dampPercent = Math.floor((100 * T.dampPressure) / (T.dampPressure + pressure));
  const baseTemperature = T.denseMean + Math.trunc(((fromDistance - T.denseMean) * dampPercent) / 100);

  const shadowMoon = kind === 'planet' && body.tideLocked && body.lockedMoon >= 0 ? body.lockedMoon : -1;
  const shadowRadius = shadowMoon >= 0 ? Math.min(surfaceRadius - 1, system.bodies[shadowMoon].size * 5) : 0;

  return {
    index, kind, surfaceRadius, coreRadius, core, density, surfaceMaterial, lavaWorld, islandPercent, gravityMagnetism, gravityStep,
    air, airDensity, airBase, airHeight, pressure, ocean, oceanLevelPercent, oceanLevel, caves, caveFloor, caveHot: caves && caveFloor < coreRadius,
    holes, stalactites, hotSide, shadowMoon, shadowRadius, baseTemperature, dampPercent,
  };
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
