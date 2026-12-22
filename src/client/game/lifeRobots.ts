// @file The robots of other missions and of alien species (otherRobot): they potter about their home structure. No repairs or talk yet.
import type { GameState, GameStateThing } from './gameState';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import { hexGrid_distance2, hexGrid_ring } from './hexGrid';
import { lifeWalk_step } from './lifeWalk';
import { thingTypes_get, thingTypes_id } from './thingTypes';

export const lifeRobots_TUNING = {
  /** One hop at most every this many ticks (staggered by id), and only this often (percent). */
  hopTicks: 16,
  moves: 50,
  /** Rings from their home they stay within. */
  homeRings: 5,
} as const;

const HOMES = ['otherShip', 'base', 'dwelling'];

export function lifeRobots_tick(state: GameState): void {
  const T = lifeRobots_TUNING;
  const { seed, tick } = state.header;
  const type = thingTypes_id('otherRobot');
  for (const robot of state.things.values()) {
    if (robot.type !== type || (tick + robot.id) % T.hopTicks !== 0) continue;
    if (robot.holder !== 0 || robot.body !== state.here || robot.health <= 0) continue;
    if (gameRandom_below(100, seed, tick, robot.id, gameRandom_PURPOSE.behavior) >= T.moves) continue;
    const home = lifeRobots_home(state, robot);
    const limit = T.homeRings * T.homeRings * 256; // about one cell squared per 256 (hexGrid_distance2)
    if (home && hexGrid_distance2(state.grid, robot.cell, home.cell) > limit) {
      lifeWalk_step(state, robot, undefined, home.cell, 1);
      continue;
    }
    robot.following = 0;
    const near = hexGrid_ring(state.grid, robot.cell, 1);
    lifeWalk_step(state, robot, undefined, near[gameRandom_below(near.length, seed, tick, robot.id + 7, gameRandom_PURPOSE.behavior)], 1);
  }
}

/** The nearest structure of its group on its planet. */
function lifeRobots_home(state: GameState, robot: GameStateThing): GameStateThing | undefined {
  let best: GameStateThing | undefined;
  let bestDistance = Infinity;
  for (const thing of state.things.values()) {
    if (thing.species !== robot.species || thing.body !== robot.body || !HOMES.includes(thingTypes_get(thing.type).key)) continue;
    const d = hexGrid_distance2(state.grid, robot.cell, thing.cell);
    if (d < bestDistance) {
      best = thing;
      bestDistance = d;
    }
  }
  return best;
}
