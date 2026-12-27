// @file Test flag ?infinite (header.infinite): every half second, everything of the crew that can be full is filled.
//
// Crew astronauts: health, food, sleep, suit battery, a broken suit repaired; every thing they hold or wear back to full health,
// oxygen tanks and jetpacks full. The crew ship: every system repaired, fuel and warp battery. Runs on the host like every rule; the host's flag counts for the whole crew.
import type { GameState } from './gameState';
import { gameCrew_list } from './gameCrew';
import { gameShip_find } from './gameShip';
import { gameShipDevices_KEYS, gameShipDevices_repair } from './gameShipDevices';
import { gameShipLights_full } from './gameShipLights';
import { gameShipPower_TUNING } from './gameShipPower';
import { gameWorld_FULL } from './gameWorld';
import { thingTypes_get } from './thingTypes';

/** Refill every this many ticks (10 = half a second). */
const EVERY = 10;

export function gameInfinite_tick(state: GameState): void {
  const h = state.header;
  if (!h.infinite || h.tick % EVERY !== 0) return;
  const crew = new Set<number>();
  for (const astro of gameCrew_list(state)) {
    if (astro.health <= 0) continue; // the dead stay dead
    crew.add(astro.id);
    astro.health = thingTypes_get(astro.type).maxHealth;
    astro.tired = astro.asleep = 0;
    const suit = state.suits.get(astro.id);
    if (!suit) continue;
    suit.feeding = gameWorld_FULL.feeding;
    suit.battery = gameWorld_FULL.battery;
    suit.immobile = 0;
  }
  for (const thing of state.things.values()) {
    if (!crew.has(thing.holder)) continue;
    const key = thingTypes_get(thing.type).key;
    thing.health = thingTypes_get(thing.type).maxHealth;
    if (key === 'tank') thing.value = gameWorld_FULL.oxygen;
    if (key === 'jetpack') thing.value = gameWorld_FULL.fuel;
  }
  const ship = gameShip_find(state);
  if (ship) {
    for (const key of gameShipDevices_KEYS) gameShipDevices_repair(ship, key);
  }
  h.shipFuel = gameShipPower_TUNING.fuel;
  if (h.shipWarp === 0) h.shipBattery = Math.max(h.shipBattery, gameShipLights_full('battery'));
  h.shipOxygen = gameShipLights_full('oxygen');
}
