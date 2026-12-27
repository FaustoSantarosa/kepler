// @file Which instruments of an astronaut's suit are broken, and mending one: the ambient sensor, the battery's, the GPS and the translator (bits of suit.instruments), and the helmet's emitter and receiver while it is worn (helmet.value: 4 bits each, 15 = perfect).
//
// The crash breaks them (gameCrash); the crew's robot mends them (gameRobotSuit) and tells of them (gameIntroFacts).
// Only data, so that whatever moves an astronaut may ask who is held still (gameSuitBroken_held) without importing robots' rules.
import type { GameState, GameStateThing } from './gameState';
import { gameState_SLOT, gameState_inSlot } from './gameState';

/** In the order they are mended. */
export const gameSuitBroken_KEYS = ['ambient', 'gps', 'receiver', 'emitter', 'translator', 'battery'] as const;
export type GameSuitBrokenKey = (typeof gameSuitBroken_KEYS)[number];

/** Bits of suit.instruments. The ambient sensor has two: temperature and the air outside. */
export const gameSuitBroken_BITS = { ambient: 1 | 8, battery: 2, translator: 16, gps: 32 } as const;

/** Where each side of the comm device is in helmet.value, and what it is when whole. */
const SHIFTS = { emitter: 0, receiver: 4 } as const;
const WHOLE = 15;

/** robot.craft while it mends an astronaut's suit (gameRobotSuit); robot.target = the astronaut. */
export const gameSuitBroken_MENDING = 4;

function gameSuitBroken_is(state: GameState, astro: GameStateThing, key: GameSuitBrokenKey): boolean {
  if (key !== 'emitter' && key !== 'receiver') return ((state.suits.get(astro.id)?.instruments ?? 0) & gameSuitBroken_BITS[key]) !== 0;
  const helmet = gameState_inSlot(state, astro.id, gameState_SLOT.helmet);
  return !!helmet && ((helmet.value >> SHIFTS[key]) & WHOLE) < WHOLE;
}

/** What is broken, or damaged, in mending order. */
export function gameSuitBroken_of(state: GameState, astro: GameStateThing): GameSuitBrokenKey[] {
  return gameSuitBroken_KEYS.filter((key) => gameSuitBroken_is(state, astro, key));
}

/** The thing it is in: the helmet worn (comm device), or the astronaut's own suit. */
export function gameSuitBroken_at(state: GameState, astro: GameStateThing, key: GameSuitBrokenKey): GameStateThing {
  const comm = key === 'emitter' || key === 'receiver' || key === 'translator';
  return (comm && gameState_inSlot(state, astro.id, gameState_SLOT.helmet)) || astro;
}

export function gameSuitBroken_mend(state: GameState, astro: GameStateThing, key: GameSuitBrokenKey): void {
  const suit = state.suits.get(astro.id);
  const helmet = gameState_inSlot(state, astro.id, gameState_SLOT.helmet);
  if (key === 'emitter' || key === 'receiver') {
    if (helmet) helmet.value |= WHOLE << SHIFTS[key];
  } else if (suit) suit.instruments &= ~gameSuitBroken_BITS[key];
}

/** Whether a robot is mending this one's suit now: it stays on its cell (its hands and turning are free). */
export function gameSuitBroken_held(state: GameState, astro: GameStateThing): boolean {
  if (!state.suits.has(astro.id)) return false;
  for (const thing of state.things.values()) if (thing.craft === gameSuitBroken_MENDING && thing.target === astro.id && thing.holder === 0) return true;
  return false;
}
