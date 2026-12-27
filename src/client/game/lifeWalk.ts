// @file How living things and NPC astronauts walk: one hop toward or away from a cell, and going around obstacles.
//
// Who cannot get closer pushes what is in the way, climbs over it or steps to a side of it (as gameStride, decision 0112);
// it bumps only when both sides are shut too. Then it follows the obstacle, always to the same side (gameMove_turnSide), so
// walkers get around instead of turning back and forth in front of it.
import type { GameState, GameStateThing } from './gameState';
import { config_CLIMB_UP, config_STEP_UP } from '../../shared/config';
import { gameState_blocked, gameState_event, gameState_groundAt, gameState_moveTo } from './gameState';
import { gameCave_opening } from './gameCave';
import { gameIce_ceiling, gameIce_floor } from './gameIce';
import { gameLiquid_lavaAt } from './gameLiquid';
import { thingTypes_get } from './thingTypes';
import { gameEvents_KIND } from './gameEvents';
import { gameMove_tooHigh, gameMove_turnSide } from './gameMove';
import { gamePush_collide } from './gamePush';
import { gameShipFront_keepsOut } from './gameShipFront';
import { hexGrid_carryFacing, hexGrid_closestSlot, hexGrid_distance2, hexGrid_neighborAngle, hexGrid_wrap } from './hexGrid';
import type { LifeSpeciesDef } from './lifeSpecies';
import { lifePlace_fits, lifePlace_hoverZ, lifePlace_swimZ } from './lifePlace';

/** Most hops an individual follows an obstacle before giving up and heading straight for its target again. */
const FOLLOW_HOPS = 48;

/**
 * One hop toward (sign 1) or away from (sign −1) a cell, where the species can live (no species: a walker on land or sea bottom).
 * When no free neighbor gets it closer (or farther), it gets past what is in the way (lifeWalk_past) and follows it (lifeWalk_follow).
 */
export function lifeWalk_step(state: GameState, thing: GameStateThing, species: LifeSpeciesDef | undefined, toward: number, sign: 1 | -1): void {
  if (toward === thing.cell && sign > 0) return;
  if (thing.cooldown > 0) {
    thing.cooldown = 0; // was pushed: skips this act
    return;
  }
  if (thing.following > 0 && lifeWalk_follow(state, thing, species, toward, sign)) return;
  const grid = state.grid;
  const count = grid.neighborCount[thing.cell];
  const here = hexGrid_distance2(grid, thing.cell, toward);
  let bestSlot = -1;
  let bestGain = 0;
  for (let k = 0; k < count; k++) {
    const next = grid.neighbors[thing.cell * 6 + k];
    if (!lifeWalk_canEnter(state, thing, species, next)) continue;
    const gain = sign * (here - hexGrid_distance2(grid, next, toward));
    if (next === toward && sign > 0) {
      bestSlot = k;
      break;
    }
    if (gain > bestGain) {
      bestGain = gain;
      bestSlot = k;
    }
  }
  if (bestSlot < 0) {
    // Blocked: face the way it wanted to go, remember how far it was, and follow what is in the way.
    thing.facing = lifeWalk_faceToward(state, thing, lifeWalk_bestNeighbor(state, thing.cell, toward, sign));
    thing.following = here * FOLLOW_SCALE + FOLLOW_HOPS;
    lifeWalk_past(state, thing, species, [gameMove_turnSide(thing), -gameMove_turnSide(thing)]);
    return;
  }
  thing.facing = hexGrid_wrap(hexGrid_neighborAngle(grid, thing.cell, bestSlot)) & ~1;
  lifeWalk_hop(state, thing, species, grid.neighbors[thing.cell * 6 + bestSlot]);
}

/** `following` packs the distance² to the target where it hit the obstacle (× FOLLOW_SCALE) and the hops left. */
const FOLLOW_SCALE = 64;

/**
 * Following an obstacle with it on the far side from its turn side (gameMove_turnSide; left by default, so it walks
 * around with the obstacle on its right). Each act: step toward the obstacle when that is free (keeps hugging it
 * around corners), else straight ahead, else past what is there on the turn side (lifeWalk_past). Always the same side, so it
 * goes around instead of turning back and forth. Stops (returns false) once it is closer to (or, fleeing, farther
 * from) the target than where it hit, or after FOLLOW_HOPS hops.
 */
function lifeWalk_follow(state: GameState, thing: GameStateThing, species: LifeSpeciesDef | undefined, toward: number, sign: 1 | -1): boolean {
  const grid = state.grid;
  const hit = Math.floor(thing.following / FOLLOW_SCALE);
  const hopsLeft = thing.following % FOLLOW_SCALE;
  if (hopsLeft === 0 || sign * (hit - hexGrid_distance2(grid, thing.cell, toward)) > 0) {
    thing.following = 0;
    return false;
  }
  const count = grid.neighborCount[thing.cell];
  const side = gameMove_turnSide(thing);
  const ahead = hexGrid_closestSlot(grid, thing.cell, thing.facing, 0);
  for (const slot of [(ahead - side + count) % count, ahead]) {
    const next = grid.neighbors[thing.cell * 6 + slot];
    if (!lifeWalk_canEnter(state, thing, species, next)) continue;
    lifeWalk_along(state, thing, species, slot);
    return true;
  }
  lifeWalk_past(state, thing, species, [side]);
  return true;
}

/** A hop through a slot while following an obstacle, facing on. */
function lifeWalk_along(state: GameState, thing: GameStateThing, species: LifeSpeciesDef | undefined, slot: number): void {
  const { grid } = state;
  const next = grid.neighbors[thing.cell * 6 + slot];
  thing.following--;
  thing.facing = hexGrid_carryFacing(grid, thing.cell, slot, hexGrid_neighborAngle(grid, thing.cell, slot)) & ~1;
  lifeWalk_hop(state, thing, species, next);
}

/**
 * The cell it faces is shut: pushes what is there, else climbs over it, else steps to a side of it (`sides` in order: the
 * cells next to both), else pushes what is at a side, else bumps and turns one neighbor to the turn side. The side it
 * takes becomes its turn side, so what it goes around stays on the other hand.
 */
function lifeWalk_past(state: GameState, thing: GameStateThing, species: LifeSpeciesDef | undefined, sides: readonly number[]): void {
  const { grid } = state;
  const count = grid.neighborCount[thing.cell];
  const ahead = hexGrid_closestSlot(grid, thing.cell, thing.facing, 0);
  const lifeWalk_push = (slot: number): boolean => {
    const angle = hexGrid_neighborAngle(grid, thing.cell, slot);
    if (!gamePush_collide(state, thing, slot, angle)) return false;
    thing.facing = hexGrid_wrap(angle) & ~1; // keeps facing what it pushes
    gameState_event(state, gameEvents_KIND.bump, thing.id, 12); // straight ahead (offset 0 + 12)
    return true;
  };
  if (lifeWalk_push(ahead)) return;
  if (lifeWalk_canEnter(state, thing, species, grid.neighbors[thing.cell * 6 + ahead], config_CLIMB_UP)) return lifeWalk_along(state, thing, species, ahead);
  const slots = sides.map((side) => ({ side, slot: (ahead + side + count) % count }));
  for (const { side, slot } of slots) {
    if (!lifeWalk_canEnter(state, thing, species, grid.neighbors[thing.cell * 6 + slot])) continue;
    thing.turnSide = side;
    return lifeWalk_along(state, thing, species, slot);
  }
  if (slots.some(({ slot }) => lifeWalk_push(slot))) return;
  gameState_event(state, gameEvents_KIND.bump, thing.id, 12);
  thing.facing = hexGrid_wrap(hexGrid_neighborAngle(grid, thing.cell, (ahead + gameMove_turnSide(thing) + count) % count)) & ~1;
}

/** Can step onto the cell: free, where the species lives, nothing higher than `up` in the way for walkers (terrain is always climbable). */
export function lifeWalk_canEnter(state: GameState, thing: GameStateThing, species: LifeSpeciesDef | undefined, next: number, up = config_STEP_UP): boolean {
  if (next < 0 || (species && !lifePlace_fits(state, species, next, thing.layer)) || gameState_blocked(state, thing.layer, next, thing.id)) return false;
  if (gameShipFront_keepsOut(state, thing, next)) return false;
  if (species && species.habitat !== 'land') return true;
  // Walkers keep out of lava, never step off a cave hole's rim, and do not squeeze under a low roof.
  if (gameLiquid_lavaAt(state, thing.layer, next)) return false;
  if (thing.layer === 1 && gameCave_opening(state, next)) return false;
  if (gameIce_ceiling(state, thing, next) - gameState_groundAt(state, thing.layer, next, thing.id) < thingTypes_get(thing.type).height) return false;
  return !gameMove_tooHigh(state, thing, next, up);
}

/** The neighbor of a cell closest to (sign 1) or farthest from (sign −1) a target, free or not. */
function lifeWalk_bestNeighbor(state: GameState, cell: number, toward: number, sign: 1 | -1): number {
  const grid = state.grid;
  let best = grid.neighbors[cell * 6];
  for (let k = 1; k < grid.neighborCount[cell]; k++) {
    const next = grid.neighbors[cell * 6 + k];
    if (sign * (hexGrid_distance2(grid, best, toward) - hexGrid_distance2(grid, next, toward)) > 0) best = next;
  }
  return best;
}

/** What it stands on in a cell: who belongs to the land walks on the ice, also out of the water; who belongs to the sea stays under it. Who is rooted grows from the ground itself, never on top of what lies there (its own fruit). */
export function lifeWalk_ground(state: GameState, thing: GameStateThing, species: LifeSpeciesDef | undefined, cell: number): number {
  if (species?.tied) return gameIce_floor(state, thing.layer, cell, species.habitat === 'sea' ? thing.id : 0);
  return Math.max(gameState_groundAt(state, thing.layer, cell, thing.id), species && species.habitat !== 'sea' ? gameIce_floor(state, thing.layer, cell, 0) : -Infinity);
}

/** Moves onto the cell and settles its height (flyers hover, swimmers stay under the sea). */
export function lifeWalk_hop(state: GameState, thing: GameStateThing, species: LifeSpeciesDef | undefined, next: number): void {
  gameState_moveTo(state, thing, next);
  const ground = lifeWalk_ground(state, thing, species, next);
  if (species?.habitat === 'air') thing.z = lifePlace_hoverZ(state, thing, ground);
  else if (species?.habitat === 'sea') thing.z = lifePlace_swimZ(state, thing, thing.z);
  else if (thing.z < ground) thing.z = ground;
}


export function lifeWalk_faceToward(state: GameState, thing: GameStateThing, cell: number): number {
  const grid = state.grid;
  for (let k = 0; k < grid.neighborCount[thing.cell]; k++) {
    if (grid.neighbors[thing.cell * 6 + k] === cell) return hexGrid_wrap(hexGrid_neighborAngle(grid, thing.cell, k)) & ~1;
  }
  return thing.facing;
}
