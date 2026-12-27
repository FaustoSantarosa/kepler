// @file A robot repairing a ship with its laser, one broken system at a time (gameShipDevices): it aims at the part, burns, and the system works again; the materials and one battery level are paid when it does.
//
// robot.craft = gameRobotMend_IS while it repairs (gameRobotCraft uses 1, gameRobotCut 2), robot.craftTick = the tick it
// started, robot.target = the ship. As while crafting, it stands still and decides nothing else; losing a part ends it
// (gameRobotBreak). A ship that left, or a repair it can no longer pay: it stops, and pays nothing. What to repair and
// its cost: gameRobot. Drawn by renderRobotMend.
import { config_ROBOT_MEND } from '../../shared/config';
import { gameEvents_KIND } from './gameEvents';
import { gameRobot_PHRASE, gameRobot_broken, gameRobot_canMend, gameRobot_mendCost } from './gameRobot';
import { gameRobotLoad_use } from './gameRobotLoad';
import type { GameShipDevicesKey } from './gameShipDevices';
import { gameShipDevices_firstBroken, gameShipDevices_repair } from './gameShipDevices';
import type { GameState, GameStateThing } from './gameState';
import { gameState_event } from './gameState';
import { lifeWalk_faceToward } from './lifeWalk';
import { thingTypes_get } from './thingTypes';

/** robot.craft while repairing. */
export const gameRobotMend_IS = 3;

export function gameRobotMend_start(state: GameState, robot: GameStateThing, ship: GameStateThing): void {
  if (robot.craft !== 0 || !gameRobot_canMend(state, robot)) return;
  robot.facing = lifeWalk_faceToward(state, robot, ship.cell);
  robot.craft = gameRobotMend_IS;
  robot.craftTick = state.header.tick;
  robot.target = ship.id;
  gameRobotMend_say(state, robot, gameRobot_PHRASE.repairing);
}

/** What it is repairing; undefined when it is not, or no longer can. */
export function gameRobotMend_part(state: GameState, robot: GameStateThing): { ship: GameStateThing; part: GameShipDevicesKey } | undefined {
  if (robot.craft !== gameRobotMend_IS) return undefined;
  const ship = gameRobot_broken(state, robot);
  const part = ship && ship.id === robot.target ? gameShipDevices_firstBroken(ship) : null;
  return ship && part ? { ship, part } : undefined;
}

/** Every tick while it repairs. */
export function gameRobotMend_tick(state: GameState, robot: GameStateThing): void {
  const job = gameRobotMend_part(state, robot);
  if (job && state.header.tick - robot.craftTick < config_ROBOT_MEND.aimTicks + config_ROBOT_MEND.burnTicks) return;
  robot.craft = robot.craftTick = robot.target = 0;
  if (!job || !gameRobot_canMend(state, robot)) return;
  gameRobotLoad_use(state, robot, gameRobot_mendCost());
  robot.charge--;
  gameShipDevices_repair(job.ship, job.part);
  if (gameShipDevices_firstBroken(job.ship) === null) gameRobotMend_say(state, robot, gameRobot_PHRASE.shipRepaired);
}

/** Only the crew's robot speaks up by itself (gameTalk). */
function gameRobotMend_say(state: GameState, robot: GameStateThing, phrase: number): void {
  if (thingTypes_get(robot.type).key === 'robot') gameState_event(state, gameEvents_KIND.say, robot.id, phrase);
}
