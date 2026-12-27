// @file When the crew's robots and NPC mates get into the crew ship and out of it again: they follow the players (user 2026-12-27, decision 0104).
//
// They never get in with no player inside. With one inside, those within `joinRings` cells of the hull come in too, before all
// else; farther away they ignore it. After a landing they wait `landedTicks` and jump down, and do not climb back in because the
// same player is still sitting there: only a player who got in since that landing, or a call (J), brings them in.
// header.shipLanded = the tick of the last landing; 0 = none yet (they wait inside for the players at the flight's start);
// -1 = a player called the robots since: whoever is inside stays. Numbers: lifeNpc.config.json `ship` (NPC lab).
import type { GameState, GameStateThing } from './gameState';
import { gameState_SLOT } from './gameState';
import { hexGrid_distance2 } from './hexGrid';
import config from './lifeNpc.config.json';
import { thingTypes_get } from './thingTypes';

const TUNING = config.ship;

/** The ticks at which the players in that ship got in; those already on their way out do not count. */
function gameShipFollow_boarded(state: GameState, ship: GameStateThing): number[] {
  const ticks: number[] = [];
  for (const player of state.players.values()) {
    const astro = state.things.get(player.thingId);
    const suit = state.suits.get(player.thingId);
    if (astro && suit && astro.holder === ship.id && astro.slot === gameState_SLOT.aboard && astro.health > 0 && suit.passage >= 0) ticks.push(suit.boarded);
  }
  return ticks;
}

/** Whether robots and mates belong in the landed ship now: a player is in it, and got in (or called) since it landed. */
export function gameShipFollow_in(state: GameState, ship: GameStateThing): boolean {
  return state.header.shipMode === 0 && gameShipFollow_boarded(state, ship).some((tick) => tick > state.header.shipLanded);
}

/** Whether those inside get out now: no player is left in the landed ship, or it landed a while ago. */
export function gameShipFollow_out(state: GameState, ship: GameStateThing): boolean {
  const { shipMode, shipLanded, tick } = state.header;
  if (shipMode !== 0 || gameShipFollow_in(state, ship)) return false;
  return gameShipFollow_boarded(state, ship).length === 0 || (shipLanded > 0 && tick - shipLanded >= TUNING.landedTicks);
}

/** On the ground near enough to the ship to care that a player is in it, or to go along when it takes off. */
export function gameShipFollow_near(state: GameState, thing: GameStateThing, ship: GameStateThing, cells = TUNING.joinRings): boolean {
  const rings = thingTypes_get(ship.type).footprint + cells;
  return thing.holder === 0 && thing.body === ship.body && thing.layer === 1 && hexGrid_distance2(state.grid, thing.cell, ship.cell) <= (rings + 0.5) ** 2 * 256;
}
