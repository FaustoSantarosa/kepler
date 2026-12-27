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
import { worldIce_climate } from './worldIce';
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
  /** Before its air changed (worldBodyGame_setAirs); missing when it never did. */
  first?: WorldBodyGame;
  values: WorldBodyValues;
  /** The values with the seasons as strong as the ecology needs them (ecoRules climate, decision 0085): what the temperature right now is worked out from. */
  climate: WorldBodyValues;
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
  /** What rains and snows here (worldBodyGame_fall): the sea's liquid, else the caves', else carbon (CO₂). */
  fall: WorldBodyGameFall;
  /** Its preset in renderLiquid.config.json (seaWater, seaMethane, seaAmmonia, coreHydrogen, coreNickel, coreSilicate). */
  liquidPreset: string;
  /** Percent of cells under a liquid that is ever open (its moving ice too), and under ice that never melts. */
  seaPercent: number;
  icePercent: number;
  /** The cloud band over the surface (r10, always inside the atmosphere), null without air. */
  clouds: { altitude: number; spread: number } | null;
  habitable: WorldBodyMapHabitable;
  /** Each cave's (pocket's) conditions (map.pockets order). */
  caves: WorldBodyGameZone[];
}

/** What precipitation is made of: a sea liquid, or carbon (CO₂) where the body has none. */
export type WorldBodyGameFall = WorldBodyLiquid | 'carbon';

/**
 * A body's precipitation liquid (user 2026-12-23): its sea's liquid (liquid or frozen), else the liquid of its first
 * cave system that has one (underground seas, worldBodyMap), else carbon (CO₂). Lava is never rain.
 */
export function worldBodyGame_fall(values: { ocean: WorldBodyLiquid | null }, map: { caves: readonly { sea: WorldBodyLiquid | null }[] } | null): WorldBodyGameFall {
  if (values.ocean) return values.ocean;
  for (const cave of map?.caves ?? []) if (cave.sea) return cave.sea;
  return 'carbon';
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

/** Least height of an air that came later (r10). */
const LOW_AIR = 30;

/** Airs that life or the history changed since the beginning, by system and body (worldBodyGame_setAirs). */
const airs = new WeakMap<WorldSystem, ReadonlyMap<number, WorldBodyGameAir>>();

/** The game's view of a planet or moon (null for a sun). Same seed (and same airs set): same result. */
export function worldBodyGame_of(system: WorldSystem, index: number): WorldBodyGame | null {
  if (cache.system !== system) cache = { system, bodies: new Map() };
  if (cache.bodies.has(index)) return cache.bodies.get(index) ?? null;
  const made = worldBodyGame_make(system, index);
  const air = airs.get(system)?.get(index);
  const now = made && air && air !== made.air ? worldBodyGame_withAir(made, air) : made;
  cache.bodies.set(index, now);
  return now;
}

/** As the generator made it, before anything changed its air. */
export function worldBodyGame_first(system: WorldSystem, index: number): WorldBodyGame | null {
  const now = worldBodyGame_of(system, index);
  return now?.first ?? now;
}

/** The airs the bodies have now, by body index (those not listed: their first ones). Read by everything through worldBodyGame_of. */
export function worldBodyGame_setAirs(system: WorldSystem, next: ReadonlyMap<number, WorldBodyGameAir>): void {
  airs.set(system, next);
  if (cache.system !== system) return;
  for (const [index, made] of cache.bodies) {
    const first = made?.first ?? made;
    const air = next.get(index);
    cache.bodies.set(index, !first || !air || air === first.air ? first : made?.air === air ? made : worldBodyGame_withAir(first, air));
  }
}

function worldBodyGame_withAir(first: WorldBodyGame, air: WorldBodyGameAir): WorldBodyGame {
  const kind = (Object.keys(AIRS) as WorldBodyAir[]).find((k) => AIRS[k] === air) ?? null;
  // A body that never had an air gets a low one.
  const values = { ...first.values, air: kind, airHeight: kind ? Math.max(LOW_AIR, first.values.airHeight) : first.values.airHeight };
  return {
    ...first, first, values, climate: { ...first.climate, air: kind }, air, breathable: worldBodyGame_breathable(air, first.temperature),
    clouds: worldBody_clouds(values), habitable: worldBodyMap_habitable(values, first.map),
  };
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
    values, climate: worldIce_climate(values), map, air, gravity, gravityEvery, temperature, liquid, fall: worldBodyGame_fall(values, map),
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
