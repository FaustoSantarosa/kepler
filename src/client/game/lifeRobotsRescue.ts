// @file The crew's robot answering an emergency flare: it finds a loose tank with oxygen, carries it to whoever fired and puts it down beside them (user 2026-12-26).
//
// It needs a vision sensor, a way to move and a grabber. It takes the nearest tank it sees; seeing none, it goes back to the
// ship, where the spare ones are, and looks round there. Beside someone who cannot move any more, or an NPC mate, it opens
// the tank for them (the usual refill, gameOxygen); a player does that with J. It answers for the crew only.
import { gameAlarm_of } from './gameAlarm';
import { gameCrew_isPlayer } from './gameCrew';
import { gameEvents_KIND } from './gameEvents';
import { gameFlare_caller } from './gameFlare';
import { gameOxygen_start } from './gameOxygen';
import type { GameRobotKitSum } from './gameRobotKit';
import type { GameState, GameStateThing } from './gameState';
import { gameState_SLOT, gameState_event, gameState_inSlot, gameState_setHolder } from './gameState';
import type { LifeMindOption } from './lifeMind';
import { lifeMind_ACTION, lifeMind_hops } from './lifeMind';
import config from './lifeRobots.config.json';
import { lifeRobotsMaterials_inReach } from './lifeRobotsMaterials';
import { lifeWalk_faceToward } from './lifeWalk';
import { thingTypes_get, thingTypes_id } from './thingTypes';

const lifeRobotsRescue_carried = (state: GameState, robot: GameStateThing): GameStateThing | undefined => gameState_inSlot(state, robot.id, gameState_SLOT.left);

/** What it does about a flare now; null when there is none, or nothing it can do. A tank it no longer needs to carry is put down. */
export function lifeRobotsRescue_option(state: GameState, robot: GameStateThing, kit: GameRobotKitSum, home: GameStateThing | undefined): LifeMindOption | null {
  const A = lifeMind_ACTION;
  const { rescue } = config;
  const caller = thingTypes_get(robot.type).key === 'robot' && kit.battery > 0 && kit.moves && kit.grabbing > 0 && kit.kinds.has('light') ? gameFlare_caller(state, robot) : undefined;
  const carried = lifeRobotsRescue_carried(state, robot);
  if (!caller) {
    if (carried) lifeRobotsRescue_down(state, robot, carried);
    return null;
  }
  const score = config.scores.rescue;
  if (carried) return { action: A.bringTank, score, to: caller };
  if (caller.exchange !== 0) return null; // someone is helping already
  const type = thingTypes_id('tank');
  const tanks = [...state.things.values()].filter((t) => t.type === type && t.holder === 0 && t.body === robot.body && t.health > 0 && t.exchange === 0 && t.value >= rescue.leastOxygen);
  const lifeRobotsRescue_by = (tank: GameStateThing): boolean => tank.layer === caller.layer && lifeMind_hops(state, tank.cell, caller.cell) <= 1;
  const there = tanks.find(lifeRobotsRescue_by);
  if (there) return lifeRobotsRescue_helpless(state, caller) ? { action: A.bringTank, score, to: caller } : null; // one lies beside them
  let best: { tank: GameStateThing; hops: number } | undefined;
  for (const tank of tanks) {
    const hops = lifeMind_hops(state, robot.cell, tank.cell);
    if (tank.layer === robot.layer && hops <= rescue.seeRings && (!best || hops < best.hops)) best = { tank, hops };
  }
  if (best) return { action: A.fetchTank, score, to: best.tank };
  return { action: A.searchTank, score, to: home && (home.layer !== robot.layer || lifeMind_hops(state, robot.cell, home.cell) > rescue.searchRings) ? home : undefined };
}

/** Does it, once there. False: it has to walk to `to` (or about, without one). */
export function lifeRobotsRescue_do(state: GameState, robot: GameStateThing, kit: GameRobotKitSum, option: LifeMindOption): boolean {
  const A = lifeMind_ACTION;
  const { action, to } = option;
  if (!to || action === A.searchTank) return false;
  if (action === A.fetchTank) {
    if (!lifeRobotsMaterials_inReach(state, robot, kit, to)) return false;
    robot.facing = lifeWalk_faceToward(state, robot, to.cell);
    gameState_setHolder(state, to, robot.id, gameState_SLOT.left, robot.cell);
    gameState_event(state, gameEvents_KIND.grab, to.id, robot.id);
    return true;
  }
  if (robot.layer !== to.layer || lifeMind_hops(state, robot.cell, to.cell) > 1) return false;
  robot.facing = lifeWalk_faceToward(state, robot, to.cell);
  const carried = lifeRobotsRescue_carried(state, robot);
  if (carried) lifeRobotsRescue_down(state, robot, carried);
  if (lifeRobotsRescue_helpless(state, to)) {
    const type = thingTypes_id('tank');
    const tank = carried ?? [...state.things.values()].find((t) => t.type === type && t.holder === 0 && t.body === to.body && t.layer === to.layer && t.value >= config.rescue.leastOxygen && lifeMind_hops(state, t.cell, to.cell) <= 1);
    if (tank) gameOxygen_start(state, to, tank);
  }
  return true;
}

/** Someone who will not open the tank by themselves: an NPC mate, or a player who cannot move any more. */
const lifeRobotsRescue_helpless = (state: GameState, who: GameStateThing): boolean => gameAlarm_of(state, who) !== '' && (!gameCrew_isPlayer(state, who.id) || !!state.suits.get(who.id)?.immobile || who.asleep === 1);

function lifeRobotsRescue_down(state: GameState, robot: GameStateThing, tank: GameStateThing): void {
  gameState_setHolder(state, tank, 0, 0, robot.cell);
  gameState_event(state, gameEvents_KIND.drop, tank.id, robot.id);
}
