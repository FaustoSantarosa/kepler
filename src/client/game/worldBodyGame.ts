// @file What the game reads from the body generator (worldBody + worldBodyMap, notes WORLD.md §7, §11): a planet's or
// moon's air as the suit, HUD and sky know it, the ambient of a place (an element: an air, none, or a liquid) and
// whether it is breathable (oxygen at a habitable temperature), gravity per tick, the sea's liquid (ice and lava too),
// the temperature map, the cloud band inside the atmosphere, and whether it is habitable. Derived from the seed,
// cached per system; never stored or sent. Integers only.
//
// Caves: their cells are in `map` (hole, open, cave, pocket, caves, pockets); worldPlanet builds their heights (worldCave).
import type { WorldBodyAir, WorldBodyCore, WorldBodyLiquid, WorldBodyValues } from './worldBody';
import { worldBody_CONFIG, worldBody_clouds, worldBody_values } from './worldBody';
import { worldBodyFit_mild } from './worldBodyFit';
import type { WorldBodyMap, WorldBodyMapHabitable } from './worldBodyMap';
import { worldBodyMap_SURFACE, worldBodyMap_build, worldBodyMap_habitable } from './worldBodyMap';
import type { WorldSystem } from './worldSystem';
import type { WorldTideLiquid } from './worldTide';

/** Air names the game uses (sky colors, jetpack refill, species): the generator's carbon is shown as co2. */
export type WorldBodyGameAir = 'none' | 'oxygen' | 'methane' | 'co2' | 'nitrogen' | 'helium';

/** What surrounds a place: an air (or none), or a liquid it is under (a flooded cave, a sea, lava). No levels. */
export type WorldBodyGameAmbient = WorldBodyGameAir | 'seaWater' | 'seaMethane' | 'seaAmmonia' | 'lava';

/** The conditions in one place (a cave's own, or a surface cell's), as the suit and the HUD read them. */
export interface WorldBodyGameZone {
  ambient: WorldBodyGameAmbient;
  /** Oxygen ambient at a habitable temperature: no helmet needed. */
  breathable: boolean;
  /** Its middle temperature (°C); gameCave_zone gives it right now. */
  temperature: number;
  /** A cave's surface cell over its center, whose day and season it follows (-1: none, as in lava). */
  center?: number;
}

export interface WorldBodyGame {
  values: WorldBodyValues;
  map: WorldBodyMap;
  air: WorldBodyGameAir;
  /** The outside can be breathed without a helmet on the whole: oxygen air at a habitable mean temperature. */
  breathable: boolean;
  /** Subtract `gravity` z units from the vertical speed every `gravityEvery` ticks (from the gravity step). */
  gravity: number;
  gravityEvery: number;
  /** Mean surface temperature over the cells (the map has each cell's). */
  temperature: number;
  /** The outside liquid (sea cells, or a lava world's exposed core), null when none. */
  liquid: WorldTideLiquid | null;
  /** Its preset in renderLiquid.config.json (seaWater, seaMethane, seaAmmonia, coreHydrogen, coreNickel, coreSilicate). */
  liquidPreset: string;
  /** Percent of cells under liquid (frozen cells not counted) and frozen. */
  seaPercent: number;
  icePercent: number;
  /** The cloud band over the surface (r10, always inside the atmosphere), null without air. */
  clouds: { altitude: number; spread: number } | null;
  habitable: WorldBodyMapHabitable;
  /** Each cave's (pocket's) conditions (map.pockets order). */
  caves: WorldBodyGameZone[];
}

/** Gravity step 0 (very low) … 4 (high) → [z units, every n ticks] (the old table, kept so jumps feel the same). */
const GRAVITY: readonly [number, number][] = [[1, 3], [1, 2], [1, 1], [2, 2], [2, 1]];
const AIRS: Record<WorldBodyAir, WorldBodyGameAir> = { nitrogen: 'nitrogen', methane: 'methane', helium: 'helium', oxygen: 'oxygen', carbon: 'co2' };
/** Drawn presets (renderLiquid.config.json): sea<Liquid> for a liquid pooled on the surface or in caves, core<Core> for an exposed molten core (lava). */
const SEA: Record<WorldBodyLiquid, string> = { water: 'seaWater', methane: 'seaMethane', ammonia: 'seaAmmonia' };
const CORE: Record<WorldBodyCore, string> = { hydrogen: 'coreHydrogen', nickel: 'coreNickel', silicate: 'coreSilicate' };

/** A liquid's drawn preset (renderLiquid.config.json): lava is its core's (core<Core>), a sea liquid sea<Liquid>; none = seaWater. */
export function worldBodyGame_preset(core: WorldBodyCore, liquid: string | null | undefined): string {
  return liquid === 'lava' ? CORE[core] : (SEA[liquid as WorldBodyLiquid] ?? SEA.water);
}
/** A liquid as an ambient (what surrounds a thing under it). */
export function worldBodyGame_liquidAmbient(liquid: WorldBodyLiquid | 'lava'): WorldBodyGameAmbient {
  return liquid === 'lava' ? 'lava' : (SEA[liquid] as WorldBodyGameAmbient);
}

/** Breathable without a helmet: oxygen ambient at a habitable temperature (worldBody.config.json `habitable`). */
export function worldBodyGame_breathable(ambient: WorldBodyGameAmbient, temperature: number): boolean {
  return ambient === 'oxygen' && worldBodyFit_mild(temperature, worldBody_CONFIG);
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
  const [gravity, gravityEvery] = GRAVITY[Math.max(0, Math.min(GRAVITY.length - 1, values.gravityStep))];
  const liquid: WorldTideLiquid | null = values.lavaWorld ? 'lava' : wet > 0 ? values.ocean : null;
  return {
    values, map, air, gravity, gravityEvery, temperature, liquid,
    breathable: worldBodyGame_breathable(air, temperature),
    liquidPreset: worldBodyGame_preset(values.core, liquid),
    seaPercent: Math.floor((wet * 100) / Math.max(1, n)),
    icePercent: Math.floor((ice * 100) / Math.max(1, n)),
    clouds: worldBody_clouds(values),
    habitable: worldBodyMap_habitable(values, map),
    caves: map.pockets.map((pocket) => {
      const system = map.caves[pocket.system];
      const ambient: WorldBodyGameAmbient = system.underwater && system.sea ? worldBodyGame_liquidAmbient(system.sea) : system.air ? AIRS[system.air] : 'none';
      return { ambient, temperature: pocket.temperature, center: pocket.hot ? -1 : pocket.center, breathable: worldBodyGame_breathable(ambient, pocket.temperature) };
    }),
  };
}
