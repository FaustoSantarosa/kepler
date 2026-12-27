// @file The next build a robot has planned, always one (user 2026-12-27, decision 0110): its ship's first broken system; else, the crew's robot, a broken instrument of a suit; else the part it would make next; and the materials it takes, those it has and those it lacks.
//
// The materials it goes for first (lifeRobotsMaterials_needs) and what its comm bar shows (appHudView).
import type { GameComposition } from './gameComposition';
import { gameComposition_add, gameComposition_part } from './gameComposition';
import { gameRobot_broken, gameRobot_getsTo, gameRobot_mendCost } from './gameRobot';
import type { GameRobotKitKind } from './gameRobotKit';
import { gameRobotLoad_units } from './gameRobotLoad';
import { gameRobotRecipes_cost, gameRobotRecipes_next } from './gameRobotRecipes';
import { gameRobotSuit_cost, gameRobotSuit_patient } from './gameRobotSuit';
import type { GameShipDevicesKey } from './gameShipDevices';
import { gameShipDevices_firstBroken } from './gameShipDevices';
import type { GameState, GameStateThing } from './gameState';

export interface GameRobotNext {
  /** What it will build: a system of its ship, an instrument of a suit, or a part of its own. */
  build: GameShipDevicesKey | GameRobotKitKind | 'suit';
  /** All it takes, and what of it is still missing (units of each material). */
  cost: GameComposition;
  missing: GameComposition;
}

/** Null only for a robot whose parts are not known (no renderer). */
export function gameRobotNext_of(state: GameState, robot: GameStateThing): GameRobotNext | null {
  const load = gameRobotLoad_units(state, robot);
  const ship = gameRobot_broken(state, robot);
  const device = ship && gameRobot_getsTo(state, robot, ship) ? gameShipDevices_firstBroken(ship) : null;
  if (device) return gameRobotNext_lacking(device, gameRobot_mendCost(), load);
  if (gameRobotSuit_patient(state, robot)) return gameRobotNext_lacking('suit', gameRobotSuit_cost(), load);
  const next = gameRobotRecipes_next(state, robot);
  if (!next) return null;
  // The part it takes apart for it gives its materials back.
  const has = next.from && next.kind !== 'computation' ? gameComposition_add(load, gameComposition_part(next.from)) : load;
  return gameRobotNext_lacking(next.kind, gameRobotRecipes_cost(next.kind, next.level), has);
}

function gameRobotNext_lacking(build: GameRobotNext['build'], cost: GameComposition, has: GameComposition): GameRobotNext {
  return { build, cost, missing: cost.map((n, i) => Math.max(0, n - has[i])) };
}
