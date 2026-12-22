// @file The one random lookup of the game and its story: random(seed, tick, thingId, purpose). No hidden state, the same four inputs give the same number in every browser.

/** A 32-bit unsigned integer. */
export function random_int(seed: number, tick: number, thingId: number, purpose: number): number {
  let h = random_mix(seed >>> 0);
  h = random_mix(h ^ (tick >>> 0));
  h = random_mix(h ^ (thingId >>> 0));
  return random_mix(h ^ (purpose >>> 0));
}

/** An integer in [0, n). */
export function random_below(n: number, seed: number, tick: number, thingId: number, purpose: number): number {
  return n <= 0 ? 0 : random_int(seed, tick, thingId, purpose) % n;
}

/** An integer in [min, max] (both included). */
export function random_range(min: number, max: number, seed: number, tick: number, thingId: number, purpose: number): number {
  return min + random_below(max - min + 1, seed, tick, thingId, purpose);
}

/** 32-bit integer hash (lowbias32). */
function random_mix(x: number): number {
  x = x >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x7feb352d);
  x ^= x >>> 15;
  x = Math.imul(x, 0x846ca68b);
  x ^= x >>> 16;
  return x >>> 0;
}
