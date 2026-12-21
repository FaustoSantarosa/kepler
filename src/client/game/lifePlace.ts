// @file Puts the landing planet's life on it at flight start: home species where their habitat fits, plus visitors.
//
// Only the landing planet is simulated, so only its species (and high-intelligence visitors from other planets) get
// individuals. Visitors from a planet with different air wear suits (thing.species = 1).
// Each individual starts with its own relation to the crew: species default − difficulty, ± a small spread.
import { config_Z_UNITS_PER_LAYER } from '../../shared/config';
import type { GameState, GameStateThing } from './gameState';
import { gameState_blocked, gameState_remove, gameState_spawn } from './gameState';
import { gameRandom_PURPOSE, gameRandom_below, gameRandom_range } from './gameRandom';
import type { LifeSpeciesDef } from './lifeSpecies';
import { lifeSpecies_TUNING } from './lifeSpecies';
import { gameWorld_alwaysUnderSea } from './gameWorld';
import { worldTide_seaLevel } from './worldTide';
import { hexGrid_ring } from './hexGrid';
import { thingTypes_get, thingTypes_id } from './thingTypes';

/** Normal planet size the populations are given for (subdivision 20 = 4002 cells). */
const NORMAL_CELLS = 4002;
/** Height above the ground flyers keep (z units). */
export const lifePlace_FLY_HEIGHT = 120;

export function lifePlace_populate(state: GameState): void {
  const landing = state.planet.bodyIndex;
  const shipCell = [...state.things.values()].find((t) => thingTypes_get(t.type).key === 'ship' && t.body === state.here)?.cell ?? -1;
  const keepClear = new Set(shipCell >= 0 ? hexGrid_ring(state.grid, shipCell, 5) : []);
  let serial = 50000;
  for (const species of state.species) {
    const home = species.home === landing;
    const visiting = !home && species.visits.includes(landing);
    if (!home && !visiting) continue;
    const count = home ? Math.max(1, Math.floor((species.population * state.grid.cellCount) / NORMAL_CELLS)) : lifeSpecies_TUNING.visitorsPerPlanet;
    const homeAir = state.system.bodies[species.home]?.air;
    const suited = visiting && homeAir !== state.planet.air ? 1 : 0;
    let placed = 0;
    for (let attempt = 0; attempt < count * 6 && placed < count; attempt++) {
      serial++;
      const cell = gameRandom_below(state.grid.cellCount, state.header.seed, 0, serial, gameRandom_PURPOSE.spawn);
      if (keepClear.has(cell)) continue;
      if (!lifePlace_fits(state, species, cell)) continue;
      if (gameState_blocked(state, 1, cell, 0)) continue;
      const thing = lifePlace_spawn(state, species, cell, serial);
      if (!thing) continue;
      thing.species = suited;
      placed++;
    }
  }
}

/** Whether the species can live in that cell (sea life under water even at low tide, land life elsewhere). */
export function lifePlace_fits(state: GameState, species: LifeSpeciesDef, cell: number): boolean {
  const wet = gameWorld_alwaysUnderSea(state, cell);
  return species.habitat === 'sea' ? wet : !wet;
}

/** One new individual of a species in a cell (also used for births and spreading). */
export function lifePlace_spawn(state: GameState, species: LifeSpeciesDef, cell: number, salt: number): GameStateThing | null {
  const seed = state.header.seed;
  const tick = state.header.tick;
  const facing = gameRandom_below(12, seed, tick, salt, gameRandom_PURPOSE.worldKind) * 2;
  const thing = gameState_spawn(state, thingTypes_id(species.typeKey), cell, { facing });
  if (species.habitat === 'sea') thing.z = Math.max(thing.z, worldTide_seaLevel(state, cell) - 40);
  if (species.habitat === 'air') thing.z += lifePlace_FLY_HEIGHT;
  if (thing.z > config_Z_UNITS_PER_LAYER - 64) {
    gameState_remove(state, thing.id);
    return null;
  }
  if (species.intelligence >= 2) {
    const spread = gameRandom_range(-2, 2, seed, tick, thing.id, gameRandom_PURPOSE.species);
    const harder = Math.floor((state.header.difficulty - 1) / 2);
    thing.relation = Math.max(0, Math.min(14, species.crewRelation - harder + spread));
    thing.hunger = gameRandom_range(0, 40, seed, tick, thing.id, gameRandom_PURPOSE.behavior);
  }
  return thing;
}
