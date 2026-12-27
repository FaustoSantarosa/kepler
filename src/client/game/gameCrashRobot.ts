// @file What the crew's robot lost in the crash (user 2026-12-25): the worse the landing, the more of its parts lie around the ship, on the CB of arrival and never farther than `rings` cells.
//
// Any part may be gone, storages and lasers too, but its main computation system and its last battery. Only parts
// that held no other come off, so each goes back to its own place, in any order. Done at its first tick, not with the rest of the crash (gameCrash): what a robot
// is made of is only known once the app has built the designs (gameRobotKit_set).
import { gameCave_opening } from './gameCave';
import { gameDifficulty_robotKeeps } from './gameDifficulty';
import { gameLiquid_at } from './gameLiquid';
import { gameRandom_PURPOSE, gameRandom_below, gameRandom_range } from './gameRandom';
import { gameRobotCharge_NEW } from './gameRobotCharge';
import type { GameRobotKitHas } from './gameRobotKit';
import { gameRobotKit_group, gameRobotKit_lose, gameRobotKit_of, gameRobotKit_ordered, gameRobotKit_parts, gameRobotKit_place } from './gameRobotKit';
import { gameShip_find } from './gameShip';
import type { GameState, GameStateThing } from './gameState';
import { gameState_blocked, gameState_spawn } from './gameState';
import { hexGrid_ring } from './hexGrid';
import { thingTypes_get, thingTypes_id } from './thingTypes';

export const gameCrashRobot_TUNING = {
  /** The farthest from the ship a lost part may lie, in cells, and the cells around the ship kept clear. */
  rings: 8,
  clear: 2,
  /** Fewest and most parts lost, by the crash's severity (0: landed). */
  lost: [[0, 0], [0, 2], [1, 4], [2, 6]],
} as const;

/** Once, at the crew robot's first tick with its parts known; it starts with the battery it has left full. */
export function gameCrashRobot_arrive(state: GameState, robot: GameStateThing): void {
  if (robot.charge !== gameRobotCharge_NEW || thingTypes_get(robot.type).key !== 'robot') return;
  const { battery, computing } = gameRobotKit_of(state, robot);
  if (computing === 0) return;
  const ship = gameShip_find(state);
  const [least, most] = gameCrashRobot_TUNING.lost[state.header.crashSeverity] ?? [0, 0];
  if (ship && most > 0) {
    const cells = gameCrashRobot_cells(state, ship);
    const count = gameRandom_range(least, most, state.header.seed, 3, 0, gameRandom_PURPOSE.crash);
    const ends = gameRobotKit_ordered(state, robot).slice(1).filter((part) => part.bare && !part.thing);
    for (let i = 1; i <= count && ends.length > 0 && cells.length > 0; i++) gameCrashRobot_part(state, robot, ends, cells, i);
  }
  robot.charge = Math.min(battery, gameRobotKit_of(state, robot).battery);
}

/** Dry, free cells near the ship. */
function gameCrashRobot_cells(state: GameState, ship: GameStateThing): number[] {
  const { rings, clear } = gameCrashRobot_TUNING;
  const near = new Set(hexGrid_ring(state.grid, ship.cell, clear));
  return hexGrid_ring(state.grid, ship.cell, rings).filter((cell) => !near.has(cell) && !gameState_blocked(state, 1, cell, 0) && !gameCave_opening(state, cell) && !gameLiquid_at(state, 1, cell));
}

/** The `i`-th part lost, one of `ends`, onto one of `cells`; none if it is its last battery, one the difficulty promises it (gameDifficulty_robotKeeps), or it could not be put back on. */
function gameCrashRobot_part(state: GameState, robot: GameStateThing, ends: GameRobotKitHas[], cells: number[], i: number): void {
  const gameCrashRobot_roll = (n: number, salt: number) => gameRandom_below(n, state.header.seed, 3, i * 10 + salt, gameRandom_PURPOSE.crash);
  const [{ ref, kind }] = ends.splice(gameCrashRobot_roll(ends.length, 0), 1);
  if (kind === 'battery' && gameRobotKit_parts(state, robot).filter((part) => part.kind === 'battery').length < 2) return;
  const { difficulty } = state.header;
  const { lostLow, lostHigh } = robot;
  gameRobotKit_lose(robot, ref);
  if (!gameDifficulty_robotKeeps(difficulty, gameRobotKit_of(state, robot)) || gameRobotKit_place(state, robot, gameRobotKit_group(robot), ref) !== ref + 1) {
    Object.assign(robot, { lostLow, lostHigh });
    return;
  }
  const [cell] = cells.splice(gameCrashRobot_roll(cells.length, 1), 1);
  gameState_spawn(state, thingTypes_id('robotPart'), cell, { species: gameRobotKit_group(robot), value: ref, facing: gameCrashRobot_roll(24, 2) });
}
