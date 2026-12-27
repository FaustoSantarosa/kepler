// @file The crew ship's capacities, counted in the lights it has (user 2026-12-27, decision 0118): one cyan light holds as much oxygen as one of a tank's five, one yellow light a level of a robot's battery.
//
// How many lights a generated ship has only the renderer knows: the app hands them over with the designs, as the robots'
// kits (gameShipLights_set). A new flight starts with more than any ship holds; the first tick cuts it down (gameShipPower).
import { config_LIGHT } from '../../shared/config';
import { gameShipDevices_works } from './gameShipDevices';
import type { GameState, GameStateThing } from './gameState';
import { thingTypes_get } from './thingTypes';

/** How many of each the crew's ship has. */
export interface GameShipLightsCount {
  thrusters: number;
  oxygen: number;
  battery: number;
  reactor: number;
}

/** More than any ship holds. */
export const gameShipLights_ALL = 1_000_000;

/** With no renderer (tests of other things). */
let count: GameShipLightsCount = { thrusters: 1, oxygen: 10, battery: 6, reactor: 1 };

export function gameShipLights_set(lights: GameShipLightsCount): void {
  count = lights;
}

export function gameShipLights_count(): GameShipLightsCount {
  return count;
}

/** All it holds; loose batteries put more in its battery for a while (gameShipPower). */
export function gameShipLights_full(what: 'oxygen' | 'battery'): number {
  return count[what] * config_LIGHT[what];
}

/** Whether a ship gives air, warmth and shielding: its life support works, and the crew's has oxygen, or battery to make it. */
export function gameShipLights_air(state: GameState, ship: GameStateThing): boolean {
  if (!gameShipDevices_works(ship, 'lifeSupport')) return false;
  return thingTypes_get(ship.type).key !== 'ship' || state.header.shipOxygen > 0 || state.header.shipBattery >= config_LIGHT.battery;
}
