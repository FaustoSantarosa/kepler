// @file How living things and NPC astronauts walk: one hop toward or away from a cell, and going around obstacles.
//
// Bumping into something starts following it, always to the same side (gameMove_turnSide), so walkers get around
// obstacles instead of turning back and forth in front of them.
import type { GameState, GameStateThing } from './gameState';
import { gameState_blocked, gameState_event, gameState_groundAt, gameState_moveTo } from './gameState';
import { gameCave_ceilingAt, gameCave_opening } from './gameCave';
import { gameLiquid_at, gameLiquid_lavaAt } from './gameLiquid';
import { thingTypes_get } from './thingTypes';
import { gameEvents_KIND } from './gameEvents';
import { gameMove_tooHigh, gameMove_turnSide } from './gameMove';
import { gamePush_collide } from './gamePush';
import { hexGrid_carryFacing, hexGrid_closestSlot, hexGrid_distance2, hexGrid_neighborAngle, hexGrid_wrap } from './hexGrid';
import type { LifeSpeciesDef } from './lifeSpecies';
import { lifePlace_fits, lifePlace_hoverZ } from './lifePlace';

/** Most hops an individual follows an obstacle before giving up and heading straight for its target again. */
const FOLLOW_HOPS = 48;

/**
 * One hop toward (sign 1) or away from (sign −1) a cell, where the species can live (no species: a walker on land or sea bottom).
 * When no free neighbor gets it closer (or farther), it bumps into what is in the way and follows it (lifeWalk_follow).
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
    lifeWalk_follow(state, thing, species, toward, sign);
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
 * around corners), else straight ahead, else bump and turn one neighbor to the turn side. Always the same side, so it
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
    thing.following--;
    thing.facing = hexGrid_carryFacing(grid, thing.cell, slot, hexGrid_neighborAngle(grid, thing.cell, slot)) & ~1;
    lifeWalk_hop(state, thing, species, next);
    return true;
  }
  gameState_event(state, gameEvents_KIND.bump, thing.id, 12); // straight ahead (offset 0 + 12)
  if (gamePush_collide(state, thing, ahead, thing.facing)) return true; // pushes what is ahead: keeps facing it
  thing.facing = hexGrid_wrap(hexGrid_neighborAngle(grid, thing.cell, (ahead + side + count) % count)) & ~1;
  return true;
}

/** Can step onto the cell: free, where the species lives, no thing too high in the way for walkers (terrain is always climbable). */
function lifeWalk_canEnter(state: GameState, thing: GameStateThing, species: LifeSpeciesDef | undefined, next: number): boolean {
  if (next < 0 || (species && !lifePlace_fits(state, species, next, thing.layer)) || gameState_blocked(state, thing.layer, next, thing.id)) return false;
  if (species && species.habitat !== 'land') return true;
  // Walkers keep out of lava, never step off a cave hole's rim, and do not squeeze under a low roof.
  if (gameLiquid_lavaAt(state, thing.layer, next)) return false;
  if (thing.layer === 1 && gameCave_opening(state, next)) return false;
  if (gameCave_ceilingAt(state, thing.layer, next) - gameState_groundAt(state, thing.layer, next, thing.id) < thingTypes_get(thing.type).height) return false;
  return !gameMove_tooHigh(state, thing, next);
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

/** Moves onto the cell and settles its height (flyers hover, swimmers stay under the sea). */
function lifeWalk_hop(state: GameState, thing: GameStateThing, species: LifeSpeciesDef | undefined, next: number): void {
  gameState_moveTo(state, thing, next);
  const ground = gameState_groundAt(state, thing.layer, next, thing.id);
  if (species?.habitat === 'air') thing.z = lifePlace_hoverZ(state, thing, ground);
  else if (species?.habitat === 'sea') thing.z = Math.max(ground, Math.min(thing.z, (gameLiquid_at(state, thing.layer, next)?.level ?? ground) - 20));
  else if (thing.z < ground) thing.z = ground;
}


export function lifeWalk_faceToward(state: GameState, thing: GameStateThing, cell: number): number {
  const grid = state.grid;
  for (let k = 0; k < grid.neighborCount[thing.cell]; k++) {
    if (grid.neighbors[thing.cell * 6 + k] === cell) return hexGrid_wrap(hexGrid_neighborAngle(grid, thing.cell, k)) & ~1;
  }
  return thing.facing;
}
