// @file The big sounds of the world (thunder, the ship touching ground or taking off, eruptions, a planet exploding, the warp starting and arriving, someone landing on their feet out of a ship or on its plate into it): each is one chord or one hard percussion hit, rolled from the seed at the start and the same for the whole game.
//
// A chord is the same chord of whatever scale the score is in when it sounds, on the same instrument; a percussion hit
// never changes. They play on the score's grid (musicGrid). Ranges in gameBoom.config.json (score lab).
// One with a `chance` exists only in some games (the warp's two: both, either or none).
// To add one: its line in the config file, its name at the END of gameBoom_CAUSES, and what causes it in app/appOutside.
import { gameRandom_PURPOSE, gameRandom_below, gameRandom_range } from './gameRandom';
import file from './gameBoom.config.json';
import type { MusicGridSound } from './musicGrid';

/** Append only: a cause's place is part of its dice. */
export const gameBoom_CAUSES = ['thunder', 'touchdown', 'takeOff', 'eruption', 'explosion', 'warp', 'landing', 'warpEnd'] as const;
export type GameBoomCause = (typeof gameBoom_CAUSES)[number];
type Range = [number, number];
type Base = MusicGridSound['layers'][number]['base'];

export interface GameBoomHearing {
  volume: number;
  lengthMs: number;
  /** Full volume up to nearCells, down to `least` (%) from farCells on. */
  nearCells: number;
  farCells: number;
  least: number;
  /** For this long after one, only a louder (nearer) one sounds: a storm must not drum. */
  restMs: number;
  /** How many games have it (%); missing: all. */
  chance?: number;
}
export type GameBoomConfig = Record<GameBoomCause, GameBoomHearing> & {
  /** `offsetMs`: it sounds this much after the warp ends (negative: before), not on the grid's next hit. */
  warpEnd: { offsetMs: number };
  sound: {
    /** Chance (%) of a chord; the rest are percussion. */
    chordChance: number;
    instruments: Partial<Record<Base, number>>;
    /** Weights of the 7 chords of the scale. */
    roots: number[];
    chordNotes: Range;
    /** Octaves under the key's home note near middle C. */
    octavesDown: Range;
    percussion: Partial<Record<Base, number>>;
    /** Percussion sounds hit at once, all different, and their pitch (60 = as recorded, 48 = an octave lower). */
    hits: Range;
    pitch: Range;
  };
};
export const gameBoom_CONFIG = file as unknown as GameBoomConfig;

const TRIES = 20;

/** Whether this game has a sound for a cause. */
export function gameBoom_exists(seed: number, cause: GameBoomCause): boolean {
  return gameRandom_below(100, seed, gameBoom_CAUSES.indexOf(cause), 0, gameRandom_PURPOSE.boom) < (gameBoom_CONFIG[cause].chance ?? 100); // die 0: no roll of its sound uses it
}

/** The game's sound for a cause. No two causes share one (unless the ranges leave no other). */
export function gameBoom_of(seed: number, cause: GameBoomCause): MusicGridSound {
  const used = new Set<string>();
  for (let i = 0; ; i++) {
    let sound = gameBoom_roll(seed, i, 0);
    for (let k = 1; k < TRIES && used.has(JSON.stringify(sound)); k++) sound = gameBoom_roll(seed, i, k);
    if (gameBoom_CAUSES[i] === cause) {
      const { volume, lengthMs } = gameBoom_CONFIG[cause];
      return { ...sound, lengthMs, layers: sound.layers.map((layer) => ({ ...layer, volume })) };
    }
    used.add(JSON.stringify(sound));
  }
}

function gameBoom_roll(seed: number, index: number, attempt: number): MusicGridSound {
  const C = gameBoom_CONFIG.sound;
  let die = attempt * 100;
  const gameBoom_in = ([min, max]: Range): number => gameRandom_range(min, max, seed, index, ++die, gameRandom_PURPOSE.boom);
  /** An index by whole weights. */
  const gameBoom_pick = (weights: number[]): number => {
    let rest = gameRandom_below(Math.max(1, weights.reduce((sum, w) => sum + w, 0)), seed, index, ++die, gameRandom_PURPOSE.boom);
    return Math.max(0, weights.findIndex((w) => (rest -= w) < 0));
  };
  if (gameBoom_in([1, 100]) <= C.chordChance) {
    const base = Object.keys(C.instruments)[gameBoom_pick(Object.values(C.instruments))] as Base;
    const root = gameBoom_pick(C.roots) - 7 * gameBoom_in(C.octavesDown);
    return { places: [0], chord: Array.from({ length: gameBoom_in(C.chordNotes) }, (_, i) => (i < 3 ? root + 2 * i : root + 7)), layers: [{ base, volume: 100 }], lengthMs: 0 };
  }
  const weights = Object.values(C.percussion);
  const layers: MusicGridSound['layers'] = [];
  for (let left = gameBoom_in(C.hits); left > 0 && weights.some((w) => w > 0); left--) {
    const at = gameBoom_pick(weights);
    weights[at] = 0;
    layers.push({ base: Object.keys(C.percussion)[at] as Base, volume: 100, pitch: gameBoom_in(C.pitch) });
  }
  return { places: [0], layers, lengthMs: 0 };
}

/** How loud (0–100) at a distance in cells. */
export function gameBoom_volume(cause: GameBoomCause, cells: number): number {
  const { nearCells, farCells, least } = gameBoom_CONFIG[cause];
  const near = Math.max(0, Math.min(1, (farCells - cells) / Math.max(1, farCells - nearCells)));
  return Math.round(least + (100 - least) * near);
}
