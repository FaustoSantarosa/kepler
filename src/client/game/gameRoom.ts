// @file The room trees, menhirs and boulders keep: a free cell between any two of them, and between them and an ecosystem's plants, so there is always a way between.
//
// Both ways: when they are scattered they look at each other and at the plants already there (gameRoom_free); from then
// on nothing takes root beside them (gameRoom_mark, asked by ecoState_crowded).
import { ecoState_rootedAt } from './ecoState';
import type { EcoState } from './ecoState';
import { gameCave_LAYER } from './gameCave';
import type { GameState, GameStateThing } from './gameState';
import { gameState_at } from './gameState';
import { hexGrid_ring } from './hexGrid';
import { thingTypes_get } from './thingTypes';

const KEEPS = new Set(['tree', 'menhir', 'boulder']);
/** Free cells around each. */
const RINGS = 1;
/** Other cells tried for one that has no room where the seed put it. */
const TRIES = 30;

export function gameRoom_keeps(key: string): boolean {
  return KEEPS.has(key);
}

/** Whether nothing that keeps room, nor a grown plant, stands on the cell or beside it. The ecosystem must be awake (gameNature_wake). */
export function gameRoom_free(state: GameState, layer: number, cell: number): boolean {
  const eco = state.nature?.live.get(state.planet.bodyIndex)?.eco;
  const under = eco && layer === gameCave_LAYER ? eco.place.cells : 0;
  return hexGrid_ring(state.grid, cell, RINGS).every((c) => !(eco && ecoState_rootedAt(eco, c + under)) && !gameState_at(state, layer, c).some((id) => KEEPS.has(thingTypes_get(state.things.get(id)!.type).key)));
}

/** `cell` if there is room, else the first with room (and `open`) of those `pick` gives; -1 = none found. */
export function gameRoom_find(state: GameState, layer: number, cell: number, pick: (attempt: number) => number, open: (cell: number) => boolean): number {
  if (gameRoom_free(state, layer, cell)) return cell;
  for (let attempt = 1; attempt <= TRIES; attempt++) {
    const other = pick(attempt);
    if (open(other) && gameRoom_free(state, layer, other)) return other;
  }
  return -1;
}

/** Tells an ecosystem where they stand now: felled and pushed ones leave their room to the plants. */
export function gameRoom_mark(state: GameState, eco: EcoState, body: number): void {
  const { taken, cells, grid } = eco.place;
  taken.fill(0);
  const gameRoom_around = (thing: GameStateThing): void => {
    const under = thing.layer === gameCave_LAYER ? cells : 0;
    for (const c of hexGrid_ring(grid, thing.cell, RINGS)) taken[c + under] = 1;
  };
  for (const thing of state.things.values()) if (thing.body === body + 1 && thing.holder === 0 && KEEPS.has(thingTypes_get(thing.type).key)) gameRoom_around(thing);
}
