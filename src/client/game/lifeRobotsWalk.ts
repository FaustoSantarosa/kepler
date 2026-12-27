// @file How robots walk between the surface and the caves (decision 0066): down through a hole, along the cave the shortest way, and up again by the hole's wall.
//
// On the surface they walk like anyone (lifeWalk_step), which never steps off a hole's rim; here the last cells are taken
// on purpose. They climb down and up the wall in one hop (no fall, no damage). In a cave the way is searched cell by cell:
// caves are small and full of corners, and a place that cannot be reached is known at once.
import { gameCave_LAYER, gameCave_opening } from './gameCave';
import { gameLiquid_lavaAt } from './gameLiquid';
import type { GameState, GameStateThing } from './gameState';
import { gameState_blocked, gameState_groundAt, gameState_moveTo } from './gameState';
import { hexGrid_distance2 } from './hexGrid';
import { lifeMind_hops } from './lifeMind';
import { lifeWalk_canEnter, lifeWalk_faceToward, lifeWalk_hop, lifeWalk_step } from './lifeWalk';
import type { WorldCave } from './worldCave';
import { worldCave_KIND } from './worldCave';

/** How near (hops) a hole must be for a robot to step onto its rim. */
const RIM = 3;
/** How many cells a search over the surface looks at (about 20 cells round). */
const WAY_CELLS = 1500;
/** Within so many hops it looks whether there is a way, over so many cells. */
const SURE_HOPS = 7;
const CAN_CELLS = 400;
/** Each cave system's hole cells, worked out once per world. */
const holes = new WeakMap<WorldCave, Map<number, number[]>>();

export function lifeRobotsWalk_holes(cave: WorldCave): Map<number, number[]> {
  let map = holes.get(cave);
  if (!map) {
    map = new Map();
    for (let c = 0; c < cave.kind.length; c++) if (cave.kind[c] === worldCave_KIND.hole) map.set(cave.system[c], [...(map.get(cave.system[c]) ?? []), c]);
    holes.set(cave, map);
  }
  return map;
}

/** One hop toward a cell on a layer (0 a cave, 1 the surface), through holes when they are not in the same place. */
export function lifeRobotsWalk_to(state: GameState, robot: GameStateThing, cell: number, layer: number): void {
  const cave = state.cave;
  if (robot.layer !== gameCave_LAYER && layer !== gameCave_LAYER) return lifeWalk_step(state, robot, undefined, cell, 1);
  if (!cave) return;
  if (robot.cooldown > 0) {
    robot.cooldown = 0; // was pushed: skips this act, as lifeWalk_step
    return;
  }
  if (robot.layer !== gameCave_LAYER) return lifeRobotsWalk_down(state, robot, cave.system[cell]);
  if (layer !== gameCave_LAYER || cave.system[cell] !== cave.system[robot.cell]) return lifeRobotsWalk_up(state, robot, cell);
  const next = lifeRobotsWalk_path(state, robot, (c) => lifeMind_hops(state, c, cell) <= 1); // beside it is there: a boulder blocks its own cell
  if (next >= 0 && next !== robot.cell) lifeRobotsWalk_hop(state, robot, next);
}

/** Whether a robot can walk in its cave to beside this cell of the same cave. */
export function lifeRobotsWalk_reaches(state: GameState, robot: GameStateThing, cell: number): boolean {
  return lifeRobotsWalk_path(state, robot, (c) => lifeMind_hops(state, c, cell) <= 1) >= 0;
}

/** Whether it can walk on its layer to `near` cells from this one. Far away: taken for granted (a search of the ground round it only). */
export function lifeRobotsWalk_can(state: GameState, robot: GameStateThing, cell: number, near: number): boolean {
  if (lifeMind_hops(state, robot.cell, cell) > SURE_HOPS) return true;
  return lifeRobotsWalk_path(state, robot, (c) => lifeMind_hops(state, c, cell) <= near, CAN_CELLS) >= 0;
}

/** One hop of the shortest way over the surface to beside a cell, round whatever is in between (a search: only when it matters). False: no way within WAY_CELLS. `near`: how close is there. */
export function lifeRobotsWalk_way(state: GameState, robot: GameStateThing, cell: number, layer: number, near = 1): boolean {
  if (robot.layer === gameCave_LAYER || layer === gameCave_LAYER || robot.cooldown > 0) return false;
  const next = lifeRobotsWalk_path(state, robot, (c) => lifeMind_hops(state, c, cell) <= near, WAY_CELLS);
  if (next >= 0 && next !== robot.cell) lifeRobotsWalk_hop(state, robot, next);
  return next >= 0;
}

/** Toward the nearest hole of a cave system, then over its rim and down its wall. */
function lifeRobotsWalk_down(state: GameState, robot: GameStateThing, system: number): void {
  const hole = lifeRobotsWalk_nearest(state, robot.cell, (lifeRobotsWalk_holes(state.cave as WorldCave).get(system) ?? []).filter((c) => lifeRobotsWalk_open(state, c)));
  if (hole < 0) return;
  const near = lifeRobotsWalk_neighbors(state, robot.cell).filter((c) => gameCave_opening(state, c));
  const down = lifeRobotsWalk_nearest(state, hole, near.filter((c) => state.cave?.kind[c] === worldCave_KIND.hole && state.cave.system[c] === system && lifeRobotsWalk_open(state, c)));
  if (down >= 0) return lifeRobotsWalk_climb(state, robot, down, gameCave_LAYER);
  const here = hexGrid_distance2(state.grid, robot.cell, hole);
  // Only onto its own hole's rim: another cave's hole on the way is walked round.
  const rim = lifeMind_hops(state, robot.cell, hole) > RIM ? -1 : lifeRobotsWalk_nearest(state, hole, near.filter((c) => state.cave?.kind[c] !== worldCave_KIND.hole && !gameState_blocked(state, 1, c, robot.id) && hexGrid_distance2(state.grid, c, hole) < here));
  if (rim >= 0) lifeRobotsWalk_hop(state, robot, rim);
  else lifeWalk_step(state, robot, undefined, hole, 1);
}

/** Along the cave to its nearest hole, then up the wall on the side toward `cell`. */
function lifeRobotsWalk_up(state: GameState, robot: GameStateThing, cell: number): void {
  const lifeRobotsWalk_out = (from: number) => (state.cave?.kind[from] !== worldCave_KIND.hole ? [] : lifeRobotsWalk_neighbors(state, from).filter((c) => state.cave?.kind[c] !== worldCave_KIND.hole && !gameState_blocked(state, 1, c, robot.id)));
  const next = lifeRobotsWalk_path(state, robot, (c) => lifeRobotsWalk_out(c).length > 0);
  if (next < 0) return;
  if (next !== robot.cell) lifeRobotsWalk_hop(state, robot, next);
  else lifeRobotsWalk_climb(state, robot, lifeRobotsWalk_nearest(state, cell, lifeRobotsWalk_out(robot.cell)), 1);
}

/** The first cell of the shortest way over its layer to a cell that passes `done` (its own cell: it is there; -1: no way). */
function lifeRobotsWalk_path(state: GameState, robot: GameStateThing, done: (cell: number) => boolean, most = Infinity): number {
  const { first, found } = lifeRobotsWalk_flood(state, robot, done, most);
  return found < 0 ? -1 : (first.get(found) as number);
}

/** Every cell a robot in a cave can walk to now, its own first. */
export function lifeRobotsWalk_reachable(state: GameState, robot: GameStateThing): number[] {
  return [...lifeRobotsWalk_flood(state, robot, () => false).first.keys()];
}

/** Spreads over the cells it may enter, nearest first, until one passes `done`; `first` = the first step toward each. */
function lifeRobotsWalk_flood(state: GameState, robot: GameStateThing, done: (cell: number) => boolean, most = Infinity): { first: Map<number, number>; found: number } {
  const first = new Map<number, number>([[robot.cell, robot.cell]]);
  if (done(robot.cell)) return { first, found: robot.cell };
  const queue = [robot.cell];
  for (let i = 0; i < queue.length && i < most; i++) {
    for (const next of lifeRobotsWalk_neighbors(state, queue[i])) {
      if (first.has(next) || !lifeWalk_canEnter(state, robot, undefined, next)) continue;
      first.set(next, i === 0 ? next : (first.get(queue[i]) as number));
      if (done(next)) return { first, found: next };
      queue.push(next);
    }
  }
  return { first, found: -1 };
}

function lifeRobotsWalk_hop(state: GameState, robot: GameStateThing, next: number): void {
  robot.following = 0;
  robot.facing = lifeWalk_faceToward(state, robot, next);
  lifeWalk_hop(state, robot, undefined, next);
}

/** Over a hole's edge onto the other layer, standing at once. */
function lifeRobotsWalk_climb(state: GameState, robot: GameStateThing, next: number, layer: number): void {
  robot.following = 0;
  robot.facing = lifeWalk_faceToward(state, robot, next);
  gameState_moveTo(state, robot, next, layer);
  robot.z = gameState_groundAt(state, layer, next, robot.id);
  robot.vz = 0;
}

/** A hole's cell a robot may climb down to: free, no lava. */
function lifeRobotsWalk_open(state: GameState, cell: number): boolean {
  return !gameState_blocked(state, gameCave_LAYER, cell, 0) && !gameLiquid_lavaAt(state, gameCave_LAYER, cell);
}

function lifeRobotsWalk_neighbors(state: GameState, cell: number): number[] {
  const { neighbors, neighborCount } = state.grid;
  return Array.from({ length: neighborCount[cell] }, (_, k) => neighbors[cell * 6 + k]);
}

/** The cell of a list nearest to `to` (the first on a tie; -1: an empty list). */
export function lifeRobotsWalk_nearest(state: GameState, to: number, cells: readonly number[]): number {
  let best = -1;
  let bestDistance = Infinity;
  for (const cell of cells) {
    const distance = hexGrid_distance2(state.grid, cell, to);
    if (distance < bestDistance) [best, bestDistance] = [cell, distance];
  }
  return best;
}
