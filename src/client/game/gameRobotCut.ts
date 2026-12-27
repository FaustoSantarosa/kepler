// @file A robot cutting a rock too big to load (a boulder, a menhir) with its laser: it aims, burns, and the rock breaks; one battery level, paid when it does.
//
// robot.craft = gameRobotCut_IS while it cuts (gameRobotCraft uses 1), robot.craftTick = the tick it started,
// robot.target = the rock. As while crafting, it stands still and decides nothing else; losing a part ends it
// (gameRobotBreak). A rock gone or out of the laser's reach meanwhile: it stops, and pays nothing. Drawn by renderRobotCut.
import { config_ROBOT_CUT } from '../../shared/config';
import { gameRobot_reserve } from './gameRobot';
import { gameRobotKit_of } from './gameRobotKit';
import { gameRules_damage } from './gameRules';
import type { GameState, GameStateThing } from './gameState';
import { lifeRobotsMaterials_inReach } from './lifeRobotsMaterials';
import { lifeWalk_faceToward } from './lifeWalk';

/** robot.craft while cutting. */
export const gameRobotCut_IS = 2;

export function gameRobotCut_start(state: GameState, robot: GameStateThing, rock: GameStateThing): void {
  if (robot.craft !== 0 || robot.charge - gameRobot_reserve(state, robot) < 1) return;
  robot.facing = lifeWalk_faceToward(state, robot, rock.cell);
  robot.craft = gameRobotCut_IS;
  robot.craftTick = state.header.tick;
  robot.target = rock.id;
}

/** The rock it is cutting; undefined when it is gone or out of reach. */
export function gameRobotCut_rock(state: GameState, robot: GameStateThing): GameStateThing | undefined {
  const rock = robot.craft === gameRobotCut_IS ? state.things.get(robot.target) : undefined;
  if (!rock || rock.health <= 0 || rock.holder !== 0 || rock.body !== robot.body || rock.layer !== robot.layer) return undefined;
  const kit = gameRobotKit_of(state, robot);
  return lifeRobotsMaterials_inReach(state, robot, kit, rock, kit.laser) ? rock : undefined;
}

/** Every tick while it cuts. */
export function gameRobotCut_tick(state: GameState, robot: GameStateThing): void {
  const rock = gameRobotCut_rock(state, robot);
  if (rock && state.header.tick - robot.craftTick < config_ROBOT_CUT.aimTicks + config_ROBOT_CUT.burnTicks) return;
  robot.craft = robot.craftTick = robot.target = 0;
  if (!rock || robot.charge < 1) return;
  robot.charge--;
  gameRules_damage(state, rock, rock.health, robot.id);
}
