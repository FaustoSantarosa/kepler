// @file The crew's robots and its ship: called by a player in it they come and float in by the door (decision 0099); near it they follow a player in uncalled, go along at take-off, and float out a while after a landing (gameShipFollow, decisions 0066, 0104).
//
// robot.called: 1 = on its way to the landed ship (lifeRobots walks it there); below 0 = the ticks left of its way through
// the door, in when the ship holds it, out when it stands in the world. A player inside sets it to 1 for robots near. Too far at take-off, in a cave, or in the middle
// of a craft, it stays behind. Aboard it is held by the ship like the crew (gameState_SLOT.aboard), so it travels with it
// (gameTravel) and is not drawn; it does nothing meanwhile. With no player left in the landed ship, a call is off and
// robots in it come out again.
import { config_SHIP_DOOR } from '../../shared/config';
import { gameCave_opening } from './gameCave';
import { gameEvents_KIND } from './gameEvents';
import { gameRobotKit_of } from './gameRobotKit';
import { gameShipFollow_in, gameShipFollow_near, gameShipFollow_out } from './gameShipFollow';
import type { GameState, GameStateThing } from './gameState';
import { gameState_SLOT, gameState_blocked, gameState_event, gameState_setHolder } from './gameState';
import { gameWorld_underSea } from './gameWorld';
import { hexGrid_distance2, hexGrid_ring } from './hexGrid';
import config from './lifeRobots.config.json';
import { thingTypes_id } from './thingTypes';

/** The crew's robots, alive. */
function gameRobotShip_robots(state: GameState): GameStateThing[] {
  const type = thingTypes_id('robot');
  return [...state.things.values()].filter((t) => t.type === type && t.health > 0);
}

function gameRobotShip_within(state: GameState, robot: GameStateThing, ship: GameStateThing, rings: number): boolean {
  return robot.layer === 1 && hexGrid_distance2(state.grid, robot.cell, ship.cell) <= (rings + 0.5) ** 2 * 256;
}

/** Near enough to float in from where it stands. */
export function gameRobotShip_atDoor(state: GameState, robot: GameStateThing, ship: GameStateThing): boolean {
  return gameRobotShip_within(state, robot, ship, config.ship.enterRings);
}

/** The robots a call from the ship would bring: on its CB, not called yet, able to come. */
function gameRobotShip_callable(state: GameState, ship: GameStateThing): GameStateThing[] {
  return gameRobotShip_robots(state).filter((robot) => {
    if (robot.holder !== 0 || robot.body !== ship.body || robot.called !== 0) return false;
    const kit = gameRobotKit_of(state, robot);
    return kit.battery > 0 && (kit.moves || gameRobotShip_atDoor(state, robot, ship));
  });
}

/** What J does for a player in the landed ship: '' nobody to call, 'one' the crew's only robot, 'many' when it has more. */
export function gameRobotShip_offers(state: GameState, ship: GameStateThing): '' | 'one' | 'many' {
  if (gameRobotShip_callable(state, ship).length === 0) return '';
  return gameRobotShip_robots(state).length > 1 ? 'many' : 'one';
}

export function gameRobotShip_call(state: GameState, ship: GameStateThing): void {
  const robots = gameRobotShip_callable(state, ship);
  for (const robot of robots) {
    robot.called = 1;
    robot.following = 0;
  }
  if (robots.length > 0) state.header.shipLanded = -1; // wanted aboard: nobody jumps down until the next landing
}

/** A called robot beside the ship goes in: aboard from now on, drawn on its way once the door is open. */
export function gameRobotShip_enter(state: GameState, robot: GameStateThing, ship: GameStateThing): void {
  const c = config_SHIP_DOOR;
  gameState_setHolder(state, robot, ship.id, gameState_SLOT.aboard, ship.cell);
  robot.called = -(c.openTicks - ship.door + c.hoverTicks);
  robot.following = robot.goal = 0;
  gameState_event(state, gameEvents_KIND.board, robot.id, ship.id);
}

/** Whether a robot is in the ship's door. */
export function gameRobotShip_busy(state: GameState, ship: GameStateThing): boolean {
  return gameRobotShip_robots(state).some((robot) => robot.called < 0 && robot.body === ship.body);
}

/** Once per tick, on the crew ship's CB: ways through the door go on, robots near follow a player in, and come out when it is time (gameShipFollow). Returns whether any needs the door open. */
export function gameRobotShip_tick(state: GameState, ship: GameStateThing, landed: boolean): boolean {
  const goIn = gameShipFollow_in(state, ship);
  const goOut = gameShipFollow_out(state, ship);
  let wanted = false;
  for (const robot of gameRobotShip_robots(state)) {
    const inside = robot.holder === ship.id;
    if (!landed || robot.body !== ship.body) robot.called = 0;
    else if (robot.called < 0) robot.called++;
    else if (robot.called > 0 && !goIn) robot.called = 0;
    else if (robot.called === 0 && goIn && gameShipFollow_near(state, robot, ship) && gameRobotKit_of(state, robot).battery > 0) robot.called = 1;
    else if (inside && goOut && ship.door >= config_SHIP_DOOR.openTicks) gameRobotShip_out(state, robot, ship);
    wanted ||= landed && (robot.called < 0 || (inside && goOut) || (robot.called > 0 && gameRobotShip_within(state, robot, ship, config_SHIP_DOOR.nearRings)));
  }
  return wanted;
}

/** Out by the door, onto a cell beside the ship. */
function gameRobotShip_out(state: GameState, robot: GameStateThing, ship: GameStateThing): void {
  if (!gameRobotShip_put(state, robot, ship)) return;
  robot.called = -config_SHIP_DOOR.hoverTicks;
  gameState_event(state, gameEvents_KIND.leave, robot.id, ship.id);
}

/** Onto the third ring round the ship, on dry ground when there is some; `beside`: as near to that cell as it can. False: no room, it stays aboard. */
export function gameRobotShip_put(state: GameState, robot: GameStateThing, ship: GameStateThing, beside = -1): boolean {
  const inner = new Set(hexGrid_ring(state.grid, ship.cell, 2));
  const free = hexGrid_ring(state.grid, ship.cell, 4).filter((c) => !inner.has(c) && !gameState_blocked(state, 1, c, 0) && !gameCave_opening(state, c));
  if (beside >= 0) {
    const far = new Map(free.map((c) => [c, hexGrid_distance2(state.grid, c, beside)]));
    free.sort((a, b) => far.get(a)! - far.get(b)! || a - b);
  }
  const cell = free.find((c) => !gameWorld_underSea(state, c)) ?? free[0];
  if (cell === undefined) return false;
  gameState_setHolder(state, robot, 0, 0, cell);
  robot.following = robot.goal = 0;
  return true;
}

/** At take-off: the crew's robots near enough go aboard. */
export function gameRobotShip_board(state: GameState, ship: GameStateThing): void {
  for (const robot of gameRobotShip_robots(state)) {
    robot.called = 0;
    if (robot.craft === 0 && gameShipFollow_near(state, robot, ship)) gameState_setHolder(state, robot, ship.id, gameState_SLOT.aboard, ship.cell);
  }
}
