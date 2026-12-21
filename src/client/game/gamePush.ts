// @file Pushing: a mover that walks (or is thrown, or is pushed) into something no heavier than itself pushes it one cell.
//
// Rules (2026-12-20, WORLD.md §4 "Pushing"):
// - Every type has a weight 0..7 (thingTypes); holding something in a hand adds 1. Moving wins a tie.
// - Weight 7 never moves; a 7 hit by a moving 7 breaks (turns into its death result). Big things (footprint) never move.
// - A push is not immediate: the pushed thing is marked (`push`) and moves next tick, in the mover's direction. If it
//   hits something there, that is a new collision between those two only (its own weight), resolved the tick after.
// - The pusher stays where it is (it does not follow into the freed cell). Being pushed is like a bump: no walking for a while.
// - The pushed thing keeps its height and vertical speed; it only changes cell (it falls off a ledge, never rises more
//   than a step: a pusher cannot lift). Things standing on it stay behind and fall.
// Only the host runs this: the network carries nothing new (the pushed thing's cell goes out with the usual motion).
import { config_BUMP_TICKS, config_STEP_UP } from '../../shared/config';
import type { GameState, GameStateThing } from './gameState';
import { gameState_SLOT, gameState_at, gameState_blocked, gameState_event, gameState_groundAt, gameState_inSlot, gameState_moveTo } from './gameState';
import { gameCave_terrainAt } from './gameCave';
import { gameEvents_KIND } from './gameEvents';
import { gameRules_kill } from './gameRules';
import { hexGrid_carryFacing, hexGrid_closestSlot, hexGrid_wrap } from './hexGrid';
import { thingTypes_WEIGHT_FIXED, thingTypes_get } from './thingTypes';

/** Weight for pushing: the type's weight, +1 when holding something in a hand; at most thingTypes_WEIGHT_FIXED. */
export function gamePush_weight(state: GameState, thing: GameStateThing): number {
  const base = thingTypes_get(thing.type).weight;
  const load = gameState_inSlot(state, thing.id, gameState_SLOT.left) || gameState_inSlot(state, thing.id, gameState_SLOT.right) ? 1 : 0;
  return Math.min(thingTypes_WEIGHT_FIXED, base + load);
}

/**
 * `mover` tried to go from its cell through neighbor `slot` (direction `dir`, 24 steps, its cell's frame) and was stopped.
 * Pushes (marks for next tick) or breaks what stopped it when the mover is at least as heavy. Returns true when it did.
 */
export function gamePush_collide(state: GameState, mover: GameStateThing, slot: number, dir: number): boolean {
  const next = state.grid.neighbors[mover.cell * 6 + slot];
  if (next < 0) return false;
  const target = gamePush_obstacle(state, mover, next);
  if (!target) return false;
  const type = thingTypes_get(target.type);
  if (type.footprint > 0) return false; // the ship, the base: never pushed (for now)
  if (gamePush_weight(state, mover) < gamePush_weight(state, target)) return false;
  if (type.weight >= thingTypes_WEIGHT_FIXED) {
    gameRules_kill(state, target);
    return true;
  }
  target.push = 1 + hexGrid_carryFacing(state.grid, mover.cell, slot, hexGrid_wrap(dir));
  return true;
}

/**
 * What stops a mover entering `next`: a thing that blocks the cell (lowest id), else a standable thing lying there
 * too high to step onto (the lowest such: the one it walks into; what lies on top of it stays and falls).
 */
function gamePush_obstacle(state: GameState, mover: GameStateThing, next: number): GameStateThing | undefined {
  const base = Math.max(mover.z, gameCave_terrainAt(state, mover.layer, next)) + config_STEP_UP;
  let high: GameStateThing | undefined;
  for (const id of gameState_at(state, mover.layer, next)) {
    if (id === mover.id) continue;
    const other = state.things.get(id);
    if (!other) continue;
    const type = thingTypes_get(other.type);
    if (!type.standable) return other;
    if (other.vz === 0 && other.z + type.height > base && (!high || other.z < high.z)) high = other;
  }
  return high;
}

/** Moves every thing marked last tick one cell (entered world, id order). Call once a tick, before anyone walks. */
export function gamePush_tick(state: GameState): void {
  // Only those marked before this tick: a collision found now is marked for the next one (one collision per tick).
  const marked = [...state.things.values()].filter((t) => t.push !== 0 && t.body === state.here).map((t) => ({ thing: t, dir: t.push - 1 }));
  for (const { thing } of marked) thing.push = 0;
  for (const { thing, dir } of marked) {
    if (thing.holder !== 0 || !state.things.has(thing.id)) continue; // picked up or gone meanwhile
    gamePush_move(state, thing, dir);
  }
}

/** One pushed thing goes one cell toward `dir`, or collides with what is there (resolved next tick). */
function gamePush_move(state: GameState, thing: GameStateThing, dir: number): void {
  const grid = state.grid;
  thing.cooldown = Math.max(thing.cooldown, config_BUMP_TICKS); // like a bump: no walking for a while
  const slot = hexGrid_closestSlot(grid, thing.cell, dir, thing.parity);
  const next = grid.neighbors[thing.cell * 6 + slot];
  if (next < 0) return;
  if (gamePush_obstacle(state, thing, next)) {
    gamePush_collide(state, thing, slot, dir);
    return;
  }
  if (gameState_blocked(state, thing.layer, next, thing.id)) return; // cave rock
  const terrain = gameCave_terrainAt(state, thing.layer, next);
  if (terrain - thing.z > config_STEP_UP) return; // a cliff up: pushing never lifts
  thing.facing = hexGrid_carryFacing(grid, thing.cell, slot, thing.facing);
  if (thingTypes_get(thing.type).turnSteps !== 24) thing.facing &= ~1;
  gameState_moveTo(state, thing, next);
  thing.parity ^= 1;
  const ground = gameState_groundAt(state, thing.layer, next, thing.id, thing.z + config_STEP_UP + 1);
  if (thing.z < ground) thing.z = ground; // up a small step; lower ground: it falls (gameMove_fall)
  gameState_event(state, gameEvents_KIND.pushed, thing.id);
}
