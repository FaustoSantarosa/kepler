// @file Movement rules on the grid: turning in steps, hopping cell to cell, jumping and falling. Integers only.
//
// W hops to the neighbor closest to the facing direction; when it lies exactly between two, `parity` alternates
// them (a straight zig-zag). The renderer smooths every hop and rotation step. Walking into something bumps
// (a bump event for the renderer, and a one-step turn to the side of the last turn).
//
// Heading follow (players): an average of the recent walk directions (the drift) is kept relative to the facing.
// When it points clearly elsewhere for a while, the walker turns step by step toward it (and the camera behind it).
// Keys always mean the same on screen (W ahead, S back…), but keys held through a turn keep walking the same way in
// the world, and after the turn they walk straight ahead (as W would) until they change: hold S, the walker backs up,
// turns round and walks on that way.
// A few steps aside or back barely move the drift, so they turn nothing.
import { config_FOLLOW, config_GROUND_SNAP, config_HOP_TICKS, config_HOP_TICKS_SLOW, config_JUMP_SPEED, config_STEP_UP, config_TURN_TICKS, config_Z_UNITS_PER_LAYER } from '../../shared/config';
import { peerProtocol_KEY } from '../../shared/peerProtocol';
import type { GameState, GameStateSuit, GameStateThing } from './gameState';
import { gameEvents_KIND } from './gameEvents';
import { gameState_blocked, gameState_event, gameState_groundAt, gameState_moveTo } from './gameState';
import { gamePush_collide } from './gamePush';
import { hexGrid_carryFacing, hexGrid_closestSlot, hexGrid_wrap } from './hexGrid';
import { thingTypes_get } from './thingTypes';
import { gameTrig_ONE, gameTrig_STEPS, gameTrig_cos, gameTrig_sin } from './gameTrig';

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

/**
 * Heading follow tuning: config_FOLLOW. The drift moves 1/memoryTicks of the way toward the walk direction each tick
 * spent walking. A turn starts when the drift points at least startSteps (of 24) off the facing and is at least
 * minSteadyPercent long (the walking was steady), then the walker turns one step every stepTicks until the drift is
 * straight ahead. The values depend on the walk kind (gameMove_kind).
 */
type GameMoveKind = keyof typeof config_FOLLOW.memoryTicks;
/** suit.driftTurn while turning: 1 + index here (0 = not turning). */
const KINDS: GameMoveKind[] = ['ahead', 'side', 'back'];

/** The kind of a walk direction (24 steps, + = left): ahead (up to 45° off), side (60°–120°), back (135° or more). */
function gameMove_kind(offset: number): GameMoveKind {
  const a = Math.abs(offset);
  return a <= 3 ? 'ahead' : a <= 8 ? 'side' : 'back';
}

/** suit.walkLatch: free = keys walk from the facing; turning = a follow turn holds the walk (walkOffset) the same way in the world; ahead = the turn ended with the same keys still down: they walk straight ahead until they change. */
export const gameMove_LATCH = { free: 0, turning: 1, ahead: 2 };

const MOVE_KEYS = peerProtocol_KEY.forward | peerProtocol_KEY.back | peerProtocol_KEY.left | peerProtocol_KEY.right;

/** One tick of walking/turning from held keys. `canWalk` false = immobilized (no oxygen…). With a suit: heading follow. */
export function gameMove_walk(state: GameState, thing: GameStateThing, keys: number, canWalk: boolean, suit?: GameStateSuit): void {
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

  let offset = gameMove_offset(keys);
  if (suit) {
    if (turn !== 0) {
      suit.driftTurn = 0; // steering by hand: the player chose the heading
      if (suit.walkLatch === gameMove_LATCH.turning) suit.walkLatch = gameMove_LATCH.free;
    }
    if ((keys & MOVE_KEYS) !== suit.walkKeys) {
      suit.walkKeys = keys & MOVE_KEYS;
      suit.walkLatch = gameMove_LATCH.free;
    }
    if (offset !== null && suit.walkLatch !== gameMove_LATCH.free) offset = suit.walkOffset;
    if (offset !== null) gameMove_drift(suit, offset);
    gameMove_follow(state, thing, suit, offset);
  }
  if (offset !== null && thing.cooldown === 0) {
    const dir = hexGrid_wrap(thing.facing + offset);
    if (gameMove_hop(state, thing, dir)) {
      thing.cooldown = Math.abs(offset) <= 3 ? config_HOP_TICKS : config_HOP_TICKS_SLOW;
    } else if (gamePush_collide(state, thing, hexGrid_closestSlot(state.grid, thing.cell, dir, thing.parity), dir)) {
      gameMove_push(state, thing, offset);
    } else {
      gameMove_bump(state, thing, offset);
    }
  }
}

/** sin/cos of a direction in 24 steps (+ = left), scaled by gameTrig_ONE. */
function gameMove_dir(step: number): [number, number] {
  const angle = Math.round((step * gameTrig_STEPS) / 24);
  return [gameTrig_cos(angle), gameTrig_sin(angle)];
}

/** Moves the drift (x forward, y left, relative to the facing) a little toward walking `offset`. */
function gameMove_drift(suit: GameStateSuit, offset: number): void {
  const [tx, ty] = gameMove_dir(offset);
  const memory = Math.max(1, config_FOLLOW.memoryTicks[gameMove_kind(offset)]);
  suit.driftX += Math.trunc((tx - suit.driftX) / memory);
  suit.driftY += Math.trunc((ty - suit.driftY) / memory);
}

/** The drift's direction rounded to 24 steps (-11..12, + = left): the closest of the 24 directions. */
export function gameMove_driftStep(suit: GameStateSuit): number {
  let best = 0;
  let bestDot = -Infinity;
  for (let s = -11; s <= 12; s++) {
    const [c, n] = gameMove_dir(s);
    const dot = suit.driftX * c + suit.driftY * n;
    if (dot > bestDot) { bestDot = dot; best = s; }
  }
  return best;
}

/** Starts, continues or ends a heading-follow turn (see the file comment). */
function gameMove_follow(state: GameState, thing: GameStateThing, suit: GameStateSuit, walking: number | null): void {
  const f = config_FOLLOW;
  const minLength = Math.floor((gameTrig_ONE * f.minSteadyPercent) / 100);
  const stopLength = Math.floor((gameTrig_ONE * f.stopSteadyPercent) / 100);
  const length = Math.round(Math.sqrt(suit.driftX * suit.driftX + suit.driftY * suit.driftY));
  const step = gameMove_driftStep(suit);
  if (suit.driftTurn === 0) {
    if (walking === null || Math.abs(step) < f.startSteps || length < minLength) return;
    suit.driftTurn = 1 + KINDS.indexOf(gameMove_kind(walking));
    suit.walkLatch = gameMove_LATCH.turning;
    suit.walkOffset = walking;
  }
  if (step === 0 || length < stopLength) {
    suit.driftTurn = 0;
    if (suit.walkLatch === gameMove_LATCH.turning) {
      suit.walkLatch = suit.walkKeys !== 0 ? gameMove_LATCH.ahead : gameMove_LATCH.free;
      suit.walkOffset = 0;
    }
    return;
  }
  const kind = KINDS[suit.driftTurn - 1] ?? 'ahead';
  if (state.header.tick % Math.max(1, f.stepTicks[kind]) !== 0) return;
  const side = step === 12 ? gameMove_turnSide(thing) : Math.sign(step);
  const turnSteps = thingTypes_get(thing.type).turnSteps === 24 ? 1 : 2;
  thing.facing = hexGrid_wrap(thing.facing + side * turnSteps);
  thing.turnSide = side;
  // The facing turned: the latched walk and the drift turn back by as much, so they keep pointing the same way.
  suit.walkOffset = gameMove_wrapOffset(suit.walkOffset - side * turnSteps);
  const [c, n] = gameMove_dir(-side * turnSteps);
  const x = suit.driftX;
  const y = suit.driftY;
  suit.driftX = Math.trunc((x * c - y * n) / gameTrig_ONE);
  suit.driftY = Math.trunc((x * n + y * c) / gameTrig_ONE);
}

/** A walk offset in 24 steps back into -11..12. */
function gameMove_wrapOffset(offset: number): number {
  const o = ((offset % 24) + 24) % 24;
  return o > 12 ? o - 24 : o;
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

/** Pushed (or broke) what was in the way: the same lunge as a bump, but no turn, so holding the key keeps pushing. */
function gameMove_push(state: GameState, thing: GameStateThing, offset: number): void {
  gameState_event(state, gameEvents_KIND.bump, thing.id, offset + 12);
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
 * Gravity for one thing lying in the world: rises/falls by vz, lands on what is below it (at once when within
 * config_GROUND_SNAP and not rising).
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
  if (thing.vz <= 0 && thing.z - below <= config_GROUND_SNAP) {
    // Close to the ground and not rising (a step down, the end of a fall): land now.
    const impact = -thing.vz;
    thing.z = below;
    thing.vz = 0;
    return impact;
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
