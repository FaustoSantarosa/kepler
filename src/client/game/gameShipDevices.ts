// @file The four systems of every ship (thrusters, life support, reactor, negative energy): each works or is broken. A ship has no health (user 2026-12-27, decision 0110).
//
// Broken bits live in the ship thing's `value` (0 = all working), so they travel in every packet and the host snapshot.
// What each gives: thrusters = take-off, thrust and steering (the ship cannot fly without them); life support = air,
// full oxygen tanks, warmth, shielding and rest aboard; reactor = the batteries of the crew's suits, of robots and of the
// ship itself fill; negative energy = the J warp (uses the ship's battery).
// Same rules for every ship: systems start broken by difficulty and landing severity (start), and every hit (blows,
// thrown things, hard landings) may break some (hit). Not the crew's ship on test and low difficulty
// (gameShipDevices_spared): one at a time, and never what it needs to fly and breathe. Robots repair them: gameRobotMend.
import type { GameState, GameStateThing } from './gameState';
import { gameDifficulty_isLow } from './gameDifficulty';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import { thingTypes_get } from './thingTypes';

export type GameShipDevicesKey = 'reactor' | 'lifeSupport' | 'thrusters' | 'negativeEnergy';

/** Bits in the ship's value. They never change (saves): the thrusters' two are the old maneuvering and propulsion. */
const BITS: Record<GameShipDevicesKey, number> = { thrusters: 3, lifeSupport: 4, reactor: 8, negativeEnergy: 16 };

/** The robots' repair order: the reactor first, it is what charges them. */
export const gameShipDevices_KEYS: readonly GameShipDevicesKey[] = ['reactor', 'lifeSupport', 'thrusters', 'negativeEnergy'];

/** Percent chance a system starts broken: base + perDifficulty × difficulty (1..9) + perSeverity × landing severity (0..3). */
export const gameShipDevices_START: Record<GameShipDevicesKey, { base: number; perDifficulty: number; perSeverity: number }> = {
  reactor: { base: 50, perDifficulty: 5, perSeverity: 0 },
  lifeSupport: { base: 0, perDifficulty: 2, perSeverity: 10 },
  thrusters: { base: 0, perDifficulty: 4, perSeverity: 15 },
  negativeEnergy: { base: 5, perDifficulty: 4, perSeverity: 15 },
};

/** A hit of `impact` points breaks each system with impact × perImpact % (the fragile reactor × reactorTimes), at most max %. */
export const gameShipDevices_HIT = { perImpact: 10, reactorTimes: 2, max: 95 } as const;

/** What a spared ship's hits and landings can break, and only one of them at a time: it can always take off, and its air is safe. */
const SPARED_BREAKS: readonly GameShipDevicesKey[] = ['reactor', 'negativeEnergy'];

/** The crew's ship on test and low difficulty: every hit counts as 1 point at most (gameRules_damage too). */
export function gameShipDevices_spared(state: GameState, ship: GameStateThing): boolean {
  return gameDifficulty_isLow(state) && thingTypes_get(ship.type).key === 'ship';
}

/** Whether this system may break now. */
function gameShipDevices_mayBreak(state: GameState, ship: GameStateThing, key: GameShipDevicesKey): boolean {
  return !gameShipDevices_spared(state, ship) || (SPARED_BREAKS.includes(key) && gameShipDevices_firstBroken(ship) === null);
}

/** Thing types that are ships (have systems). */
export function gameShipDevices_isShip(thing: GameStateThing): boolean {
  const key = thingTypes_get(thing.type).key;
  return key === 'ship' || key === 'otherShip';
}

export function gameShipDevices_works(ship: GameStateThing, key: GameShipDevicesKey): boolean {
  return ((ship.value | 0) & BITS[key]) === 0;
}

export function gameShipDevices_break(ship: GameStateThing, key: GameShipDevicesKey): void {
  ship.value = (ship.value | 0) | BITS[key];
}

export function gameShipDevices_repair(ship: GameStateThing, key: GameShipDevicesKey): void {
  ship.value = (ship.value | 0) & ~BITS[key];
}

/** Every broken system, in repair order. */
export function gameShipDevices_broken(ship: GameStateThing): GameShipDevicesKey[] {
  return gameShipDevices_KEYS.filter((key) => !gameShipDevices_works(ship, key));
}

/** The one to repair first, or null. */
export function gameShipDevices_firstBroken(ship: GameStateThing): GameShipDevicesKey | null {
  return gameShipDevices_broken(ship)[0] ?? null;
}

/** Which systems a ship starts with broken. Own random stream per ship and system (`salt` tells calls apart). */
export function gameShipDevices_start(state: GameState, ship: GameStateThing, difficulty: number, severity: number, salt: number): void {
  for (const key of gameShipDevices_KEYS) {
    const odds = gameShipDevices_START[key];
    const chance = odds.base + odds.perDifficulty * difficulty + odds.perSeverity * (gameShipDevices_spared(state, ship) ? 0 : severity);
    if (gameShipDevices_roll(state, ship, key, salt) < chance && gameShipDevices_mayBreak(state, ship, key)) gameShipDevices_break(ship, key);
  }
}

/** A hit of `impact` points may break systems. Rolls are per ship, system and tick, so a second hit in the same tick only adds what its larger impact adds. */
export function gameShipDevices_hit(state: GameState, ship: GameStateThing, impact: number): void {
  if (impact <= 0) return;
  const H = gameShipDevices_HIT;
  const points = gameShipDevices_spared(state, ship) ? Math.min(1, impact) : impact;
  for (const key of gameShipDevices_KEYS) {
    const chance = Math.min(H.max, points * H.perImpact * (key === 'reactor' ? H.reactorTimes : 1));
    if (gameShipDevices_roll(state, ship, key, state.header.tick) < chance && gameShipDevices_mayBreak(state, ship, key)) gameShipDevices_break(ship, key);
  }
}

function gameShipDevices_roll(state: GameState, ship: GameStateThing, key: GameShipDevicesKey, salt: number): number {
  return gameRandom_below(100, state.header.seed, salt, ship.id * 32 + BITS[key], gameRandom_PURPOSE.crash);
}
