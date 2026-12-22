// @file Alien species' structures on the entered body (decision 0025): dwellings and robots on a species' home, its ship (and an off-planet dome, story `outpost`) where it visits.
//
// Placed once, when the body is first populated (with life and other humans: gameSetup, gameTravel), from the story's
// asset facts (lifeSpecies: `assets`, `visits`, `outposts`); thing.species = the models' group (gameCast_ALIEN + species
// index). The robots potter about (lifeRobots).
import type { GameState, GameStateThing } from './gameState';
import { gameState_blocked, gameState_spawn } from './gameState';
import { gameCast_ALIEN } from './gameCast';
import { gameCave_opening } from './gameCave';
import { gameColony_robot } from './gameColony';
import { gameColonySite_beside, gameColonySite_clearSite, gameColonySite_find } from './gameColonySite';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import { gameWorld_underSea } from './gameWorld';
import { hexGrid_ring } from './hexGrid';
import { lifeHabitat_allYear, lifeHabitat_range } from './lifeHabitat';
import type { LifeSpeciesDef } from './lifeSpecies';
import { thingTypes_id } from './thingTypes';

export const gameAliens_TUNING = {
  /** At most this many dwellings of one species on a body (the story's `dwellingCount` may say more). */
  maxDwellings: 12,
  /** Dwellings stand around the first one, within this many rings, at least `gap` rings apart. */
  villageRings: 9,
  gap: 2,
} as const;

/** Puts the alien structures that belong on the entered body. */
export function gameAliens_populate(state: GameState): void {
  const body = state.here - 1;
  for (const species of state.species) {
    const group = gameCast_ALIEN + species.index;
    const salt = 70000 + species.index * 100;
    if (species.home === body && species.assets.dwellingSeed) {
      const first = gameAliens_village(state, species, group, Math.min(gameAliens_TUNING.maxDwellings, species.assets.dwellingCount), salt);
      if (first && species.assets.robotSeed) gameColony_robot(state, first, group);
    }
    if (species.visits.includes(body) && species.assets.shipSeed) {
      const cell = gameColonySite_find(state, salt + 50);
      if (cell < 0) continue;
      gameColonySite_clearSite(state, cell);
      const ship = gameState_spawn(state, thingTypes_id('otherShip'), cell, { species: group });
      if (species.outposts.includes(body)) {
        const site = gameColonySite_beside(state, ship, salt + 51);
        if (site >= 0) {
          gameColonySite_clearSite(state, site);
          gameState_spawn(state, thingTypes_id('base'), site, { species: group });
        }
      }
    }
  }
}

/**
 * A species' dwellings, all on ground within its range all year, day and night (lifeHabitat): the first on a clear
 * site, the rest around it. Returns the first (null when no site).
 */
function gameAliens_village(state: GameState, species: LifeSpeciesDef, group: number, count: number, salt: number): GameStateThing | null {
  const T = gameAliens_TUNING;
  const range = lifeHabitat_range(state, species);
  const gameAliens_habitable = (cell: number) => lifeHabitat_allYear(state, range, cell);
  const center = gameColonySite_find(state, salt, gameAliens_habitable);
  if (center < 0 || count <= 0) return null;
  const type = thingTypes_id('dwelling');
  const first = gameState_spawn(state, type, center, { species: group, facing: gameRandom_below(24, state.header.seed, 0, salt, gameRandom_PURPOSE.colony) });
  const placed = [center];
  const around = hexGrid_ring(state.grid, center, T.villageRings);
  for (let attempt = 0; attempt < count * 20 && placed.length < count; attempt++) {
    const cell = around[gameRandom_below(around.length, state.header.seed, attempt, salt + 1, gameRandom_PURPOSE.colony)];
    if (!gameAliens_habitable(cell) || gameState_blocked(state, 1, cell, 0) || gameCave_opening(state, cell) || gameWorld_underSea(state, cell)) continue;
    if (placed.some((p) => hexGrid_ring(state.grid, p, T.gap).includes(cell))) continue;
    gameState_spawn(state, type, cell, { species: group, facing: gameRandom_below(24, state.header.seed, attempt, salt + 2, gameRandom_PURPOSE.colony) });
    placed.push(cell);
  }
  return first;
}
