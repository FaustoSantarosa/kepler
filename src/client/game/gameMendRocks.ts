// @file Makes sure the crew can repair their ship where they arrive (user 2026-12-27): loose rocks of iron and copper on ground they can walk to from it, enough for all four systems.
//
// The landing CB always has both materials (gameMaterialsCb); here, what already lies near counts, and only what is missing is
// added. A repair takes one of each (gameRobot_mendCost).
import { gameCave_opening } from './gameCave';
import { gameMaterialsCb_MEND } from './gameMaterialsCb';
import { gameMaterials_id } from './gameMaterials';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import { gameShip_find } from './gameShip';
import { gameShipDevices_KEYS } from './gameShipDevices';
import type { GameState } from './gameState';
import { gameState_blocked, gameState_spawn } from './gameState';
import { gameWorld_underSea } from './gameWorld';
import { hexGrid_ring } from './hexGrid';
import { thingTypes_get, thingTypes_id } from './thingTypes';

/** How far from the ship they may lie, and how near they are not put (cells). */
export const gameMendRocks_REACH = 16;
const CLEAR = 5;

/** A new flight's start, once everything else is in its place. */
export function gameMendRocks_place(state: GameState): void {
  const ship = gameShip_find(state);
  if (!ship || ship.body !== state.system.landing + 1 || ship.body !== state.here) return;
  const reached = gameMendRocks_walk(state, ship.cell);
  const near = new Set(hexGrid_ring(state.grid, ship.cell, CLEAR));
  const all = [...reached];
  const apart = all.filter((cell) => !near.has(cell));
  const cells = apart.length >= 20 ? apart : all;
  if (cells.length === 0) return;
  const type = thingTypes_id('rock');
  for (const key of gameMaterialsCb_MEND) {
    const material = gameMaterials_id(key);
    let count = 0;
    for (const t of state.things.values()) if (t.type === type && t.material === material && t.holder === 0 && t.body === state.here && t.layer === ship.layer && reached.has(t.cell)) count++;
    for (let i = 0; count < gameShipDevices_KEYS.length; i++) {
      const serial = 90000 + material * 1000 + i;
      const cell = cells[gameRandom_below(cells.length, state.header.seed, 0, serial, gameRandom_PURPOSE.materials)];
      if (i < 200 && gameState_blocked(state, ship.layer, cell, 0)) continue; // crowded: on top of what is there
      gameState_spawn(state, type, cell, { layer: ship.layer, material, facing: gameRandom_below(12, state.header.seed, 1, serial, gameRandom_PURPOSE.materials) * 2 });
      count++;
    }
  }
}

/** The cells one can walk to from the ship: terrain never stops a walker, but no caves to fall into, nothing big in the way; no sea, unless the ship itself stands in it. */
export function gameMendRocks_walk(state: GameState, from: number): Set<number> {
  const { grid } = state;
  const within = new Set(hexGrid_ring(grid, from, gameMendRocks_REACH));
  const body = new Set(hexGrid_ring(grid, from, thingTypes_get(thingTypes_id('ship')).footprint));
  const wet = gameWorld_underSea(state, from);
  const seen = new Set<number>(body);
  const list = [...body];
  for (let i = 0; i < list.length; i++) {
    for (let k = 0; k < grid.neighborCount[list[i]]; k++) {
      const cell = grid.neighbors[list[i] * 6 + k];
      if (seen.has(cell) || !within.has(cell)) continue;
      if (gameCave_opening(state, cell) || (!wet && gameWorld_underSea(state, cell)) || gameState_blocked(state, 1, cell, 0)) continue;
      seen.add(cell);
      list.push(cell);
    }
  }
  return new Set(list.filter((cell) => !body.has(cell)));
}
