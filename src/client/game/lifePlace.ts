// @file Puts the landing planet's life on it at flight start: home species where their habitat fits, plus visitors.
//
// Only the landing planet is simulated, so only its species (and high-intelligence visitors from other planets) get
// individuals. Visitors from a planet with different air wear suits (thing.species = 1).
// Each individual starts with its own temperament toward the crew: species default − difficulty, ± a small spread.
// Gregarious free species start in packs.
import { config_Z_UNITS_PER_LAYER } from '../../shared/config';
import { gameWeapons_arm } from './gameWeapons';
import { gameBoss_crown } from './gameBoss';
import { gameDifficulty_dislike } from './gameDifficulty';
import type { GameState, GameStateThing } from './gameState';
import { gameState_blocked, gameState_remove, gameState_spawn } from './gameState';
import { gameRandom_PURPOSE, gameRandom_below, gameRandom_range } from './gameRandom';
import type { LifeSpeciesDef } from './lifeSpecies';
import { lifeSleep_TUNING } from './lifeSleep';
import { lifeSpecies_TUNING } from './lifeSpecies';
import { gameWorld_alwaysUnderSea, gameWorld_underSea } from './gameWorld';
import { gameCave_LAYER, gameCave_ceilingAt, gameCave_opening, gameCave_rock, gameCave_terrainAt } from './gameCave';
import { gameIce_roof, gameIce_floor } from './gameIce';
import { gameLiquid_at } from './gameLiquid';
import { gameNature_settled, gameNature_show } from './gameNature';
import { worldCave_KIND } from './worldCave';
import { hexGrid_ring } from './hexGrid';
import { worldBodyGame_of } from './worldBodyGame';
import { thingTypes_get, thingTypes_id } from './thingTypes';

/** Normal planet size the populations are given for (subdivision 20 = 4002 cells). */
const NORMAL_CELLS = 4002;
/** Height above the ground flyers keep (z units). */
const FLY_HEIGHT = 120;
/** Cave life: this many times the surface's density (caves are small), where the air and the climate suit. */
const CAVE_DENSITY = 3;
const CAVE_TEMPERATURE = [-20, 45];
/** Least liquid over a cave's floor for sea life (z units). */
const CAVE_SEA_DEPTH = 30;

export function lifePlace_populate(state: GameState): void {
  const landing = state.planet.bodyIndex;
  const shipCell = [...state.things.values()].find((t) => thingTypes_get(t.type).key === 'ship' && t.body === state.here)?.cell ?? -1;
  const keepClear = new Set(shipCell >= 0 ? hexGrid_ring(state.grid, shipCell, 5) : []);
  let serial = 50000;
  gameNature_show(state); // the ecosystem's own; peoples below
  for (const species of state.species) {
    if (gameNature_settled(state, species, landing) || (species.nature !== undefined && species.home === landing)) continue;
    const home = species.home === landing;
    const visiting = !home && species.visits.includes(landing);
    if (!home && !visiting) continue;
    const count = home ? Math.max(1, Math.floor((species.population * state.grid.cellCount) / NORMAL_CELLS)) : lifeSpecies_TUNING.visitorsPerPlanet;
    const homeAir = worldBodyGame_of(state.system, species.home)?.air;
    const suited = visiting && homeAir !== state.planet.air ? 1 : 0;
    let placed = 0;
    let pack: { cell: number; left: number } | null = null; // gregarious species start in groups, the tighter the more gregarious
    for (let attempt = 0; attempt < count * 6 && placed < count; attempt++) {
      serial++;
      const near: number[] | null = pack && pack.left > 0 ? hexGrid_ring(state.grid, pack.cell, 9 - species.gregarity) : null;
      const pick = gameRandom_below(near ? near.length : state.grid.cellCount, state.header.seed, 0, serial, gameRandom_PURPOSE.spawn);
      const cell: number = near ? near[pick] : pick;
      if (pack && near) pack.left--;
      if (keepClear.has(cell)) continue;
      if (!lifePlace_fits(state, species, cell)) continue;
      if (gameState_blocked(state, 1, cell, 0)) continue;
      const thing = lifePlace_spawn(state, species, cell, serial);
      if (!thing) continue;
      thing.species ||= suited; // its boss keeps its mark
      placed++;
      if (!species.tied && species.gregarity >= 2 && !(pack && pack.left > 0) && !near) pack = { cell, left: 1 + species.gregarity };
    }
  }
  lifePlace_caves(state, landing);
}

/** Home species in the caves that hold the planet's own air (what they breathe outside) at a mild temperature. */
function lifePlace_caves(state: GameState, landing: number): void {
  const cave = state.cave;
  if (!cave || state.planet.air === 'none') return;
  let serial = 90000;
  state.planet.caveZones.forEach((zone, id) => {
    if (zone.ambient !== state.planet.air || zone.temperature < CAVE_TEMPERATURE[0] || zone.temperature > CAVE_TEMPERATURE[1]) return;
    const cells: number[] = [];
    for (let c = 0; c < state.grid.cellCount; c++) if (cave.pocket[c] === id && cave.kind[c] === worldCave_KIND.open) cells.push(c);
    for (const species of state.species) {
      if (species.home !== landing || species.nature !== undefined) continue;
      const fits = cells.filter((c) => lifePlace_fits(state, species, c, gameCave_LAYER));
      const count = Math.floor((species.population * CAVE_DENSITY * fits.length) / NORMAL_CELLS);
      for (let i = 0; i < count; i++) {
        serial++;
        const cell = fits[gameRandom_below(fits.length, state.header.seed, 0, serial, gameRandom_PURPOSE.spawn)];
        if (!gameState_blocked(state, gameCave_LAYER, cell, 0)) lifePlace_spawn(state, species, cell, serial, gameCave_LAYER);
      }
    }
  });
}

/** Whether the species can live in that cell (sea life under water even at low tide, land life elsewhere; never over a cave's hole;
 * in a cave by its own liquid, under a high enough roof). */
export function lifePlace_fits(state: GameState, species: LifeSpeciesDef, cell: number, layer = 1): boolean {
  if (layer === gameCave_LAYER) {
    if (gameCave_rock(state, layer, cell)) return false;
    const floor = gameCave_terrainAt(state, layer, cell);
    if (gameCave_ceilingAt(state, layer, cell) - floor < thingTypes_get(thingTypes_id(species.typeKey)).height) return false;
    const liquid = gameLiquid_at(state, layer, cell);
    return species.habitat === 'sea' ? !!liquid && liquid.kind === state.planet.liquid && liquid.level - floor >= CAVE_SEA_DEPTH : !liquid;
  }
  if (gameCave_opening(state, cell)) return false;
  if (state.planet.liquid === 'lava' && gameWorld_underSea(state, cell)) return false; // where lava comes at high tide
  const wet = gameWorld_alwaysUnderSea(state, cell);
  return species.habitat === 'sea' ? wet : !wet;
}

/** How high a flyer hovers over a cell's ground there: its usual height, or just under a cave's roof. */
export function lifePlace_hoverZ(state: GameState, thing: GameStateThing, ground: number): number {
  return Math.max(ground, Math.min(ground + FLY_HEIGHT, gameCave_ceilingAt(state, thing.layer, thing.cell) - thingTypes_get(thing.type).height));
}

/** How high a swimmer swims where it is: near height `z`, `under` the surface and any ice, over the floor. */
export function lifePlace_swimZ(state: GameState, thing: GameStateThing, z: number, under = 20): number {
  const floor = gameCave_terrainAt(state, thing.layer, thing.cell);
  const level = gameLiquid_at(state, thing.layer, thing.cell)?.level ?? floor;
  return Math.max(floor, Math.min(z, level - under, gameIce_roof(state, thing.layer, thing.cell) - thingTypes_get(thing.type).height));
}

/** One new individual of a species in a cell (also used for births and spreading). */
export function lifePlace_spawn(state: GameState, species: LifeSpeciesDef, cell: number, salt: number, layer = 1): GameStateThing | null {
  const seed = state.header.seed;
  const tick = state.header.tick;
  const facing = gameRandom_below(12, seed, tick, salt, gameRandom_PURPOSE.worldKind) * 2;
  const thing = gameState_spawn(state, thingTypes_id(species.typeKey), cell, { facing, layer });
  if (species.tied) thing.z = gameIce_floor(state, layer, cell, 0); // rooted in the ground, not on top of what lies there
  if (species.habitat === 'sea') thing.z = lifePlace_swimZ(state, thing, Infinity, 40);
  const highest = config_Z_UNITS_PER_LAYER - 64;
  if (species.habitat === 'air') thing.z = Math.min(lifePlace_hoverZ(state, thing, thing.z), Math.max(thing.z, highest)); // over high ground it starts out lower
  if (thing.z > highest) {
    gameState_remove(state, thing.id);
    return null;
  }
  if (species.intelligence >= 1) {
    const spread = gameRandom_range(-2, 2, seed, tick, thing.id, gameRandom_PURPOSE.species);
    thing.relation = Math.max(0, Math.min(14, species.crewRelation - gameDifficulty_dislike(state) + spread));
    if (species.diet !== 'sun') thing.hunger = gameRandom_range(0, 40, seed, tick, thing.id, gameRandom_PURPOSE.behavior);
    if (species.intelligence >= 2 && !species.tied) thing.tired = gameRandom_below(lifeSleep_TUNING.slow, seed, tick, thing.id, gameRandom_PURPOSE.opinion); // they do not all sleep at once
    if (species.intelligence === 3) gameBoss_crown(state, species, thing);
  gameWeapons_arm(state, species, thing);
  }
  return thing;
}
