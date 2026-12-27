// @file The crew's ship always stands on an empty spot (user 2026-12-26, decision 0093): where it sets down, everything within its 2 cells is pushed out, to the nearest free cell.
//
// Whatever it is: rocks, trees, life, people, even another ship or a dome (with all it holds). Nothing is hurt or
// removed. Only the surface: a cave below is left alone. The ecosystem learns of the new cells before its next step
// (gameNatureThings_before).
import { gameCave_opening } from './gameCave';
import { gameShipDevices_isShip } from './gameShipDevices';
import { gameShipFront_inView } from './gameShipFront';
import type { GameState, GameStateThing } from './gameState';
import { gameState_at, gameState_groundAt, gameState_heldBy, gameState_moveTo } from './gameState';
import { gameWorld_underSea } from './gameWorld';
import { hexGrid_distance2, hexGrid_ring } from './hexGrid';
import { lifeRelations_species } from './lifeRelations';
import { lifeWalk_ground, lifeWalk_hop } from './lifeWalk';
import { thingTypes_get } from './thingTypes';

/** Rings from the ship that hold all of the strip in front of its door (gameShipFront_inView). */
const VIEW = 12;
/** How far out a free cell is looked for, nearer first. */
const REACH = [8, 16, 32];

/** Things lying within the ship's cells on the surface of the entered planet, if it stood on `cell`. */
function gameShipClear_under(state: GameState, ship: GameStateThing, cell: number): GameStateThing[] {
  const ids = new Set(hexGrid_ring(state.grid, cell, thingTypes_get(ship.type).footprint).flatMap((c) => gameState_at(state, 1, c)));
  ids.delete(ship.id);
  return [...ids].sort((a, b) => a - b).flatMap((id) => state.things.get(id) ?? []);
}

/** Whether a dome, a dwelling or another ship reaches into the spot. */
export function gameShipClear_built(state: GameState, ship: GameStateThing, cell: number): boolean {
  return gameShipClear_under(state, ship, cell).some((thing) => thingTypes_get(thing.type).footprint > 0);
}

/** Pushes everything out from under the ship, which already stands on its cell. The biggest first: they need the most room (where there is none, a pushed dome pushes the small things in turn). */
export function gameShipClear_push(state: GameState, ship: GameStateThing): void {
  const inside = new Set(hexGrid_ring(state.grid, ship.cell, thingTypes_get(ship.type).footprint));
  // Nor in front of its door: the way out, and what the first camera sees.
  if (gameShipDevices_isShip(ship)) for (const c of hexGrid_ring(state.grid, ship.cell, VIEW)) if (gameShipFront_inView(state, ship, c)) inside.add(c);
  const under = gameShipClear_under(state, ship, ship.cell).sort((a, b) => thingTypes_get(b.type).footprint - thingTypes_get(a.type).footprint || a.id - b.id);
  for (const thing of under) {
    const cell = gameShipClear_place(state, ship, thing, inside);
    if (cell < 0) continue;
    gameShipClear_move(state, thing, cell);
    if (thingTypes_get(thing.type).footprint > 0) gameShipClear_push(state, thing);
  }
}

/** The free cell nearest to the thing: on land for what was on land, with nothing at all on it if there is one. -1 = none. */
function gameShipClear_place(state: GameState, ship: GameStateThing, thing: GameStateThing, inside: ReadonlySet<number>): number {
  const { footprint } = thingTypes_get(thing.type);
  const wet = gameWorld_underSea(state, thing.cell);
  /** What may already lie on its cells: nothing; what it can stand on; anything small, which it then pushes. */
  const allowed: ((id: number) => boolean)[] = [() => false, (id) => thingTypes_get(state.things.get(id)?.type ?? 0).standable];
  if (footprint > 0) allowed.push((id) => thingTypes_get(state.things.get(id)?.type ?? 0).footprint === 0);
  for (const sameGround of [true, false]) for (const reach of REACH) {
    const cells = hexGrid_ring(state.grid, ship.cell, reach)
      .filter((c) => !inside.has(c) && (!sameGround || gameWorld_underSea(state, c) === wet))
      .map((c) => ({ c, far: hexGrid_distance2(state.grid, c, thing.cell) }))
      .sort((a, b) => a.far - b.far || a.c - b.c);
    for (const may of allowed) {
      const found = cells.find(({ c: middle }) => hexGrid_ring(state.grid, middle, footprint).every((c) => !inside.has(c) && !gameCave_opening(state, c)
        && gameState_at(state, 1, c).every((id) => id === thing.id || may(id))));
      if (found) return found.c;
    }
  }
  return -1;
}

function gameShipClear_move(state: GameState, thing: GameStateThing, cell: number): void {
  const species = lifeRelations_species(state, thing);
  if (species?.habitat === 'air' || species?.habitat === 'sea') lifeWalk_hop(state, thing, species, cell);
  else {
    gameState_moveTo(state, thing, cell);
    thing.z = species ? lifeWalk_ground(state, thing, species, cell) : gameState_groundAt(state, 1, cell, thing.id);
    thing.vz = 0;
  }
  thing.push = 0;
  gameShipClear_carry(state, thing);
}

/** What it holds goes with it, at any depth. */
function gameShipClear_carry(state: GameState, holder: GameStateThing): void {
  for (const held of gameState_heldBy(state, holder.id)) {
    held.cell = holder.cell;
    held.z = holder.z;
    gameShipClear_carry(state, held);
  }
}
