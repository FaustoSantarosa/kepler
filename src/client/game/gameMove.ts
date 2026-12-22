// @file Movement rules on the grid: turning in steps, hopping cell to cell, jumping and falling. Integers only.
//
// W hops to the neighbor closest to the walk direction; when it lies exactly between two, `parity` alternates
// them (a straight zig-zag). The renderer smooths every hop and rotation step. Walking into something bumps
// (a bump event for the renderer, and a one-step turn to the side of the last turn).
//
// Players (with a suit): the view heading (suit.view, fine angle from the facing) is where the camera looks, and the
// body faces it. W/A/S/D walk from the view, as they show on screen. Keys held keep walking the same way in the
// world (suit.walkOffset, latched when the keys change), so a camera turn never bends the walk; pressed again they
// mean the screen's directions again. The view turns toward the drift (recent walk directions averaged): a short step
// back does nothing, a short step aside bends it a little, walking one way for a while turns it fully (config_FOLLOW).
// All angles are kept relative to the facing, so hopping to a cell with another frame changes nothing.
import { config_BUMP_TICKS, config_FOLLOW, config_TICK_RATE_HZ, config_GROUND_SNAP, config_HOP_TICKS, config_JUMP_SPEED, config_STEP_UP, config_TURN_TICKS, config_Z_UNITS_PER_LAYER } from '../../shared/config';
import { peerProtocol_KEY } from '../../shared/peerProtocol';
import type { GameState, GameStateSuit, GameStateThing } from './gameState';
import { gameEvents_KIND } from './gameEvents';
import { gameState_blocked, gameState_event, gameState_groundAt, gameState_moveTo } from './gameState';
import { gameCave_LAYER, gameCave_ceilingAt, gameCave_terrainAt } from './gameCave';
import { worldCave_KIND } from './worldCave';
import { gameLiquid_at } from './gameLiquid';
import { gamePush_collide } from './gamePush';
import { hexGrid_carryFacing, hexGrid_closestSlot, hexGrid_wrap } from './hexGrid';
import { lifeSleep_hopTicks } from './lifeSleep';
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

/** Fine angle: units per 15° step (24 steps a turn), so a full turn is 24 * gameMove_FINE. */
export const gameMove_FINE = 64;
const TURN = 24 * gameMove_FINE;

const MOVE_KEYS = peerProtocol_KEY.forward | peerProtocol_KEY.back | peerProtocol_KEY.left | peerProtocol_KEY.right;

/**
 * One tick of walking/turning from held keys. `canWalk` false = immobilized (no oxygen…). `turnOnly` = ducked: Q/E
 * still turn, the walk keys do nothing. With a suit: heading follow.
 */
export function gameMove_walk(state: GameState, thing: GameStateThing, heldKeys: number, canWalk: boolean, suit?: GameStateSuit, turnOnly = false): void {
  if (thing.turnCooldown > 0) thing.turnCooldown--;
  if (thing.cooldown > 0) thing.cooldown--;
  if (!canWalk) return;
  const keys = turnOnly ? heldKeys & ~MOVE_KEYS : heldKeys;
  const turnSteps = thingTypes_get(thing.type).turnSteps === 24 ? 1 : 2;

  const turn = (keys & peerProtocol_KEY.turnLeft ? 1 : 0) - (keys & peerProtocol_KEY.turnRight ? 1 : 0);
  let turned = false;
  if (turn !== 0 && thing.turnCooldown === 0) {
    thing.facing = hexGrid_wrap(thing.facing + turn * turnSteps);
    thing.turnSide = turn;
    thing.turnCooldown = config_TURN_TICKS;
    turned = true;
  }

  const keyOffset = gameMove_offset(keys);
  if (!suit) {
    if (keyOffset !== null && thing.cooldown === 0) gameMove_step(state, thing, keyOffset, config_HOP_TICKS.ahead[0]);
    return;
  }
  // Fine walk direction from the facing: latched when the keys change (or the player turns by hand), then kept.
  if ((keys & MOVE_KEYS) !== suit.walkKeys || turned) {
    suit.walkKeys = keys & MOVE_KEYS;
    if (keyOffset !== null) suit.walkOffset = gameMove_wrapFine(suit.view + keyOffset * gameMove_FINE);
    // Steering by hand: the player chose the heading. Released: a small bend stops here, a big swing goes on.
    if (turned || (keyOffset === null && Math.abs(gameMove_driftGap(suit)) * 360 < config_FOLLOW.idleDegrees * TURN)) gameMove_setDrift(suit, suit.view);
  }
  const walking = keyOffset !== null;
  if (walking) gameMove_drift(suit, suit.walkOffset);
  gameMove_follow(thing, suit, turnSteps);
  if (!walking || thing.cooldown > 0) return;
  // Hop toward the walk; forward speed when it is within 45° of where the body faces.
  const offset = gameMove_wrapOffset(Math.round(suit.walkOffset / gameMove_FINE));
  const ticks = Math.abs(offset) <= 3 ? config_HOP_TICKS.ahead : config_HOP_TICKS.slow;
  if (gameMove_step(state, thing, offset, lifeSleep_hopTicks(thing, ticks[suit.hops % ticks.length] ?? 5))) suit.hops = (suit.hops + 1) % 12;
}

/** Hops toward `offset` (24 steps from the facing), or pushes / bumps what is there. True when it hopped. */
function gameMove_step(state: GameState, thing: GameStateThing, offset: number, ticks: number): boolean {
  const dir = hexGrid_wrap(thing.facing + offset);
  if (gameMove_hop(state, thing, dir)) {
    thing.cooldown = ticks;
    return true;
  }
  if (gamePush_collide(state, thing, hexGrid_closestSlot(state.grid, thing.cell, dir, thing.parity), dir)) gameMove_push(state, thing, offset);
  else gameMove_bump(state, thing, offset);
  return false;
}

/** sin/cos of a fine angle (gameMove_FINE per 15°, + = left), scaled by gameTrig_ONE. */
function gameMove_dir(fine: number): [number, number] {
  const angle = Math.round((fine * gameTrig_STEPS) / TURN);
  return [gameTrig_cos(angle), gameTrig_sin(angle)];
}

/** Sets the drift (x forward, y left, from the facing) to full length pointing at fine angle `fine`. */
function gameMove_setDrift(suit: GameStateSuit, fine: number): void {
  [suit.driftX, suit.driftY] = gameMove_dir(fine);
}

/** Moves the drift a little toward walking at fine angle `fine` (from the facing). */
function gameMove_drift(suit: GameStateSuit, fine: number): void {
  if (suit.driftX === 0 && suit.driftY === 0) gameMove_setDrift(suit, suit.view); // a new suit: it was facing ahead
  const [tx, ty] = gameMove_dir(fine);
  const memory = Math.max(1, config_FOLLOW.memoryTicks);
  suit.driftX += Math.trunc((tx - suit.driftX) / memory);
  suit.driftY += Math.trunc((ty - suit.driftY) / memory);
}

/** Fine angle from the view to the drift's direction. */
function gameMove_driftGap(suit: GameStateSuit): number {
  return gameMove_wrapFine(Math.round((Math.atan2(suit.driftY, suit.driftX) * TURN) / (2 * Math.PI)) - suit.view);
}

/**
 * Turns the view toward the drift: closes 1/turnTicks of the gap per tick, scaled by how steady the walking was, at
 * most maxDegreesPerSecond. Straight behind, it turns to the side of the last turn. When the view passes half a step
 * the body's facing steps with it, and everything kept from the facing turns back by as much.
 */
function gameMove_follow(thing: GameStateThing, suit: GameStateSuit, turnSteps: number): void {
  const f = config_FOLLOW;
  const length = Math.round(Math.sqrt(suit.driftX * suit.driftX + suit.driftY * suit.driftY));
  if (length * 100 < gameTrig_ONE * f.minSteadyPercent) return;
  let gap = gameMove_driftGap(suit);
  if (Math.abs(gap) >= TURN / 2 - gameMove_FINE) gap = gameMove_turnSide(thing) * Math.abs(gap);
  const most = Math.max(1, Math.floor((f.maxDegreesPerSecond * TURN) / 360 / config_TICK_RATE_HZ));
  const turn = Math.max(-most, Math.min(most, Math.trunc((gap * length) / gameTrig_ONE / Math.max(1, f.turnTicks))));
  if (turn === 0) return;
  suit.view += turn;
  thing.turnSide = Math.sign(turn);
  const step = turnSteps * gameMove_FINE;
  while (Math.abs(suit.view) * 2 > step) {
    const side = Math.sign(suit.view);
    thing.facing = hexGrid_wrap(thing.facing + side * turnSteps);
    suit.view -= side * step;
    suit.walkOffset = gameMove_wrapFine(suit.walkOffset - side * step);
    const [c, n] = gameMove_dir(-side * step);
    const x = suit.driftX;
    const y = suit.driftY;
    suit.driftX = Math.trunc((x * c - y * n) / gameTrig_ONE);
    suit.driftY = Math.trunc((x * n + y * c) / gameTrig_ONE);
  }
}

/** A walk offset in 24 steps back into -11..12. */
function gameMove_wrapOffset(offset: number): number {
  const o = ((offset % 24) + 24) % 24;
  return o > 12 ? o - 24 : o;
}

/** A fine angle back into -TURN/2+1..TURN/2. */
function gameMove_wrapFine(fine: number): number {
  const o = ((fine % TURN) + TURN) % TURN;
  return o > TURN / 2 ? o - TURN : o;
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
  thing.cooldown = config_BUMP_TICKS;
}

/** Pushed (or broke) what was in the way: the same lunge as a bump, but no turn, so holding the key keeps pushing. */
function gameMove_push(state: GameState, thing: GameStateThing, offset: number): void {
  gameState_event(state, gameEvents_KIND.bump, thing.id, offset + 12);
  thing.cooldown = config_BUMP_TICKS;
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
  // In a cave: no squeezing under a ceiling lower than the thing, nor hopping into one higher up than it reaches.
  if (gameCave_ceilingAt(state, thing.layer, next) - Math.max(thing.z, nextGround) < thingTypes_get(thing.type).height) return false;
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
  const terrain = gameCave_terrainAt(state, thing.layer, next);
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
  gameMove_layer(state, thing);
  let below = gameState_groundAt(state, thing.layer, thing.cell, thing.id, thing.z + 1);
  // Light things float on the sea or a cave's liquid (up to its roof), with the tide; heavy ones walk on the bottom.
  if (thingTypes_get(thing.type).floats) {
    const roof = gameCave_ceilingAt(state, thing.layer, thing.cell) - thingTypes_get(thing.type).height;
    below = Math.max(below, Math.min(gameLiquid_at(state, thing.layer, thing.cell)?.level ?? below, roof));
  }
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
  // A cave's ceiling stops what rises (a jump, the jetpack).
  const ceiling = gameCave_ceilingAt(state, thing.layer, thing.cell) - thingTypes_get(thing.type).height;
  if (thing.z > ceiling) {
    thing.z = Math.max(below, ceiling);
    if (thing.vz > 0) thing.vz = 0;
  }
  if (thing.z <= below) {
    const impact = -thing.vz;
    thing.z = below;
    thing.vz = 0;
    return impact;
  }
  return 0;
}

/** Above a hole's cave floor, how far over the roof's bottom a thing must rise to be out on the surface again. */
const CLIMB_OUT = 16;

/**
 * Over a hole a thing changes layer by its height: below the roof's bottom there it is in the cave (layer 0), above
 * it (plus CLIMB_OUT, so it never flickers) back on the surface (layer 1).
 */
export function gameMove_layer(state: GameState, thing: GameStateThing): void {
  const cave = state.cave;
  if (!cave || cave.kind[thing.cell] !== worldCave_KIND.hole) return;
  const roof = cave.ceiling[thing.cell];
  if (thing.layer === 1 && thing.z < roof) gameState_moveTo(state, thing, thing.cell, gameCave_LAYER);
  else if (thing.layer === gameCave_LAYER && thing.z > roof + CLIMB_OUT) gameState_moveTo(state, thing, thing.cell, 1);
}
