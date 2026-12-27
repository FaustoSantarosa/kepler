// @file Changing planet: the ship and everything aboard move to the new planet's world, filled the first time.
//
// Split crew: whoever stayed behind keeps playing on the old planet (gamePlanets simulates both). A planet nobody is on
// waits unchanged until someone lands there again.
import type { GameState, GameStateThing } from './gameState';
import { gameState_groundAt, gameState_moveTo, gameState_reindex, gameState_skyTick } from './gameState';
import { gameNature_wake } from './gameNature';
import { gamePlanets_enter } from './gamePlanets';
import { gameCrash_scarcity } from './gameCrash';
import { gameShipClear_built, gameShipClear_push } from './gameShipClear';
import { gameWorld_populate, gameWorld_underSea } from './gameWorld';
import { gameCave_opening } from './gameCave';
import { hexGrid_nearestCell, hexGrid_ring } from './hexGrid';
import { lifePlace_populate } from './lifePlace';
import { gameColony_populate } from './gameColony';
import { gameAliens_populate } from './gameAliens';
import { gameTales_populate } from './gameTales';
import { worldSystem_spin } from './worldSystem';
import { worldSystemFrame_toBody, worldSystemFrame_toSystem } from './worldSystemFrame';

/** How far from where it touched the ship looks for a good cell to stand on. */
const LAND_RINGS = 8;

/** Unit direction × ONE of a cell of the current planet, in the system frame at a tick (spin and axial tilt applied). */
export function gameTravel_bodyPoint(state: GameState, body: number, cell: number, tick: number): [number, number, number] {
  const p = state.grid.positions;
  const lx = Math.trunc(p[cell * 3] / 4);
  const ly = Math.trunc(p[cell * 3 + 1] / 4);
  const lz = Math.trunc(p[cell * 3 + 2] / 4);
  return worldSystemFrame_toSystem(state.system.bodies[body], worldSystem_spin(state.system, body, tick), [lx, ly, lz]);
}

/** The ship touches a body at `rel` (z units from its center, system frame): switch planet if needed, then set it down. */
export function gameTravel_land(state: GameState, ship: GameStateThing, body: number, rel: [number, number, number]): void {
  if (ship.body !== body + 1) gameTravel_switch(state, ship, body);
  else gamePlanets_enter(state, body + 1);
  const [lx, ly, lz] = worldSystemFrame_toBody(state.system.bodies[body], worldSystem_spin(state.system, body, gameState_skyTick(state)), rel);
  let cell = hexGrid_nearestCell(state.grid, lx, ly, lz);
  const near = hexGrid_ring(state.grid, cell, LAND_RINGS).filter((c) => !gameWorld_underSea(state, c) && !gameCave_opening(state, c));
  // Clear of cave holes and of what others built when it can; the rest is pushed away.
  const solid = near.filter((c) => !hexGrid_ring(state.grid, c, 2).some((r) => gameCave_opening(state, r)));
  const dry = solid.find((c) => !gameShipClear_built(state, ship, c)) ?? solid[0] ?? near[0];
  if (dry !== undefined) cell = dry; // ships float badly: prefer the nearest dry cell
  gameState_moveTo(state, ship, cell);
  gameShipClear_push(state, ship);
  ship.z = gameState_groundAt(state, 1, cell, ship.id);
  for (const thing of gameTravel_aboard(state, ship)) {
    thing.cell = cell;
    thing.z = ship.z;
  }
}

/** Everything held by the ship, at any depth (astronauts aboard and what they carry). */
function gameTravel_aboard(state: GameState, ship: GameStateThing): GameStateThing[] {
  const ids = new Set<number>([ship.id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const thing of state.things.values()) {
      if (thing.holder !== 0 && ids.has(thing.holder) && !ids.has(thing.id)) {
        ids.add(thing.id);
        grew = true;
      }
    }
  }
  ids.delete(ship.id);
  return [...ids].map((id) => state.things.get(id)).filter((t): t is GameStateThing => !!t);
}

function gameTravel_switch(state: GameState, ship: GameStateThing, body: number): void {
  for (const thing of [ship, ...gameTravel_aboard(state, ship)]) thing.body = body + 1;
  ship.cell = 0; // placed by gameTravel_land right after
  state.header.planetBody = body + 1;
  gamePlanets_enter(state, body + 1);
  gameState_reindex(state); // the ship left the old world's index and joins the new one
  const bit = 1 << body;
  if ((state.header.visited & bit) === 0 && body !== state.system.landing) {
    state.header.visited |= bit;
    gameTravel_populate(state);
  }
}

/** Fills the entered world the first time anyone lands on it (also a throwaway state, to know what will be drawn there). */
export function gameTravel_populate(state: GameState): void {
  gameNature_wake(state);
  gameWorld_populate(state, gameCrash_scarcity(state.header.difficulty), false);
  lifePlace_populate(state);
  gameColony_populate(state);
  gameAliens_populate(state);
  gameTales_populate(state);
}
