// @file One step of who walks by keys: hop ahead, else push what is there, else climb over it, else pass it at a side, else bump.
//
// The side cells are those next to both the walker and the cell ahead (user 2026-12-27, decision 0112). A free one wins
// over one with something to push. Passing at a side never turns the walker: it keeps its heading and goes on the same way.
import { config_BUMP_TICKS, config_CLIMB_UP } from '../../shared/config';
import { gameCave_opening } from './gameCave';
import { gameEvents_KIND } from './gameEvents';
import { gameLiquid_lavaAt } from './gameLiquid';
import { gameMove_enter, gameMove_turnSide, gameMove_wrapOffset } from './gameMove';
import { gamePush_collide } from './gamePush';
import type { GameState, GameStateThing } from './gameState';
import { gameState_event } from './gameState';
import { hexGrid_angleDistance, hexGrid_closestSlot, hexGrid_neighborAngle, hexGrid_wrap } from './hexGrid';
import { thingTypes_get } from './thingTypes';

/** Farthest a side cell may lie from the walk (24 steps): a quarter turn, so a step aside never goes back. */
const ASIDE = 6;

/** Steps toward `offset` (24 steps from the facing), or pushes / bumps what is there. True when it hopped. */
export function gameStride_step(state: GameState, thing: GameStateThing, offset: number, ticks: number): boolean {
  const { grid } = state;
  const dir = hexGrid_wrap(thing.facing + offset);
  const ahead = hexGrid_closestSlot(grid, thing.cell, dir, thing.parity);
  const gameStride_hop = (slot: number, up?: number): boolean => {
    if (!gameMove_enter(state, thing, slot, up)) return false;
    thing.cooldown = ticks;
    return true;
  };
  if (gameStride_hop(ahead)) return true;
  if (gamePush_collide(state, thing, ahead, dir)) return gameStride_lunge(state, thing, offset);
  if (gameStride_hop(ahead, config_CLIMB_UP)) return true;

  const sides = gameStride_sides(state, thing, dir, ahead);
  for (const { slot, side } of sides) {
    if (!gameStride_safe(state, thing, grid.neighbors[thing.cell * 6 + slot]) || !gameStride_hop(slot)) continue;
    thing.turnSide = side; // the same side next time, or it would step to and fro in front of a wall
    return true;
  }
  for (const { slot } of sides) {
    const angle = hexGrid_neighborAngle(grid, thing.cell, slot);
    if (gamePush_collide(state, thing, slot, angle)) return gameStride_lunge(state, thing, gameMove_wrapOffset(angle - thing.facing));
  }

  // Nowhere to go: a lunge, and a step's turn to the side of its last one, so holding the key turns until a way is free.
  gameStride_lunge(state, thing, offset);
  thing.facing = hexGrid_wrap(thing.facing + gameMove_turnSide(thing) * (thingTypes_get(thing.type).turnSteps === 24 ? 1 : 2));
  return false;
}

/** The slots at the sides of the walk, nearest to it first; as near, the side of the last turn. */
function gameStride_sides(state: GameState, thing: GameStateThing, dir: number, ahead: number): { slot: number; side: number }[] {
  const { grid } = state;
  const last = gameMove_turnSide(thing);
  return Array.from({ length: grid.neighborCount[thing.cell] }, (_, slot) => {
    const angle = hexGrid_neighborAngle(grid, thing.cell, slot);
    return { slot, away: hexGrid_angleDistance(angle, dir), side: gameMove_wrapOffset(angle - dir) < 0 ? -1 : 1 };
  }).filter(({ slot, away }) => slot !== ahead && away <= ASIDE).sort((a, b) => a.away - b.away || (b.side - a.side) * last);
}

/** Nobody is led aside into lava or down a cave's hole: only who walks straight at them goes in. */
function gameStride_safe(state: GameState, thing: GameStateThing, cell: number): boolean {
  return cell >= 0 && !gameLiquid_lavaAt(state, thing.layer, cell) && !(thing.layer === 1 && gameCave_opening(state, cell));
}

/** The body lunges a step toward `offset` and back (renderer, from the bump event) for as long as two slow hops. Always false: it did not hop. */
function gameStride_lunge(state: GameState, thing: GameStateThing, offset: number): false {
  gameState_event(state, gameEvents_KIND.bump, thing.id, offset + 12);
  thing.cooldown = config_BUMP_TICKS;
  return false;
}
