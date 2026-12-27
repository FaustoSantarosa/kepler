// @file What the crew's ship runs on: fuel, the gas it gathers from the air of the CB it stands on (as jetpacks do), and its battery, filled fast by a working reactor or by a loose battery, which also charges the robots beside it.
//
// The numbers live in the header (shipFuel, shipBattery). Fuel: thrust, turns and take-offs (gameShipFlight, gameShip).
// The tank lasts the same whatever the ship: it has two lights per thruster, and burns more the more it has (user 2026-12-27).
// Battery, in lights (gameShipLights): the life support's oxygen (gameShipAir), the warp (gameShipWarp) and a robot's levels (gameRobotCharge), also with a broken reactor while it lasts.
import { config_JETPACK, config_LIGHT, config_TICK_RATE_HZ } from '../../shared/config';
import { gameCave_zone } from './gameCave';
import { gameEvents_KIND } from './gameEvents';
import { gameRules_removeThing } from './gameRules';
import { gameShipDevices_works } from './gameShipDevices';
import { gameShipAir_tick } from './gameShipAir';
import { gameShipLights_ALL, gameShipLights_full } from './gameShipLights';
import type { GameState, GameStateThing } from './gameState';
import { gameState_event } from './gameState';
import { thingTypes_get } from './thingTypes';

export const gameShipPower_TUNING = {
  /** The full tank (ticks of thrust). */
  fuel: 4000,
  /** Battery a working reactor gives per tick: four lights a second, four times what the life support can use up. */
  reactorPerTick: (config_LIGHT.battery * 4) / config_TICK_RATE_HZ,
  /** Battery one loose battery gives: five lights (user 2026-12-27), also over what the ship holds. */
  looseBattery: config_LIGHT.battery * 5,
  /** Battery one level of a robot takes: a light for a light. */
  robotLevel: config_LIGHT.battery,
} as const;

/** Said by the ship's computer (gameShip_PHRASE goes on from here). */
const CHARGED = 18;

/** What a tank of `full` gains this tick from `ambient`, where it fills in the jetpacks' time (`percent` = how fast against that). Steps spread by the tick count: exact, and the same on every peer. */
export function gameShipPower_gas(state: GameState, full: number, ambient: string, percent = 100): number {
  const ticks = Math.floor(((config_JETPACK.refillSeconds[ambient] ?? 0) * config_TICK_RATE_HZ * 100) / Math.max(1, percent));
  if (ticks <= 0) return 0;
  const n = state.header.tick % ticks;
  return Math.floor((full * (n + 1)) / ticks) - Math.floor((full * n) / ticks);
}

/** Every tick: the battery fills; standing on a CB (the entered one), the tank too. Its air counts also where the ship stands under a sea. */
export function gameShipPower_tick(state: GameState, ship: GameStateThing): void {
  const h = state.header;
  const T = gameShipPower_TUNING;
  const full = gameShipLights_full('battery');
  if (h.shipBattery >= gameShipLights_ALL) h.shipBattery = full; // a new flight's has no measure yet
  if (h.shipWarp === 0 && h.shipBattery < full && gameShipDevices_works(ship, 'reactor')) h.shipBattery = Math.min(full, h.shipBattery + T.reactorPerTick);
  gameShipAir_tick(state, ship);
  if (h.shipMode === 0 && h.shipFuel < T.fuel) h.shipFuel = Math.min(T.fuel, h.shipFuel + gameShipPower_gas(state, T.fuel, gameCave_zone(state, ship).ambient));
}

/** Whether a loose battery held beside this thing would charge it: only the crew's ship, landed. Also when full: what goes over it stays until used, and nothing else fills it that far. */
export function gameShipPower_takes(state: GameState, thing: GameStateThing): boolean {
  return thingTypes_get(thing.type).key === 'ship' && state.header.shipMode === 0;
}

/** Its battery holds all it can by itself, or more. */
export function gameShipPower_isFull(state: GameState): boolean {
  return state.header.shipBattery >= gameShipLights_full('battery');
}

/** A loose battery is used up and charges the ship. */
export function gameShipPower_charge(state: GameState, battery: GameStateThing, ship: GameStateThing): void {
  if (!gameShipPower_takes(state, ship)) return;
  state.header.shipBattery += gameShipPower_TUNING.looseBattery;
  gameRules_removeThing(state, battery.id);
  gameState_event(state, gameEvents_KIND.say, ship.id, CHARGED);
}

/** Whether the crew's ship, landed, has a level for a robot now. */
export function gameShipPower_feeds(state: GameState, ship: GameStateThing): boolean {
  return state.header.shipMode === 0 && (gameShipDevices_works(ship, 'reactor') || state.header.shipBattery >= gameShipPower_TUNING.robotLevel);
}

/** A robot took a level. */
export function gameShipPower_give(state: GameState): void {
  state.header.shipBattery = Math.max(0, state.header.shipBattery - gameShipPower_TUNING.robotLevel);
}

/** Whether the crew's ship on this CB runs down with no reactor to fill it. */
export function gameShipPower_wants(state: GameState, body: number): boolean {
  const h = state.header;
  if (h.shipMode !== 0 || gameShipPower_isFull(state)) return false;
  return [...state.things.values()].some((t) => t.body === body && thingTypes_get(t.type).key === 'ship' && !gameShipDevices_works(t, 'reactor'));
}
