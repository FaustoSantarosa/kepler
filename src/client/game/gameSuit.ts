// @file The suit: pack/unpack slots, helmet on/off, eating, air beside ships and domes (oxygen: gameOxygen).
import type { GameState, GameStateThing } from './gameState';
import { gameState_SLOT, gameState_at, gameState_event, gameState_inSlot, gameState_setHolder } from './gameState';
import { gameEvents_KIND } from './gameEvents';
import { gameRules_removeThing } from './gameRules';
import { gameShipDevices_isShip, gameShipDevices_works } from './gameShipDevices';
import { gameShipLights_air } from './gameShipLights';
import { gameWorld_FULL } from './gameWorld';
import { hexGrid_ring } from './hexGrid';
import { thingTypes_get } from './thingTypes';
import { gameActions_spareHelmet } from './gameActions';

/** Feeding gained per point of a food's `feeding`. */
export const gameSuit_FEEDING_PER_POINT = 500;

/** The suit slot a packable type goes to. */
export function gameSuit_slotFor(typeKey: string): number {
  if (typeKey === 'tank') return gameState_SLOT.tank;
  if (typeKey === 'backpack') return gameState_SLOT.backpack;
  if (typeKey === 'jetpack') return gameState_SLOT.jetpack;
  if (typeKey === 'helmet') return gameState_SLOT.helmet;
  return 0;
}

/** Puts a held tank/backpack/jetpack in its suit slot. An occupied slot drops its old thing to the ground. */
export function gameSuit_pack(state: GameState, astro: GameStateThing, held: GameStateThing): void {
  const slot = gameSuit_slotFor(thingTypes_get(held.type).key);
  if (!slot) return;
  const old = gameState_inSlot(state, astro.id, slot);
  if (old) {
    gameState_setHolder(state, old, 0, 0, astro.cell);
    gameState_event(state, gameEvents_KIND.drop, old.id, astro.id);
  }
  gameState_setHolder(state, held, astro.id, slot, astro.cell);
  gameState_event(state, gameEvents_KIND.pack, held.id, astro.id);
}

/** Empty J held: takes the oxygen tank off the back into the hand. */
export function gameSuit_unpackTank(state: GameState, astro: GameStateThing): void {
  const tank = gameState_inSlot(state, astro.id, gameState_SLOT.tank);
  if (!tank) return;
  gameState_setHolder(state, tank, astro.id, gameState_SLOT.left, astro.cell);
  gameState_event(state, gameEvents_KIND.unpack, tank.id, astro.id);
}

/** J + K held: helmet off (drops it on the floor), or back on if one is in a hand or lying within reach. */
export function gameSuit_toggleHelmet(state: GameState, astro: GameStateThing): void {
  const suit = state.suits.get(astro.id);
  if (!suit) return;
  const worn = gameState_inSlot(state, astro.id, gameState_SLOT.helmet);
  if (worn && suit.helmetOn) {
    gameState_setHolder(state, worn, 0, 0, astro.cell);
    worn.prevOwner = astro.id;
    suit.helmetOn = 0;
    gameState_event(state, gameEvents_KIND.helmetOff, astro.id);
    return;
  }
  const helmet = gameActions_spareHelmet(state, astro);
  if (helmet) gameSuit_putOnHelmet(state, astro, helmet);
}

export function gameSuit_putOnHelmet(state: GameState, astro: GameStateThing, helmet: GameStateThing): void {
  const suit = state.suits.get(astro.id);
  if (!suit) return;
  gameState_setHolder(state, helmet, astro.id, gameState_SLOT.helmet, astro.cell);
  suit.helmetOn = 1;
  gameState_event(state, gameEvents_KIND.helmetOn, astro.id);
}

/** Eating needs the helmet off. Feeds and heals (or poisons) by the food's type; one bite of either suspicious substance and it knows which color is which. */
export function gameSuit_eat(state: GameState, astro: GameStateThing, food: GameStateThing): void {
  const suit = state.suits.get(astro.id);
  if (!suit || suit.helmetOn) return;
  const type = thingTypes_get(food.type);
  suit.feeding = Math.min(gameWorld_FULL.feeding, suit.feeding + type.feeding * gameSuit_FEEDING_PER_POINT);
  astro.health = Math.max(0, Math.min(thingTypes_get(astro.type).maxHealth, astro.health + type.healing));
  if (type.healing !== 0) suit.tasted = 1;
  gameRules_removeThing(state, food.id);
  gameState_event(state, gameEvents_KIND.eat, astro.id, food.type);
}

/** A place people breathe in: a ship while its life support does its work, a dome at half health or more. */
export function gameSuit_airtight(state: GameState, place: GameStateThing | undefined): boolean {
  if (!place) return false;
  const type = thingTypes_get(place.type);
  if (!type.breathable) return false;
  return gameShipDevices_isShip(place) ? gameShipLights_air(state, place) : place.health * 2 >= type.maxHealth;
}

/** Inside or right beside something with a working reactor: a ship's, or a dome's in fair shape. The suit's battery fills there (gameSurvival). */
export function gameSuit_nearReactor(state: GameState, astro: GameStateThing): boolean {
  const gameSuit_reactor = (place: GameStateThing | undefined) => !!place && (gameShipDevices_isShip(place) ? gameShipDevices_works(place, 'reactor') : thingTypes_get(place.type).key === 'base' && gameSuit_airtight(state, place));
  if (astro.holder !== 0) return astro.slot === gameState_SLOT.aboard && gameSuit_reactor(state.things.get(astro.holder));
  return hexGrid_ring(state.grid, astro.cell, 1).some((cell) => gameState_at(state, astro.layer, cell).some((id) => gameSuit_reactor(state.things.get(id))));
}

/** Inside this place, or right beside it. */
export function gameSuit_within(state: GameState, astro: GameStateThing, place: GameStateThing): boolean {
  if (astro.holder !== 0) return astro.slot === gameState_SLOT.aboard && astro.holder === place.id;
  return astro.body === place.body && place.body === state.here && hexGrid_ring(state.grid, astro.cell, 1).some((cell) => gameState_at(state, astro.layer, cell).includes(place.id));
}

/** Inside or right next to a breathable place; `crews`: the crew's ship counts. */
export function gameSuit_nearBreathableShip(state: GameState, astro: GameStateThing, crews = true): boolean {
  const gameSuit_gives = (place: GameStateThing | undefined) => gameSuit_airtight(state, place) && (crews || thingTypes_get(place?.type ?? 0).key !== 'ship');
  if (astro.holder !== 0) return astro.slot === gameState_SLOT.aboard && gameSuit_gives(state.things.get(astro.holder));
  for (const cell of hexGrid_ring(state.grid, astro.cell, 1)) {
    for (const id of gameState_at(state, astro.layer, cell)) {
      if (gameSuit_gives(state.things.get(id))) return true;
    }
  }
  return false;
}
