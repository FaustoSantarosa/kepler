// @file The help out of a cave: whoever last stood in a cave and rises out of a hole is lifted clear of the ground round it and pushed forward past the rim. Integers only.
//
// Starts where the cave ends (layer 1, above the roof's bottom: gameMove_layer), so getting up the shaft still takes the
// jetpack. Ends by itself: past the hole's surroundings nothing acts, and standing on the surface clears suit.caveGround.
import { config_CAVE_EXIT } from '../../shared/config';
import { gameCave_opening } from './gameCave';
import { gameMove_hop, gameMove_offset } from './gameMove';
import type { GameState, GameStateSuit, GameStateThing } from './gameState';
import { hexGrid_ring, hexGrid_wrap } from './hexGrid';
import { worldCave_KIND } from './worldCave';

/** Rings searched for the ground round a hole (holes are at most about 2 cells from middle to edge). */
const GROUND_RINGS = 3;

/**
 * The height (z units) of the ground round the hole an astronaut is leaving, or null when the help does not act: not
 * out of a cave, still inside it, or already past the hole's surroundings.
 */
export function gameCaveExit_top(state: GameState, astro: GameStateThing, suit: GameStateSuit): number | null {
  const cave = state.cave;
  if (!cave || !suit.caveGround || astro.layer !== 1) return null;
  if (!hexGrid_ring(state.grid, astro.cell, config_CAVE_EXIT.beyondCells).some((c) => gameCave_opening(state, c))) return null;
  let top = Math.max(state.ground[astro.cell], cave.kind[astro.cell] === worldCave_KIND.hole ? cave.ceiling[astro.cell] : -Infinity);
  for (const c of hexGrid_ring(state.grid, astro.cell, GROUND_RINGS)) {
    if (cave.kind[c] !== worldCave_KIND.hole) top = Math.max(top, state.ground[c]);
  }
  return top;
}

/**
 * One tick of the force, after the walk: up until `clearance` over `top`; once above `top`, forward (ahead, or a cell to
 * the side when that is blocked). Walk keys held steer instead of the push.
 */
export function gameCaveExit_push(state: GameState, astro: GameStateThing, keys: number, top: number): void {
  const { lift, speed, clearance, hopTicks } = config_CAVE_EXIT;
  // The planet's gravity is taken off again this tick (gameMove_fall): add it, so the lift is the same everywhere.
  if (astro.z < top + clearance && astro.vz < speed) astro.vz = Math.min(speed, astro.vz + lift + state.planet.gravity);
  if (astro.z < top || astro.cooldown > 0 || gameMove_offset(keys) !== null) return;
  for (const turn of [0, 4, -4]) {
    if (!gameMove_hop(state, astro, hexGrid_wrap(astro.facing + turn))) continue;
    astro.cooldown = hopTicks;
    return;
  }
}
