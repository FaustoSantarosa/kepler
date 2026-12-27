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
  /** Rock kinds per celestial body (gameRock). */
  rock: 21,
  /** The story graph's dice (storyEngine). */
  storyGraph: 40,
  /** The score's dice (musicState). */
  music: 41,
  /** What each creature sounds like (lifeSound). */
  sound: 42,
  /** The world's big sounds (gameBoom). */
  boom: 43,
  /** Which instrument a body has (gameMood). */
  instrument: 44,
  /** Which materials each celestial body has (gameMaterialsCb). */
  materials: 45,
  /** Complex biota: genomes, their variance, habitats (lifeBiota*). */
  biota: 46,
  /** Ecosystems: food webs and what their life does (eco*). */
  ecology: 47,
  /** The history before the crew arrives (chronicleRun), and its names (chronicleNames). */
  chronicle: 48,
  chronicleNames: 49,
  chronicleTell: 50,
  /** Societies in an ecosystem (ecoFolk), and what strikes it (ecoActs). */
  ecologyFolk: 51,
  /** Trees and small things per celestial body (gameFlora). */
  flora: 52,
  /** Which way the robot opens its introduction (gameIntroText). */
  intro: 53,
  /** Which celestial bodies have a ring, and its shape (worldRing). */
  ring: 54,
  /** Which species glow, and what of them (lifeBiotaGlow). */
  biotaGlow: 55,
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
