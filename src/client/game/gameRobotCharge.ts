// @file Robots' battery levels (thing.charge): from 0 to the levels of their energy systems; spent by crafting, cutting and repairing, filled near a reactor.
//
// Emergency battery state (user 2026-12-25): at 0 the one thing a robot can do is go back to the ship or a dome and
// charge (lifeMind_ACTION.recharge); its battery lights blink meanwhile (renderRobotCharge). It stays there until full.
// Reactors: a ship's (landed, its reactor device working) and a dome's. An alien robot also charges at its own
// species' dwellings (Claude's default: some species have no ship or dome there). Each level from the crew's ship comes out of
// the ship's battery, so it also charges with a broken reactor while that lasts (gameShipPower). gameRobotCharge_NEW = not set yet: full.
import type { GameState, GameStateThing } from './gameState';
import { gameRobotKit_group } from './gameRobotKit';
import { gameShipPower_feeds, gameShipPower_give } from './gameShipPower';
import { gameDomeSite_is } from './gameDomeSite';
import { gameShipDevices_isShip, gameShipDevices_works } from './gameShipDevices';
import { hexGrid_distance2 } from './hexGrid';
import { lifeMind_ACTION } from './lifeMind';
import { thingTypes_get } from './thingTypes';

/** The charge a robot is made with: full, once its battery is known. */
export const gameRobotCharge_NEW = -1;

export const gameRobotCharge_TUNING = {
  /** How near a reactor it charges, in rings from the structure's middle (a ship or dome covers 2). */
  rings: 4,
  /** Acts (lifeRobots_TUNING.musicSteps steps of the music each) per level: about 5 s. */
  actsPerLevel: 12,
} as const;

/** Once per act: fills a level when due; `max` = its energy systems' levels. */
export function gameRobotCharge_act(state: GameState, robot: GameStateThing, max: number, act: number): void {
  if (robot.charge < 0 || robot.charge > max) robot.charge = max;
  if (robot.charge >= max || act % gameRobotCharge_TUNING.actsPerLevel !== 0 || !gameRobotCharge_atReactor(state, robot)) return;
  robot.charge++;
  const source = gameRobotCharge_nearest(state, robot);
  if (source && thingTypes_get(source.type).key === 'ship') gameShipPower_give(state);
}

/** Out of charge, or on its way back to full: charging is all it wants. */
export function gameRobotCharge_wants(robot: GameStateThing, max: number): boolean {
  if (robot.charge < 0 || robot.charge >= max) return false;
  return robot.charge === 0 || robot.action === lifeMind_ACTION.recharge;
}

export function gameRobotCharge_atReactor(state: GameState, robot: GameStateThing): boolean {
  const reach = (gameRobotCharge_TUNING.rings + 0.5) ** 2 * 256;
  const near = gameRobotCharge_nearest(state, robot);
  return !!near && hexGrid_distance2(state.grid, robot.cell, near.cell) <= reach;
}

/** The ship, dome or dwelling filling its battery now; undefined when full, busy with its laser, or away from a reactor. `max` = its energy systems' levels. */
export function gameRobotCharge_source(state: GameState, robot: GameStateThing, max: number): GameStateThing | undefined {
  if (robot.charge < 0 || robot.charge >= max || robot.craft > 0 || robot.called < 0 || robot.holder !== 0 || robot.health <= 0) return undefined;
  return gameRobotCharge_atReactor(state, robot) ? gameRobotCharge_nearest(state, robot) : undefined;
}

/** The nearest thing on its CB that would charge it. */
export function gameRobotCharge_nearest(state: GameState, robot: GameStateThing): GameStateThing | undefined {
  let best: GameStateThing | undefined;
  let bestDistance = Infinity;
  for (const thing of state.things.values()) {
    if (thing.body !== robot.body || thing.holder !== 0 || thingTypes_get(thing.type).footprint === 0 || !gameRobotCharge_reactor(state, thing, robot)) continue;
    const distance = hexGrid_distance2(state.grid, robot.cell, thing.cell);
    if (distance < bestDistance) [best, bestDistance] = [thing, distance];
  }
  return best;
}

/** Whether this thing has a reactor that charges this robot now. */
export function gameRobotCharge_reactor(state: GameState, thing: GameStateThing, robot: GameStateThing): boolean {
  const key = thingTypes_get(thing.type).key;
  if (key === 'ship') return gameShipPower_feeds(state, thing);
  if (gameShipDevices_isShip(thing)) return gameShipDevices_works(thing, 'reactor');
  return (key === 'base' && !gameDomeSite_is(thing)) || (key === 'dwelling' && thing.species === gameRobotKit_group(robot));
}
