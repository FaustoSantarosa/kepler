// @file Movement rules on the grid: turning in steps, hopping cell to cell, jumping and falling. Integers only.
//
// W hops to the neighbor closest to the facing direction; when it lies exactly between two, `parity` alternates
// them (a straight zig-zag). The renderer smooths every hop and rotation step. Walking into something bumps
// (a bump event for the renderer, and a one-step turn to the side of the last turn).
import { config_HOP_TICKS, config_HOP_TICKS_SLOW, config_JUMP_SPEED, config_STEP_UP, config_TURN_TICKS, config_Z_UNITS_PER_LAYER } from '../../shared/config';
import { peerProtocol_KEY } from '../../shared/peerProtocol';
import type { GameState, GameStateThing } from './gameState';
import { gameEvents_KIND } from './gameEvents';
import { gameState_blocked, gameState_event, gameState_groundAt, gameState_moveTo } from './gameState';
import { hexGrid_carryFacing, hexGrid_closestSlot, hexGrid_wrap } from './hexGrid';
import { thingTypes_get } from './thingTypes';

/** Direction offsets (in 24 steps, + = left) for each W/A/S/D combination; null = not moving. */
export function gameMove_offset(keys: number): number | null {
  const k = peerProtocol_KEY;
  const fwd = (keys & k.forward ? 1 : 0) - (keys & k.back ? 1 : 0);
  const side = (keys & k.left ? 1 : 0) - (keys & k.right ? 1 : 0);
  if (fwd === 0 && side === 0) return null;
  if (fwd === 0) return side > 0 ? 6 : -6;
  if (side === 0) return fwd > 0 ? 0 : 12;
  if (fwd > 0) return side > 0 ? 3 : -3;
  return side > 0 ? 9 : -9;
}

/** One tick of walking/turning from held keys. `canWalk` false = immobilized (no oxygen…). */
export function gameMove_walk(state: GameState, thing: GameStateThing, keys: number, canWalk: boolean): void {
  if (thing.turnCooldown > 0) thing.turnCooldown--;
  if (thing.cooldown > 0) thing.cooldown--;
  if (!canWalk) return;

  const turn = (keys & peerProtocol_KEY.turnLeft ? 1 : 0) - (keys & peerProtocol_KEY.turnRight ? 1 : 0);
  if (turn !== 0 && thing.turnCooldown === 0) {
    const step = thingTypes_get(thing.type).turnSteps === 24 ? 1 : 2;
    thing.facing = hexGrid_wrap(thing.facing + turn * step);
    thing.turnSide = turn;
    thing.turnCooldown = config_TURN_TICKS;
  }

  const offset = gameMove_offset(keys);
  if (offset !== null && thing.cooldown === 0) {
    if (gameMove_hop(state, thing, thing.facing + offset)) {
      thing.cooldown = offset === 0 || offset === 3 || offset === -3 ? config_HOP_TICKS : config_HOP_TICKS_SLOW;
    } else {
      gameMove_bump(state, thing, offset);
    }
  }
}

/**
 * Walked into something: the body lunges a step toward it and back (renderer, from the bump event), and the walker
 * turns one step to the side of its last turn (gameMove_turnSide), so holding the key keeps turning the same way until
 * a step is free: never back and forth, so it cannot get trapped. Takes as long as two slow hops.
 */
function gameMove_bump(state: GameState, thing: GameStateThing, offset: number): void {
  gameState_event(state, gameEvents_KIND.bump, thing.id, offset + 12);
  const step = thingTypes_get(thing.type).turnSteps === 24 ? 1 : 2;
  thing.facing = hexGrid_wrap(thing.facing + gameMove_turnSide(thing) * step);
  thing.cooldown = config_HOP_TICKS_SLOW * 2;
}

/** The side a blocked walker turns to: its last turn's (1 left, -1 right); left when it never turned. */
export function gameMove_turnSide(thing: GameStateThing): number {
  return thing.turnSide < 0 ? -1 : 1;
}

/** Tries to hop toward direction `dir` (24 steps, cell frame). Returns false when blocked or too high. */
export function gameMove_hop(state: GameState, thing: GameStateThing, dir: number): boolean {
  const grid = state.grid;
  const slot = hexGrid_closestSlot(grid, thing.cell, hexGrid_wrap(dir), thing.parity);
  const next = grid.neighbors[thing.cell * 6 + slot];
  if (next < 0 || gameState_blocked(state, thing.layer, next, thing.id)) return false;
  if (gameMove_tooHigh(state, thing, next)) return false;
  const nextGround = gameState_groundAt(state, thing.layer, next, thing.id);
  const facing = hexGrid_carryFacing(grid, thing.cell, slot, thing.facing);
  gameState_moveTo(state, thing, next);
  thing.facing = thingTypes_get(thing.type).turnSteps === 24 ? facing : facing & ~1;
  thing.parity ^= 1;
  if (thing.z < nextGround) thing.z = nextGround;
  return true;
}

/**
 * True when stepping onto `next` needs a jump: something lying there (a boulder, a crate) rises more than
 * config_STEP_UP above both the walker and the terrain. Terrain alone never blocks: any slope or cliff is climbable.
 */
export function gameMove_tooHigh(state: GameState, thing: GameStateThing, next: number): boolean {
  const terrain = thing.layer === 1 ? state.ground[next] : 0;
  return gameState_groundAt(state, thing.layer, next, thing.id) - Math.max(thing.z, terrain) > config_STEP_UP;
}

/** Starts a jump when standing. Returns true if it jumped. */
export function gameMove_jump(state: GameState, thing: GameStateThing, speed = config_JUMP_SPEED): boolean {
  if (!gameMove_grounded(state, thing)) return false;
  thing.vz = speed;
  return true;
}

export function gameMove_grounded(state: GameState, thing: GameStateThing): boolean {
  return thing.vz === 0 && thing.z <= gameState_groundAt(state, thing.layer, thing.cell, thing.id, thing.z + 1);
}

/**
 * Gravity for one thing lying in the world: rises/falls by vz, lands on what is below it.
 * Returns the landing speed (z units per tick, positive) when it lands this tick, else 0.
 */
export function gameMove_fall(state: GameState, thing: GameStateThing, gravity: number): number {
  let below = gameState_groundAt(state, thing.layer, thing.cell, thing.id, thing.z + 1);
  // Light things float on the sea; heavy ones (astronauts) walk on the bottom.
  if (state.planet.hasSea && thingTypes_get(thing.type).floats && below < state.planet.seaLevel) below = state.planet.seaLevel;
  if (thing.vz === 0 && thing.z <= below) {
    thing.z = below;
    return 0;
  }
  thing.vz -= gravity;
  thing.z = Math.min(thing.z + thing.vz, config_Z_UNITS_PER_LAYER - 1);
  if (thing.z <= below) {
    const impact = -thing.vz;
    thing.z = below;
    thing.vz = 0;
    return impact;
  }
  return 0;
}
