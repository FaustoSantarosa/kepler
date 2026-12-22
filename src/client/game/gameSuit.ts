// @file The suit: pack/unpack slots, helmet on/off, eating, giving/taking oxygen, recharging a tank, suit breaking.
import type { GameState, GameStateThing } from './gameState';
import { gameState_SLOT, gameState_at, gameState_event, gameState_inSlot, gameState_setHolder } from './gameState';
import { gameEvents_KIND } from './gameEvents';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import { gameRules_removeThing } from './gameRules';
import { gameShipDevices_isShip, gameShipDevices_works } from './gameShipDevices';
import { gameWorld_FULL } from './gameWorld';
import { hexGrid_closestSlot, hexGrid_ring } from './hexGrid';
import { thingTypes_get } from './thingTypes';
import { gameLiquid_zone } from './gameLiquid';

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

/** Empty hand held: J takes the tank out, K the storage backpack. */
export function gameSuit_unpack(state: GameState, astro: GameStateThing, handSlot: number): void {
  const fromSlot = handSlot === gameState_SLOT.left ? gameState_SLOT.tank : gameState_SLOT.backpack;
  const thing = gameState_inSlot(state, astro.id, fromSlot);
  if (!thing) return;
  gameState_setHolder(state, thing, astro.id, handSlot, astro.cell);
  gameState_event(state, gameEvents_KIND.unpack, thing.id, astro.id);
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
  const inHand = [gameState_SLOT.left, gameState_SLOT.right].map((s) => gameState_inSlot(state, astro.id, s)).find((t) => t && thingTypes_get(t.type).key === 'helmet');
  const front = state.grid.neighbors[astro.cell * 6 + hexGrid_closestSlot(state.grid, astro.cell, astro.facing, astro.parity)];
  const lying = [astro.cell, front]
    .flatMap((cell) => gameState_at(state, astro.layer, cell))
    .map((id) => state.things.get(id))
    .find((t) => t && thingTypes_get(t.type).key === 'helmet');
  const helmet = inHand ?? lying;
  if (helmet) gameSuit_putOnHelmet(state, astro, helmet);
}

export function gameSuit_putOnHelmet(state: GameState, astro: GameStateThing, helmet: GameStateThing): void {
  const suit = state.suits.get(astro.id);
  if (!suit) return;
  gameState_setHolder(state, helmet, astro.id, gameState_SLOT.helmet, astro.cell);
  suit.helmetOn = 1;
  gameState_event(state, gameEvents_KIND.helmetOn, astro.id);
}

/** Eating needs the helmet off. Feeds and heals (or poisons) by the food's type. */
export function gameSuit_eat(state: GameState, astro: GameStateThing, food: GameStateThing): void {
  const suit = state.suits.get(astro.id);
  if (!suit || suit.helmetOn) return;
  const type = thingTypes_get(food.type);
  suit.feeding = Math.min(gameWorld_FULL.feeding, suit.feeding + type.feeding * gameSuit_FEEDING_PER_POINT);
  astro.health = Math.max(0, Math.min(thingTypes_get(astro.type).maxHealth, astro.health + type.healing));
  gameRules_removeThing(state, food.id);
  gameState_event(state, gameEvents_KIND.eat, astro.id, food.type);
}

/** Empty hand on another astronaut: both tanks end level (400 and 100 → 250 each); returns true when this astronaut gave. */
export function gameSuit_transferOxygen(state: GameState, astro: GameStateThing, other: GameStateThing): boolean {
  const mine = gameState_inSlot(state, astro.id, gameState_SLOT.tank);
  const theirs = gameState_inSlot(state, other.id, gameState_SLOT.tank);
  if (!mine || !theirs) return false;
  const give = theirs.value < mine.value;
  const from = give ? mine : theirs;
  const to = give ? theirs : mine;
  const moved = Math.floor((from.value - to.value) / 2);
  if (moved <= 0) return false;
  from.value -= moved;
  to.value += moved;
  gameState_event(state, gameEvents_KIND.oxygenGiven, give ? astro.id : other.id, give ? other.id : astro.id, moved);
  return give;
}

/**
 * Recharges a tank held in the other hand from what is near: an oxygen bubble (used up), the ship (breathable),
 * or an oxygen ambient (a flat amount: ambients have no levels). Returns true when it added any.
 */
export function gameSuit_oxygenNear(state: GameState, astro: GameStateThing, tank: GameStateThing): boolean {
  let add = 0;
  const near = hexGrid_ring(state.grid, astro.cell, 1);
  for (const cell of near) {
    for (const id of gameState_at(state, astro.layer, cell)) {
      const thing = state.things.get(id);
      if (thing && thingTypes_get(thing.type).element === 'oxygen') {
        gameRules_removeThing(state, thing.id);
        add = 1000;
        break;
      }
    }
    if (add) break;
  }
  if (!add && gameSuit_nearBreathableShip(state, astro)) add = 300;
  const zone = gameLiquid_zone(state, astro);
  if (!add && zone.ambient === 'oxygen') add = 100;
  if (!add) return false;
  tank.value = Math.min(gameWorld_FULL.oxygen, tank.value + add);
  return true;
}

/** Inside or right next to a breathable place: a ship while its life support works, the colony's dome at half health or more. */
export function gameSuit_nearBreathableShip(state: GameState, astro: GameStateThing): boolean {
  for (const cell of hexGrid_ring(state.grid, astro.cell, 1)) {
    for (const id of gameState_at(state, astro.layer, cell)) {
      const thing = state.things.get(id);
      if (!thing) continue;
      const type = thingTypes_get(thing.type);
      if (!type.breathable) continue;
      if (gameShipDevices_isShip(thing) ? gameShipDevices_works(thing, 'lifeSupport') : thing.health * 2 >= type.maxHealth) return true;
    }
  }
  return false;
}

/** A hit on an astronaut may break the suit (20% per damage point). */
export function gameSuit_breakChance(state: GameState, astro: GameStateThing, damage: number): void {
  const suit = state.suits.get(astro.id);
  if (!suit || suit.suitBroken || astro.health <= 0) return;
  if (gameRandom_below(100, state.header.seed, state.header.tick, astro.id, gameRandom_PURPOSE.damage) < 20 * damage) {
    suit.suitBroken = 1;
    gameState_event(state, gameEvents_KIND.suitBroken, astro.id);
  }
}
