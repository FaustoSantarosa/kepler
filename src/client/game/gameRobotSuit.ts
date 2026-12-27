// @file The crew's robot mending a suit's broken instruments with its laser, on the astronaut, one at a time (gameSuitBroken): only once its ship has nothing broken; each takes one unit of copper, and no battery level.
//
// robot.craft = gameSuitBroken_MENDING meanwhile, robot.craftTick = the tick it started, robot.target = the astronaut, who
// is held on their cell until it ends: no walking, jumping, pushing or boarding, but hands and turning are free. As long as
// a ship's repair (config_ROBOT_MEND). It stops, paying nothing, when the astronaut is hurt, short of air, gone or has
// taken off what it was mending; losing a part ends it too (gameRobotBreak). When: lifeRobots. Drawn by renderRobotMend.
import { config_ROBOT_MEND } from '../../shared/config';
import { gameAlarm_of } from './gameAlarm';
import type { GameComposition } from './gameComposition';
import { gameComposition_none } from './gameComposition';
import { gameCrew_isPlayer, gameCrew_list } from './gameCrew';
import { gameEvents_KIND } from './gameEvents';
import { gameMaterials_id } from './gameMaterials';
import { gameMove_grounded } from './gameMove';
import { gameRobot_PHRASE, gameRobot_broken } from './gameRobot';
import { gameRobotKit_of } from './gameRobotKit';
import { gameRobotLoad_units, gameRobotLoad_use } from './gameRobotLoad';
import type { GameState, GameStateThing } from './gameState';
import { gameState_event } from './gameState';
import type { GameSuitBrokenKey } from './gameSuitBroken';
import { gameSuitBroken_MENDING, gameSuitBroken_mend, gameSuitBroken_of } from './gameSuitBroken';
import { lifeMind_hops } from './lifeMind';
import { lifeWalk_faceToward } from './lifeWalk';
import { thingTypes_get } from './thingTypes';

/** Materials one instrument takes. */
export function gameRobotSuit_cost(): GameComposition {
  const units = gameComposition_none();
  units[gameMaterials_id('copper')] = 1;
  return units;
}

/** Someone of the crew outside, on its CB, whose suit it could mend; never while its ship is broken. Players first, then the nearest. */
export function gameRobotSuit_patient(state: GameState, robot: GameStateThing): GameStateThing | undefined {
  if (thingTypes_get(robot.type).key !== 'robot' || gameRobot_broken(state, robot)) return undefined;
  let best: GameStateThing | undefined;
  let bestRank = Infinity;
  for (const astro of gameCrew_list(state)) {
    if (!gameRobotSuit_reachable(state, robot, astro) || gameSuitBroken_of(state, astro).length === 0) continue;
    const rank = lifeMind_hops(state, robot.cell, astro.cell) + (gameCrew_isPlayer(state, astro.id) ? 0 : 10000) + (astro.layer === robot.layer ? 0 : 1000);
    if (rank < bestRank) [best, bestRank] = [astro, rank];
  }
  return best;
}

/** Outside, well, and not on the way in or out of a ship. */
function gameRobotSuit_reachable(state: GameState, robot: GameStateThing, astro: GameStateThing): boolean {
  return astro.holder === 0 && astro.body === robot.body && astro.health > 0 && astro.exchange === 0 && !state.suits.get(astro.id)?.passage && gameAlarm_of(state, astro) === '';
}

/** Whether it has what one takes: a laser, some battery and the copper. */
export function gameRobotSuit_can(state: GameState, robot: GameStateThing): boolean {
  if (robot.charge < 1 || gameRobotKit_of(state, robot).laser === 0) return false;
  const load = gameRobotLoad_units(state, robot);
  return gameRobotSuit_cost().every((n, i) => load[i] >= n);
}

/** From now on the astronaut is held. In the air, or still pushed: it waits for them to stand. */
export function gameRobotSuit_start(state: GameState, robot: GameStateThing, astro: GameStateThing): void {
  if (robot.craft !== 0 || !gameRobotSuit_can(state, robot) || !gameMove_grounded(state, astro) || astro.push !== 0) return;
  robot.facing = lifeWalk_faceToward(state, robot, astro.cell);
  robot.craft = gameSuitBroken_MENDING;
  robot.craftTick = state.header.tick;
  robot.target = astro.id;
  gameState_event(state, gameEvents_KIND.say, robot.id, gameRobot_PHRASE.repairingSuit);
}

/** Whose suit it is mending, and what of it; undefined when it is not, or no longer can. */
export function gameRobotSuit_part(state: GameState, robot: GameStateThing): { astro: GameStateThing; part: GameSuitBrokenKey } | undefined {
  const astro = robot.craft === gameSuitBroken_MENDING ? state.things.get(robot.target) : undefined;
  if (!astro || astro.layer !== robot.layer || !gameRobotSuit_reachable(state, robot, astro)) return undefined;
  const [part] = gameSuitBroken_of(state, astro);
  return part && { astro, part };
}

/** Every tick while it mends. */
export function gameRobotSuit_tick(state: GameState, robot: GameStateThing): void {
  const job = gameRobotSuit_part(state, robot);
  if (job && state.header.tick - robot.craftTick < config_ROBOT_MEND.aimTicks + config_ROBOT_MEND.burnTicks) return;
  robot.craft = robot.craftTick = robot.target = 0;
  if (!job || !gameRobotSuit_can(state, robot)) return;
  gameRobotLoad_use(state, robot, gameRobotSuit_cost());
  gameSuitBroken_mend(state, job.astro, job.part);
  if (gameSuitBroken_of(state, job.astro).length === 0) gameState_event(state, gameEvents_KIND.say, robot.id, gameRobot_PHRASE.suitRepaired);
}
