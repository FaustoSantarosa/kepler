// @file The crew ship's oxygen (user 2026-12-27, decision 0118): it goes at once into the tanks of the astronauts in it, light by light to whoever has least; and each second one light of battery becomes one of oxygen while there is room.
//
// Only while the life support works. In it, or right beside it as its air reaches there (NPC mates cannot get in by
// themselves). Without a helmet they breathe the ship's own, as much as from a tank (gameSurvival).
import { config_LIGHT, config_TICK_RATE_HZ } from '../../shared/config';
import { gameOxygen_tank } from './gameOxygen';
import { gameShipDevices_works } from './gameShipDevices';
import { gameShipLights_full } from './gameShipLights';
import type { GameState, GameStateThing } from './gameState';
import { gameSuit_within } from './gameSuit';
import { gameWorld_FULL } from './gameWorld';

/** Every tick, after the reactor's (gameShipPower). */
export function gameShipAir_tick(state: GameState, ship: GameStateThing): void {
  const h = state.header;
  const one = config_LIGHT;
  const full = gameShipLights_full('oxygen');
  h.shipOxygen = Math.min(full, h.shipOxygen);
  if (!gameShipDevices_works(ship, 'lifeSupport')) return;
  if (h.tick % config_TICK_RATE_HZ === 0 && h.shipBattery >= one.battery && h.shipOxygen + one.oxygen <= full) {
    h.shipBattery -= one.battery;
    h.shipOxygen += one.oxygen;
  }
  if (h.shipOxygen > 0) gameShipAir_share(state, ship);
}

/** To whoever has least first, a light at a time, until all are full or the ship has none left. */
function gameShipAir_share(state: GameState, ship: GameStateThing): void {
  const h = state.header;
  const tanks: GameStateThing[] = [];
  for (const id of state.suits.keys()) {
    const astro = state.things.get(id);
    const tank = astro && astro.health > 0 && gameSuit_within(state, astro, ship) ? gameOxygen_tank(state, astro) : undefined;
    if (tank && tank.health > 0 && tank.value < gameWorld_FULL.oxygen) tanks.push(tank);
  }
  while (h.shipOxygen > 0 && tanks.length > 0) {
    tanks.sort((a, b) => a.value - b.value || a.id - b.id);
    const given = Math.min(config_LIGHT.oxygen, h.shipOxygen, gameWorld_FULL.oxygen - tanks[0].value);
    tanks[0].value += given;
    h.shipOxygen -= given;
    if (tanks[0].value >= gameWorld_FULL.oxygen) tanks.shift();
  }
}

/** One breath of the ship's own air. */
export function gameShipAir_breathe(state: GameState): void {
  state.header.shipOxygen = Math.max(0, state.header.shipOxygen - 1);
}
