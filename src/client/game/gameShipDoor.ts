// @file In and out of any landed ship by its door (the crew's, other missions', aliens'): waiting for it to open, the leap down, the climb up, and when it opens and shuts (decision 0065).
//
// The door is the side the ship faces (its model's +z), three cells from its middle. suit.passage counts the ticks of a
// way in or out: > 0 climbing in (aboard already, for everyone else), -1 while still aboard = asked to go out and
// waiting for the door, < 0 in the world = leaping down and then standing still for a moment; suit.doorShip = whose
// door. The ship's own `door` = how far it is open (0 … config_SHIP_DOOR.openTicks). suit.start = 1 from the flight's start until its player first
// moves or turns on the ground: the camera stands in front of the ship until then (renderCameraStart).
import { config_SHIP_DOOR } from '../../shared/config';
import { peerProtocol_KEY } from '../../shared/peerProtocol';
import { gameArrival_out } from './gameArrival';
import { gameCrew_isPlayer, gameCrew_list } from './gameCrew';
import { gameEvents_KIND } from './gameEvents';
import type { GameState, GameStateSuit, GameStateThing } from './gameState';
import { gameState_SLOT, gameState_blocked, gameState_event, gameState_groundAt, gameState_setHolder } from './gameState';
import { gamePlanets_enter } from './gamePlanets';
import { gameShipBond_busy, gameShipBond_tick } from './gameShipBond';
import { gameShipDevices_isShip } from './gameShipDevices';
import { gameShipFollow_near } from './gameShipFollow';
import { gameShipFront_out } from './gameShipFront';
import { gameRobotShip_busy, gameRobotShip_tick } from './gameRobotShip';
import { hexGrid_distance2 } from './hexGrid';
import { thingTypes_get } from './thingTypes';

/** Cells from the ship's middle to where the crew lands (its footprint covers 2). */
const OUT_CELLS = 3;
/** hexGrid_distance2 of one cell. */
const CELL2 = 256;
const START_KEYS = peerProtocol_KEY.forward | peerProtocol_KEY.back | peerProtocol_KEY.left | peerProtocol_KEY.right | peerProtocol_KEY.turnLeft | peerProtocol_KEY.turnRight;

/** On the ground: only the crew's ship ever flies. */
export function gameShipDoor_landed(state: GameState, ship: GameStateThing): boolean {
  return thingTypes_get(ship.type).key !== 'ship' || state.header.shipMode === 0;
}

/** An astronaut climbs into a landed ship: aboard from now on, drawn on its way for suit.passage ticks. */
export function gameShipDoor_board(state: GameState, astro: GameStateThing, ship: GameStateThing): void {
  const suit = state.suits.get(astro.id);
  if (!gameShipDoor_landed(state, ship) || suit?.passage) return;
  const c = config_SHIP_DOOR;
  const cells = Math.ceil(Math.sqrt(hexGrid_distance2(state.grid, astro.cell, gameShipFront_out(state, ship, 0, OUT_CELLS).cell) / CELL2));
  if (suit) Object.assign(suit, { passage: Math.max(cells * c.walkTicks, c.openTicks - ship.door) + c.climbTicks, doorShip: ship.id, start: 0 });
  gameShipDoor_put(state, astro, ship);
  gameState_event(state, gameEvents_KIND.board, astro.id, ship.id);
}

/** Straight into the ship, with no way in to watch (a flight's start). */
export function gameShipDoor_put(state: GameState, astro: GameStateThing, ship: GameStateThing): void {
  gameState_setHolder(state, astro, ship.id, gameState_SLOT.aboard, ship.cell);
  astro.vz = 0;
  const suit = state.suits.get(astro.id);
  if (suit) suit.boarded = state.header.tick;
}

/** At take-off: the NPC mates near enough go along (not in the middle of an exchange of oxygen). */
export function gameShipDoor_along(state: GameState, ship: GameStateThing): void {
  for (const mate of gameCrew_list(state)) {
    if (mate.health > 0 && mate.exchange === 0 && !gameCrew_isPlayer(state, mate.id) && gameShipFollow_near(state, mate, ship)) gameShipDoor_put(state, mate, ship);
  }
}

/** Someone aboard wants out: leaps as soon as the door is open. */
export function gameShipDoor_ask(state: GameState, astro: GameStateThing): void {
  const suit = state.suits.get(astro.id);
  const ship = state.things.get(astro.holder);
  if (suit && ship && gameShipDoor_landed(state, ship) && suit.passage === 0) Object.assign(suit, { passage: -1, doorShip: ship.id });
}

/** Whether anyone is on the way in or out of that ship, robots and aliens too. */
export function gameShipDoor_busy(state: GameState, ship: GameStateThing): boolean {
  for (const suit of state.suits.values()) if (suit.passage !== 0 && suit.doorShip === ship.id) return true;
  return thingTypes_get(ship.type).key === 'ship' && (gameRobotShip_busy(state, ship) || gameShipBond_busy(state, ship));
}

/** The leap: onto the free cell nearest to straight out of the door, facing away from the ship. */
function gameShipDoor_leap(state: GameState, astro: GameStateThing, suit: GameStateSuit, ship: GameStateThing): void {
  let to = gameShipFront_out(state, ship, 0, OUT_CELLS);
  for (let i = 0; i < 24; i++) {
    const place = gameShipFront_out(state, ship, i % 2 ? (i + 1) / 2 : -i / 2, OUT_CELLS);
    if (gameState_blocked(state, 1, place.cell, astro.id)) continue;
    to = place;
    break;
  }
  gameState_setHolder(state, astro, 0, 0, to.cell);
  astro.z = gameState_groundAt(state, 1, to.cell, astro.id);
  astro.facing = to.facing;
  Object.assign(suit, { view: 0, driftX: 0, driftY: 0, walkKeys: 0, ducking: 0, airTicks: 0, passage: -(config_SHIP_DOOR.leapTicks + config_SHIP_DOOR.lockTicks) });
  gameState_event(state, gameEvents_KIND.leave, astro.id, ship.id);
}

/** Once per tick: every ship's door, on planets someone has been to. */
export function gameShipDoor_tick(state: GameState): void {
  for (const suit of state.suits.values()) if (suit.passage !== 0 && !state.things.has(suit.doorShip)) suit.passage = 0; // the ship is gone
  for (const ship of [...state.things.values()].filter(gameShipDevices_isShip)) {
    if (state.worlds.has(ship.body)) gamePlanets_enter(state, ship.body);
    if (state.here === ship.body) gameShipDoor_ship(state, ship);
  }
}

/** One ship, on its planet: ways in and out go on, and the door opens or shuts. */
function gameShipDoor_ship(state: GameState, ship: GameStateThing): void {
  const landed = gameShipDoor_landed(state, ship);
  const near = (config_SHIP_DOOR.nearRings + 0.5) ** 2 * CELL2;
  let wanted = false;
  if (thingTypes_get(ship.type).key === 'ship') {
    wanted = gameRobotShip_tick(state, ship, landed);
    wanted = gameShipBond_tick(state, ship, landed) || wanted;
  } else wanted = gameArrival_out(state, ship);
  for (const astro of gameCrew_list(state)) {
    const suit = state.suits.get(astro.id);
    if (!suit) continue;
    const aboard = astro.holder === ship.id && astro.slot === gameState_SLOT.aboard;
    if (suit.passage !== 0 && suit.doorShip !== ship.id) continue; // at another ship's door
    if (!landed || astro.health <= 0) suit.passage = 0;
    else if (suit.passage > 0) suit.passage--;
    else if (suit.passage < 0 && !aboard) suit.passage++;
    else if (suit.passage < 0 && ship.door >= config_SHIP_DOOR.openTicks) gameShipDoor_leap(state, astro, suit, ship);
    wanted ||= suit.passage !== 0 || (aboard && suit.start === 1)
      || (astro.holder === 0 && astro.body === ship.body && astro.layer === 1 && hexGrid_distance2(state.grid, astro.cell, ship.cell) <= near);
  }
  ship.door = Math.max(0, Math.min(config_SHIP_DOOR.openTicks, ship.door + (landed && wanted ? 1 : -1)));
}

/** The flight's start ends for a player who may act and moves or turns: the camera goes behind them. */
export function gameShipDoor_started(suit: GameStateSuit, keys: number): void {
  if (suit.start === 1 && keys & START_KEYS) suit.start = 0;
}
