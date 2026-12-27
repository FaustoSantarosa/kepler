// @file The ship's robot as the crew's helper: where it starts, what it takes from players, what it says; and for every robot, what of its ship is broken and what repairing it takes.
//
// LIFE.md §8, §17. Its load goes to its ship first (the crew's, or its own mission's or people's): a broken system
// (gameShipDevices, in repair order) costs one iron, one copper and one battery level, and takes its laser (gameRobotMend).
// It speaks through 'say' events (phrase ids in gameRobot_PHRASE; the UI turns them into bubbles in the player's language).
import type { GameComposition } from './gameComposition';
import { gameComposition_none, gameComposition_of } from './gameComposition';
import { gameCrew_list } from './gameCrew';
import { gameEvents_KIND } from './gameEvents';
import { gameMaterials_id } from './gameMaterials';
import { gameRobotCharge_NEW } from './gameRobotCharge';
import { gameRobotKit_of } from './gameRobotKit';
import { gameRobotLoad_takes, gameRobotLoad_units } from './gameRobotLoad';
import { gameRobotSay_next } from './gameRobotSay';
import { gameShipDevices_firstBroken, gameShipDevices_works } from './gameShipDevices';
import { gameShipFront_side } from './gameShipFront';
import type { GameState, GameStateThing } from './gameState';
import { gameState_SLOT, gameState_event, gameState_setHolder, gameState_spawn } from './gameState';
import { hexGrid_distance2 } from './hexGrid';
import lifeRobots from './lifeRobots.config.json';
import { thingTypes_get, thingTypes_id } from './thingTypes';

/** Phrases (say events, b = phrase, c = a thing type when the phrase names one). Shared by robots and intelligent beings. */
export const gameRobot_PHRASE = {
  needMaterials: 1,
  needBattery: 2,
  thanks: 3,
  repairing: 4,
  shipRepaired: 5,
  offerCraft: 6,
  crafted: 7,
  hungry: 8,
  angry: 9,
  friendly: 10,
  greeting: 11,
  cannotUse: 12,
  /** What its radiation sensor tells on arrival (lifeRobotsSearch); 13–29 are the ship's and other humans'. */
  uraniumHere: 30,
  uraniumNone: 31,
  /** Mending suits (gameRobotSuit). */
  repairingSuit: 32,
  suitRepaired: 33,
  /** It made a weapon, for no reason (lifeRobotsDome). 40 on: what it asks for (gameRobotSay). */
  weapon: 34,
} as const;

export const gameRobot_TUNING = {
  /** Ticks between things it says while the crew is near; how near (rings). */
  sayTicks: 160,
  hearRings: 4,
};

/** One robot next to the ship at the start, at a side of its door: never between the first camera and the door. */
export function gameRobot_place(state: GameState): void {
  const ship = gameRobot_ship(state, state.here);
  if (!ship) return;
  const { cell, facing } = gameShipFront_side(state, ship);
  gameState_spawn(state, thingTypes_id('robot'), cell, { facing, value: 0, charge: gameRobotCharge_NEW });
}

/** Whether the crew's robot takes this from a player over its room: what mends the ship, iron or copper; with no storage, what one is made of too. */
export function gameRobot_wants(state: GameState, robot: GameStateThing, item: GameStateThing): boolean {
  if (thingTypes_get(robot.type).key !== 'robot' || robot.health <= 0 || !gameRobotLoad_takes(state, item)) return false;
  const units = gameComposition_of(state, item);
  const sulfur = gameRobotKit_of(state, robot).stores.length === 0 ? units[gameMaterials_id('sulfur')] : 0;
  return units[gameMaterials_id('iron')] + units[gameMaterials_id('copper')] + sulfur > 0;
}

/** A player hands the robot something (it goes into its storage). */
export function gameRobot_receive(state: GameState, giver: GameStateThing, robot: GameStateThing, item: GameStateThing): void {
  if (!gameRobot_wants(state, robot, item)) {
    gameState_event(state, gameEvents_KIND.say, robot.id, gameRobot_PHRASE.cannotUse, item.type);
    return;
  }
  gameState_setHolder(state, item, robot.id, gameState_SLOT.storage, robot.cell);
  item.bay = 0;
  item.prevOwner = giver.id;
  gameState_event(state, gameEvents_KIND.give, item.id, giver.id, robot.id);
  gameState_event(state, gameEvents_KIND.say, robot.id, gameRobot_PHRASE.thanks, item.type);
}

/** This robot's ship (the crew's, or its own group's) on its CB, landed, when there is something to repair. */
export function gameRobot_broken(state: GameState, robot: GameStateThing): GameStateThing | undefined {
  const ship = gameRobot_ownShip(state, robot);
  return ship && gameShipDevices_firstBroken(ship) !== null ? ship : undefined;
}

/** Materials one repair uses. */
export function gameRobot_mendCost(): GameComposition {
  const units = gameComposition_none();
  units[gameMaterials_id('iron')] = units[gameMaterials_id('copper')] = 1;
  return units;
}

/** Whether it has what a repair needs: a laser, battery and the materials. */
export function gameRobot_canMend(state: GameState, robot: GameStateThing): boolean {
  if (robot.charge < 1 || gameRobotKit_of(state, robot).laser === 0) return false;
  const load = gameRobotLoad_units(state, robot);
  return gameRobot_mendCost().every((n, i) => load[i] >= n);
}

/** Whether it can get to its ship to repair it: it moves, or lies by it. One that fell far off without wheels makes itself some first (gameRobotNext). */
export function gameRobot_getsTo(state: GameState, robot: GameStateThing, ship: GameStateThing): boolean {
  return gameRobotKit_of(state, robot).moves || hexGrid_distance2(state.grid, robot.cell, ship.cell) <= (lifeRobots.chargeRings + 1.5) ** 2 * 256;
}

/** Battery levels it spends on nothing else: one, to repair the reactor that charges it, while its ship's is broken. */
export function gameRobot_reserve(state: GameState, robot: GameStateThing): number {
  const ship = gameRobot_ownShip(state, robot);
  return ship && !gameShipDevices_works(ship, 'reactor') ? 1 : 0;
}

/** What it says while the crew is near. */
export function gameRobot_tick(state: GameState): void {
  const { tick } = state.header;
  const robotType = thingTypes_id('robot');
  for (const robot of state.things.values()) {
    if (robot.type !== robotType || robot.health <= 0 || robot.holder !== 0 || robot.body !== state.here || robot.craft > 0) continue;
    if ((tick + robot.id) % gameRobot_TUNING.sayTicks !== 0 || robot.search > tick || !gameRobot_crewNear(state, robot)) continue;
    const [phrase, about] = gameRobotSay_next(state, robot, Math.floor(tick / gameRobot_TUNING.sayTicks));
    gameState_event(state, gameEvents_KIND.say, robot.id, phrase, about);
  }
}

/** The landed ship on its CB it takes care of. */
function gameRobot_ownShip(state: GameState, robot: GameStateThing): GameStateThing | undefined {
  if (thingTypes_get(robot.type).key === 'robot') return state.header.shipMode === 0 ? gameRobot_ship(state, robot.body) : undefined;
  const type = thingTypes_id('otherShip');
  for (const thing of state.things.values()) if (thing.type === type && thing.body === robot.body && thing.species === robot.species) return thing;
  return undefined;
}

/** The ship, when it is on this planet (body index + 1). */
function gameRobot_ship(state: GameState, body: number): GameStateThing | undefined {
  const shipType = thingTypes_id('ship');
  for (const thing of state.things.values()) if (thing.type === shipType && thing.body === body) return thing;
  return undefined;
}

function gameRobot_crewNear(state: GameState, robot: GameStateThing): boolean {
  const limit = (gameRobot_TUNING.hearRings + 0.5) ** 2 * 256;
  for (const astro of gameCrew_list(state)) {
    if (astro.health > 0 && astro.body === robot.body && hexGrid_distance2(state.grid, astro.cell, robot.cell) <= limit) return true;
  }
  return false;
}
