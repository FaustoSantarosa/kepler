// @file What the game reads from the body generator (worldBody + worldBodyMap, notes WORLD.md §7): a planet's or moon's
// air as the suit, HUD and sky know it, oxygen and breathable, gravity per tick, the sea's liquid (ice and lava too),
// the temperature map, the cloud band inside the atmosphere, and whether it is habitable. Derived from the seed, cached per system; never stored or sent. Integers only.
//
// Caves: their cells are in `map` (hole, open, cave, caves); worldPlanet builds their heights (worldCave) under the ground.
import type { WorldBodyAir, WorldBodyCore, WorldBodyValues } from './worldBody';
import { worldBody_clouds, worldBody_values } from './worldBody';
import type { WorldBodyMap, WorldBodyMapHabitable } from './worldBodyMap';
import { worldBodyMap_SURFACE, worldBodyMap_build, worldBodyMap_habitable } from './worldBodyMap';
import type { WorldSystem } from './worldSystem';
import type { WorldTideLiquid } from './worldTide';

/** Air names the game uses (sky colors, jetpack refill, species): the generator's carbon is shown as co2. */
export type WorldBodyGameAir = 'none' | 'oxygen' | 'methane' | 'co2' | 'nitrogen' | 'helium';

/** The conditions in one place: a cave system's own (its air, temperature), as the suit and the HUD read them. */
export interface WorldBodyGameZone {
  air: WorldBodyGameAir;
  /** 0..3 like the body's: a cave's own oxygen air holds 2 (sealed, enough to breathe); flooded caves none. */
  oxygen: number;
  breathable: boolean;
  temperature: number;
}

export interface WorldBodyGame {
  values: WorldBodyValues;
  map: WorldBodyMap;
  air: WorldBodyGameAir;
  /** Oxygen in the environment 0..3 (a tank recharges from it): oxygen air only, more with more pressure. */
  oxygen: number;
  /** Air you can breathe without a helmet: oxygen air, dense enough, at a mean temperature that never hurts. */
  breathable: boolean;
  /** Subtract `gravity` z units from the vertical speed every `gravityEvery` ticks (from the gravity step). */
  gravity: number;
  gravityEvery: number;
  /** Mean surface temperature over the cells (the map has each cell's). */
  temperature: number;
  /** The outside liquid (sea cells, or a lava world's exposed core), null when none. */
  liquid: WorldTideLiquid | null;
  /** Its preset in renderLiquid.config.json (water, methane, ammonia, hydrogenLava, nickelLava, silicateLava). */
  liquidPreset: string;
  /** Percent of cells under liquid (frozen cells not counted) and frozen. */
  seaPercent: number;
  icePercent: number;
  /** The cloud band over the surface (r10, always inside the atmosphere), null without air. */
  clouds: { altitude: number; spread: number } | null;
  habitable: WorldBodyMapHabitable;
  /** Each cave system's conditions (map.caves order). */
  caves: WorldBodyGameZone[];
}

/** Gravity step 0 (very low) … 4 (high) → [z units, every n ticks] (the old table, kept so jumps feel the same). */
const GRAVITY: readonly [number, number][] = [[1, 3], [1, 2], [1, 1], [2, 2], [2, 1]];
const AIRS: Record<WorldBodyAir, WorldBodyGameAir> = { nitrogen: 'nitrogen', methane: 'methane', helium: 'helium', oxygen: 'oxygen', carbon: 'co2' };
const LAVA: Record<WorldBodyCore, string> = { hydrogen: 'hydrogenLava', nickel: 'nickelLava', silicate: 'silicateLava' };

/** A liquid's drawn preset (renderLiquid.config.json): lava is its core's lava; none = water. */
export function worldBodyGame_preset(core: WorldBodyCore, liquid: string | null | undefined): string {
  return liquid === 'lava' ? LAVA[core] : (liquid ?? 'water');
}
/** Oxygen pressure (density × height) for levels 2 and 3; below the first, thin air (level 1, not breathable). */
const OXYGEN_PRESSURE = [450, 900];
/** Mean temperatures breathable air needs (°C). */
const BREATHABLE_TEMPERATURE = [-20, 45];

/** A cave's own oxygen air: sealed in, enough to breathe (Claude's default). */
const CAVE_OXYGEN = 2;

function worldBodyGame_breathable(oxygen: number, temperature: number): boolean {
  return oxygen >= 2 && temperature > BREATHABLE_TEMPERATURE[0] && temperature < BREATHABLE_TEMPERATURE[1];
}

let cache: { system: WorldSystem | null; bodies: Map<number, WorldBodyGame | null> } = { system: null, bodies: new Map() };

/** The game's view of a planet or moon (null for a sun). Same seed: same result. */
export function worldBodyGame_of(system: WorldSystem, index: number): WorldBodyGame | null {
  if (cache.system !== system) cache = { system, bodies: new Map() };
  if (cache.bodies.has(index)) return cache.bodies.get(index) ?? null;
  const made = worldBodyGame_make(system, index);
  cache.bodies.set(index, made);
  return made;
}

function worldBodyGame_make(system: WorldSystem, index: number): WorldBodyGame | null {
  const values = worldBody_values(system, index);
  if (!values) return null;
  const map = worldBodyMap_build(system.seed, values, system.bodies[index].size);
  const n = map.grid.cellCount;
  const S = worldBodyMap_SURFACE;
  let sum = 0;
  let wet = 0;
  let ice = 0;
  for (let c = 0; c < n; c++) {
    sum += map.temperature[c];
    if (map.surface[c] === S.sea || map.surface[c] === S.lava) wet++;
    else if (map.surface[c] === S.ice) ice++;
  }
  const temperature = Math.trunc(sum / Math.max(1, n));
  const air = values.air ? AIRS[values.air] : 'none';
  const oxygen = air !== 'oxygen' ? 0 : 1 + OXYGEN_PRESSURE.filter((p) => values.pressure >= p).length;
  const [gravity, gravityEvery] = GRAVITY[Math.max(0, Math.min(GRAVITY.length - 1, values.gravityStep))];
  const liquid: WorldTideLiquid | null = values.lavaWorld ? 'lava' : wet > 0 ? values.ocean : null;
  return {
    values, map, air, oxygen, gravity, gravityEvery, temperature, liquid,
    breathable: worldBodyGame_breathable(oxygen, temperature),
    liquidPreset: worldBodyGame_preset(values.core, liquid),
    seaPercent: Math.floor((wet * 100) / Math.max(1, n)),
    icePercent: Math.floor((ice * 100) / Math.max(1, n)),
    clouds: worldBody_clouds(values),
    habitable: worldBodyMap_habitable(values, map),
    caves: map.caves.map((system) => {
      const caveAir = system.air ? AIRS[system.air] : 'none';
      const caveOxygen = caveAir === 'oxygen' ? CAVE_OXYGEN : 0;
      return { air: caveAir, oxygen: caveOxygen, temperature: system.temperature, breathable: worldBodyGame_breathable(caveOxygen, system.temperature) };
    }),
  };
}
