// @file The world's random lookup: random(seed, tick, thingId, purpose). No hidden state, so saves and prediction stay exact.
//
// Rules never call Math.random(). The same four inputs always give the same number, in every browser.

/** Purposes keep different random choices of the same thing on the same tick independent. Add new ones at the end. */
export const gameRandom_PURPOSE = {
  spawn: 1,
  worldPlace: 2,
  worldKind: 3,
  worldSize: 4,
  death: 5,
  damage: 6,
  terrain: 7,
  system: 8,
  species: 9,
  behavior: 10,
  crash: 11,
  story: 12,
  grass: 13,
  colony: 14,
  body: 15,
  weather: 16,
} as const;

/** A 32-bit unsigned integer. */
export function gameRandom_int(seed: number, tick: number, thingId: number, purpose: number): number {
  let h = gameRandom_mix(seed >>> 0);
  h = gameRandom_mix(h ^ (tick >>> 0));
  h = gameRandom_mix(h ^ (thingId >>> 0));
  return gameRandom_mix(h ^ (purpose >>> 0));
}

/** An integer in [0, n). */
export function gameRandom_below(n: number, seed: number, tick: number, thingId: number, purpose: number): number {
  return n <= 0 ? 0 : gameRandom_int(seed, tick, thingId, purpose) % n;
}

/** An integer in [min, max] (both included). */
export function gameRandom_range(min: number, max: number, seed: number, tick: number, thingId: number, purpose: number): number {
  return min + gameRandom_below(max - min + 1, seed, tick, thingId, purpose);
}

/** A new random 31-bit seed for a flight. The only place allowed to use Math.random(): it is not a rule. */
export function gameRandom_newSeed(): number {
  return Math.floor(Math.random() * 0x7fffffff);
}

/** 32-bit integer hash (lowbias32). */
function gameRandom_mix(x: number): number {
  x = x >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x7feb352d);
  x ^= x >>> 15;
  x = Math.imul(x, 0x846ca68b);
  x ^= x >>> 16;
  return x >>> 0;
}
