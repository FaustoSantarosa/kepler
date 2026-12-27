// @file The ground in front of a ship's door: cells straight out of it, and the strip the flight's first camera looks along (renderCameraStart), which the crew's robot keeps out of until the players move.
import type { GameState, GameStateThing } from './gameState';
import { gameState_blocked } from './gameState';
import { gameCave_opening } from './gameCave';
import { gameLiquid_lavaAt } from './gameLiquid';
import { hexGrid_carryFacing, hexGrid_closestSlot, hexGrid_distance2, hexGrid_wrap } from './hexGrid';
import { thingTypes_get, thingTypes_id } from './thingTypes';

/** hexGrid_distance2 of one cell. */
const CELL2 = 256;
/** The strip: cells out from the ship's middle (the camera stands 9 away), and how near its middle line (in half cells) is in it. */
const VIEW_CELLS = 10;
const VIEW_HALF_CELLS = 6;
/** Where the robot waits: cells from the ship's middle, and the 15° steps from the door to try, straight to a side first. */
const SIDE_CELLS = 4;
const SIDE_TURNS = [6, -6, 7, -7, 5, -5, 8, -8, 9, -9];

/** Straight out of the ship, `turn` 15° steps from its door: the cell `cells` away and the direction there (24 steps). */
export function gameShipFront_out(state: GameState, ship: GameStateThing, turn: number, cells: number): { cell: number; facing: number } {
  let { cell } = ship;
  let facing = hexGrid_wrap(ship.facing + turn);
  for (let i = 0; i < cells; i++) {
    const slot = hexGrid_closestSlot(state.grid, cell, facing, i & 1);
    facing = hexGrid_carryFacing(state.grid, cell, slot, facing);
    cell = state.grid.neighbors[cell * 6 + slot];
  }
  return { cell, facing };
}

/** Whether something large on the cell would stand between the first camera and the door. */
export function gameShipFront_inView(state: GameState, ship: GameStateThing, cell: number): boolean {
  for (let i = 1; i <= VIEW_CELLS; i++) {
    if (4 * hexGrid_distance2(state.grid, gameShipFront_out(state, ship, 0, i).cell, cell) < VIEW_HALF_CELLS ** 2 * CELL2) return true;
  }
  return false;
}

/** The free cell at a side of the door where the robot waits, and the facing that looks the way the door does. */
export function gameShipFront_side(state: GameState, ship: GameStateThing): { cell: number; facing: number } {
  const places = SIDE_TURNS.map((turn) => {
    const { cell, facing } = gameShipFront_out(state, ship, turn, SIDE_CELLS);
    return { cell, facing: hexGrid_wrap(facing - turn) & ~1 };
  }).filter(({ cell }) => !gameShipFront_inView(state, ship, cell));
  return places.find(({ cell }) => !gameState_blocked(state, 1, cell, 0) && !gameCave_opening(state, cell) && !gameLiquid_lavaAt(state, 1, cell)) ?? places[0] ?? gameShipFront_out(state, ship, SIDE_TURNS[0], SIDE_CELLS);
}

/** Whether this is the crew's robot while someone is still coming out of the ship at the start. */
export function gameShipFront_waits(state: GameState, thing: GameStateThing): boolean {
  return thingTypes_get(thing.type).key === 'robot' && [...state.suits.values()].some((suit) => suit.start === 1);
}

/** Whether the crew's robot must not step there now: into the first camera's view, while a player has not moved yet. */
export function gameShipFront_keepsOut(state: GameState, thing: GameStateThing, next: number): boolean {
  if (thing.layer !== 1 || !gameShipFront_waits(state, thing)) return false;
  const type = thingTypes_id('ship');
  const ship = [...state.things.values()].find((t) => t.type === type && t.body === thing.body);
  return !!ship && gameShipFront_inView(state, ship, next) && !gameShipFront_inView(state, ship, thing.cell);
}
