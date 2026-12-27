// @file The Moog bass, worked out: every number of one of its notes (waves, slide, filter, loudness over time). Made in code, no recordings. Played by app/appMoog.
//
// It plays the bass line where the bass is on the synth. For players only: floats are fine here, no note depends on it.
import file from './musicMoog.config.json';

export const musicMoog_CONFIG = file;

/** Times in seconds from the note's start; `…Rate`: the time constant of an approach. */
export interface MusicMoogNote {
  /** Pitch in Hz: from the last note's to its own. */
  waves: { type: 'sawtooth' | 'square'; volume: number; cents: number; from: number; to: number }[];
  slideEnd: number;
  /** The filter's edge in Hz: resting, and open at `openAt`. The second of the two filters rings. */
  closed: number;
  open: number;
  openAt: number;
  closeRate: number;
  resonanceDb: number;
  /** Loudness: up to 1 at `topAt`, down to `sustain`, and from `fadeAt` to nothing. */
  topAt: number;
  sustain: number;
  decayRate: number;
  fadeAt: number;
  fadeRate: number;
  stopAt: number;
}

/** The highest a filter may open (Hz). */
const TOP = 16000;
/** Odd: its middle is exactly silence, so with no note the browser has nothing to work out. */
const CURVE = 1025;

/** One note, sliding from the last one's pitch (null: none before it). */
export function musicMoog_note(pitch: number, last: number | null): MusicMoogNote {
  const { glideMs, saws, square, filter, loudness } = musicMoog_CONFIG;
  const slide = last !== null && glideMs > 0;
  const musicMoog_wave = (type: 'sawtooth' | 'square', volume: number, octaves: number, cents: number): MusicMoogNote['waves'][number] =>
    ({ type, volume: volume / 100, cents, from: musicMoog_hz((slide ? last : pitch) + 12 * octaves), to: musicMoog_hz(pitch + 12 * octaves) });
  const closed = Math.min(TOP, filter.cutoffHz * 2 ** (((filter.followPercent / 100) * (pitch - 36)) / 12));
  const topAt = Math.max(1, loudness.attackMs) / 1000;
  return {
    waves: [
      musicMoog_wave('sawtooth', saws.volume, 0, -saws.detuneCents / 2),
      musicMoog_wave('sawtooth', saws.volume, 0, saws.detuneCents / 2),
      musicMoog_wave('square', square.volume, square.octaves, 0),
    ],
    slideEnd: slide ? glideMs / 1000 : 0,
    closed, open: Math.min(TOP, closed * 2 ** filter.openOctaves), openAt: Math.max(1, filter.attackMs) / 1000, closeRate: Math.max(1, filter.decayMs) / 3000, resonanceDb: filter.resonanceDb,
    topAt, sustain: loudness.sustainPercent / 100, decayRate: Math.max(1, loudness.decayMs) / 3000,
    fadeAt: topAt + loudness.decayMs / 1000, fadeRate: Math.max(1, loudness.ringMs) / 3000, stopAt: topAt + (loudness.decayMs + 1.5 * loudness.ringMs) / 1000,
  };
}

/** How the drive bends the sound, with the instrument's loudness in it. */
export function musicMoog_curve(): Float32Array<ArrayBuffer> {
  const { drive, level } = musicMoog_CONFIG;
  const strength = Math.max(0.01, drive);
  return Float32Array.from({ length: CURVE }, (_, i) => ((level / 100) * Math.tanh(strength * ((2 * i) / (CURVE - 1) - 1))) / Math.tanh(strength));
}

function musicMoog_hz(pitch: number): number {
  return 440 * 2 ** ((pitch - 69) / 12);
}
