// @file Ship devices (maneuvering, propulsion, life support, reactor, warp drive) of every ship: broken or not, usable by chassis health.
//
// Every ship (the crew's and other crews') has a chassis = its health, and the same five devices. A device works when it
// is not broken AND the chassis is at or above its share of full health (DEVICE threshold, percent). Broken bits live in
// the ship thing's `value` (0 = all working), so they travel in every packet and the host snapshot.
// What each device gates (crew ship; other ships do not fly yet): maneuvering = steering W/S/A/D/Q/E in space (uses
// fuel); propulsion = take-off and thrust L/K (uses fuel); life support = air (both ships), warmth and shielding aboard;
// reactor = the battery refills by itself; warp drive = the J jump (uses the battery).
// Same rules for every ship: devices start broken by difficulty and landing severity (start), and every hit (blows,
// thrown things, hard landings) hurts the chassis and may break devices (hit).
import type { GameState, GameStateThing } from './gameState';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import { thingTypes_get } from './thingTypes';

export type GameShipDevicesKey = 'maneuver' | 'propulsion' | 'lifeSupport' | 'reactor' | 'warp';

/** Bit in the ship's value, and chassis health needed (percent of full). Bits never change (saves). */
export const gameShipDevices_DEVICE: Record<GameShipDevicesKey, { bit: number; minChassis: number }> = {
  maneuver: { bit: 1, minChassis: 50 },
  propulsion: { bit: 2, minChassis: 50 },
  lifeSupport: { bit: 4, minChassis: 10 },
  reactor: { bit: 8, minChassis: 0 },
  warp: { bit: 16, minChassis: 75 },
};

/** HUD order (and the robot's repair order). */
export const gameShipDevices_KEYS: readonly GameShipDevicesKey[] = ['maneuver', 'propulsion', 'lifeSupport', 'reactor', 'warp'];

/** Percent chance a device starts broken: base + perDifficulty × difficulty (1..9) + perSeverity × landing severity (0..3). */
export const gameShipDevices_START: Record<GameShipDevicesKey, { base: number; perDifficulty: number; perSeverity: number }> = {
  maneuver: { base: 0, perDifficulty: 4, perSeverity: 15 },
  propulsion: { base: 0, perDifficulty: 4, perSeverity: 15 },
  lifeSupport: { base: 0, perDifficulty: 2, perSeverity: 10 },
  reactor: { base: 50, perDifficulty: 5, perSeverity: 0 },
  warp: { base: 5, perDifficulty: 4, perSeverity: 15 },
};

/** A hit of `impact` points breaks each device with impact × perImpact % (the fragile reactor × reactorTimes), at most max %. */
export const gameShipDevices_HIT = { perImpact: 10, reactorTimes: 2, max: 95 } as const;

/** Thing types that are ships (have devices). */
export function gameShipDevices_isShip(thing: GameStateThing): boolean {
  const key = thingTypes_get(thing.type).key;
  return key === 'ship' || key === 'otherShip';
}

/** Why a device does not work now: '' = it works, 'broken' = its own fault, 'chassis' = the chassis is too damaged. */
export type GameShipDevicesState = '' | 'broken' | 'chassis';

export function gameShipDevices_state(ship: GameStateThing, key: GameShipDevicesKey): GameShipDevicesState {
  const device = gameShipDevices_DEVICE[key];
  if ((ship.value | 0) & device.bit) return 'broken';
  return ship.health > 0 && ship.health * 100 >= device.minChassis * thingTypes_get(ship.type).maxHealth ? '' : 'chassis';
}

export function gameShipDevices_works(ship: GameStateThing, key: GameShipDevicesKey): boolean {
  return gameShipDevices_state(ship, key) === '';
}

export function gameShipDevices_break(ship: GameStateThing, key: GameShipDevicesKey): void {
  ship.value = (ship.value | 0) | gameShipDevices_DEVICE[key].bit;
}

export function gameShipDevices_repair(ship: GameStateThing, key: GameShipDevicesKey): void {
  ship.value = (ship.value | 0) & ~gameShipDevices_DEVICE[key].bit;
}

/** The first broken device (repair order), or null. */
export function gameShipDevices_firstBroken(ship: GameStateThing): GameShipDevicesKey | null {
  return gameShipDevices_KEYS.find((key) => (ship.value | 0) & gameShipDevices_DEVICE[key].bit) ?? null;
}

/** Which devices a ship starts with broken. Own random stream per ship and device (`salt` tells calls apart). */
export function gameShipDevices_start(state: GameState, ship: GameStateThing, difficulty: number, severity: number, salt: number): void {
  for (const key of gameShipDevices_KEYS) {
    const odds = gameShipDevices_START[key];
    const chance = odds.base + odds.perDifficulty * difficulty + odds.perSeverity * severity;
    if (gameShipDevices_roll(state, ship, key, salt) < chance) gameShipDevices_break(ship, key);
  }
}

/**
 * A hit of `impact` points may break devices (the chassis damage itself is gameRules_damage's). Rolls are per ship,
 * device and tick, so a second hit in the same tick only adds what its larger impact adds.
 */
export function gameShipDevices_hit(state: GameState, ship: GameStateThing, impact: number): void {
  if (impact <= 0) return;
  const H = gameShipDevices_HIT;
  for (const key of gameShipDevices_KEYS) {
    const chance = Math.min(H.max, impact * H.perImpact * (key === 'reactor' ? H.reactorTimes : 1));
    if (gameShipDevices_roll(state, ship, key, state.header.tick) < chance) gameShipDevices_break(ship, key);
  }
}

function gameShipDevices_roll(state: GameState, ship: GameStateThing, key: GameShipDevicesKey, salt: number): number {
  return gameRandom_below(100, state.header.seed, salt, ship.id * 32 + gameShipDevices_DEVICE[key].bit, gameRandom_PURPOSE.crash);
}
