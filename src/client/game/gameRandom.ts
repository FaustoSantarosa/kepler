// @file The world's random lookup: random(seed, tick, thingId, purpose). No hidden state, so saves and prediction stay exact.
//
// Rules never call Math.random(). The same four inputs always give the same number, in every browser.
import { random_below, random_int, random_range } from '../../shared/random';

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
  variation: 17,
  crew: 18,
  opinion: 19,
  swarm: 20,
  /** The story graph's dice (storyEngine). */
  storyGraph: 40,
} as const;

/** A 32-bit unsigned integer (the shared lookup, also the story's). */
export const gameRandom_int = random_int;

/** An integer in [0, n). */
export const gameRandom_below = random_below;

/** An integer in [min, max] (both included). */
export const gameRandom_range = random_range;

/** A new random 31-bit seed for a flight. The only place allowed to use Math.random(): it is not a rule. */
export function gameRandom_newSeed(): number {
  return Math.floor(Math.random() * 0x7fffffff);
}
