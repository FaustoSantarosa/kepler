// @file Fits sounds that are not part of the score into it: when the next hit of its grid is, and what pitch a place in its current scale has.
//
// The score composes a little ahead of what is heard, so the next hits are known and a sound waits only for its hit.
// Reads the score's state, never changes it: each browser may play different sounds over the same music.
import { config_TICK_RATE_HZ } from '../../shared/config';
import { musicScore_bpm10, musicScore_stepMs } from './musicScore';
import type { MusicState, MusicStateInstrument, MusicStateNote, MusicStateParams } from './musicState';
import { musicState_BAR, musicState_INSTRUMENTS, musicState_RULES, musicState_mode, musicState_steer } from './musicState';

/** A sound outside the score: places in its scale, one per hit of the grid (null = silence), on one or more base sounds at once. */
export interface MusicGridSound {
  /** 0 = the key's home note near middle C, 1 = the next note up of the melody's scale, -1 = the one below… */
  places: (number | null)[];
  /** All at once on each hit instead of the place: notes of the scale's 7 (0 = home, 2 = the third…), so the same chord in any key. */
  chord?: number[];
  /** `pitch`: this one always (60 = as recorded), whatever the place and the scale. */
  layers: { base: MusicStateNote['sound']; volume: number; pitch?: number }[];
  lengthMs: number;
}

export interface MusicGrid {
  /** The last step composed, in milliseconds after the start of the last tick composed, and the length of a step. */
  at: number;
  stepMs: number;
  /** Whether that step is an offbeat, and how late offbeats come (swing). */
  offbeat: boolean;
  swingMs: number;
  /** Half steps from one hit to the next: 1 = sixteenth notes, 2 = eighths. */
  every: 1 | 2;
}

const TICK_MS = 1000 / config_TICK_RATE_HZ;
/** The pitch a base sound without pitch (drums) was recorded at. */
export const musicGrid_BASE_PITCH = 60;

/** The grid after the last musicScore_tick. Sixteenths, or eighths when the music is faster than `eighthAboveBpm`. */
export function musicGrid_of(state: MusicState, params: MusicStateParams, eighthAboveBpm: number): MusicGrid {
  const stepMs = musicScore_stepMs(state);
  return {
    at: TICK_MS - (TICK_MS * state.phase) / musicScore_bpm10(state), stepMs, offbeat: state.at % 2 === 0, // state.at is already the next step
    swingMs: Math.floor((stepMs * musicState_steer(state, params).swing * musicState_RULES.tempo.swingPercent) / 10000),
    every: musicScore_bpm10(state) > eighthAboveBpm * 10 ? 2 : 1,
  };
}

/** The time of a half step (0 = the last step composed, 1 = half a step later…), on the same clock as `grid.at`. */
export function musicGrid_time(grid: MusicGrid, half: number): number {
  const step = Math.floor(half / 2);
  const musicGrid_step = (s: number): number => grid.at + s * grid.stepMs + ((s % 2 !== 0) !== grid.offbeat ? grid.swingMs : 0);
  return half % 2 === 0 ? musicGrid_step(step) : (musicGrid_step(step) + musicGrid_step(step + 1)) / 2;
}

/** The first half step on the grid at or after `now`; one missed by less than `lateMs` still counts. */
export function musicGrid_next(grid: MusicGrid, now: number, lateMs: number): number {
  let half = (Math.floor((now - grid.at) / grid.stepMs) - 1) * 2;
  while (musicGrid_time(grid, half) < now - lateMs) half += grid.every;
  return half;
}

/** The time of the hit nearest to a time, before or after it. */
export function musicGrid_nearest(grid: MusicGrid, at: number): number {
  const after = musicGrid_next(grid, at, 0);
  const [before, next] = [musicGrid_time(grid, after - grid.every), musicGrid_time(grid, after)];
  return at - before < next - at ? before : next;
}

/** The time of a bar's start (every phrase is whole bars): the first at or after a time, or the nearest to it. */
export function musicGrid_bar(state: MusicState, grid: MusicGrid, at: number, which: 'after' | 'nearest'): number {
  const stepMs = 3000000 / musicScore_bpm10(state) / 10;
  const first = grid.at + (musicState_BAR - ((state.step - 1) % musicState_BAR)) * stepMs; // state.step - 1 = the step at grid.at
  const bars = (at - first) / (musicState_BAR * stepMs);
  return first + (which === 'after' ? Math.ceil(bars) : Math.round(bars)) * musicState_BAR * stepMs;
}

/** The MIDI pitch of a place in the melody's scale now (any place fits the chords being played), or in the scale given. */
export function musicGrid_pitch(state: MusicState, place: number, tune = musicState_mode(state).tune): number {
  const home = musicGrid_BASE_PITCH + (state.key > 6 ? state.key - 12 : state.key);
  const octave = Math.floor(place / tune.length);
  let pitch = home + 12 * octave + tune[place - octave * tune.length];
  while (pitch > 83) pitch -= 12;
  while (pitch < 24) pitch += 12;
  return pitch;
}

/** The highest home note there is in the key now. */
export function musicGrid_highestHome(state: MusicState): number {
  return musicGrid_pitch(state, musicState_mode(state).tune.length * 5); // brought down by octaves to the highest that sounds
}

/** The lowest home note there is in the key now. */
export function musicGrid_lowestHome(state: MusicState): number {
  return musicGrid_pitch(state, -musicState_mode(state).tune.length * 5); // brought up by octaves to the lowest that sounds
}

/** The instrument the music is on now: the one that sounds most in its chords. */
export function musicGrid_instrument(state: MusicState): MusicStateInstrument {
  return musicState_INSTRUMENTS[Math.round(state.now.chordTimbre / 50)];
}

/** A sound's notes from a half step on, with their times on the grid's clock. */
export function musicGrid_notes(state: MusicState, grid: MusicGrid, sound: MusicGridSound, from: number, volume: number): MusicStateNote[] {
  const notes: MusicStateNote[] = [];
  sound.places.forEach((place, i) => {
    if (place === null) return;
    const at = musicGrid_time(grid, from + i * grid.every);
    const pitches = sound.chord ? sound.chord.map((note) => musicGrid_pitch(state, note, musicState_mode(state).scale)) : [musicGrid_pitch(state, place)];
    for (const { base, volume: own, pitch: fixed } of sound.layers) {
      for (const pitch of fixed === undefined ? pitches : [fixed]) notes.push({ at, voice: 'outside', sound: base, pitch, volume: Math.round((own * volume) / 100), cuts: false, lengthMs: sound.lengthMs });
    }
  });
  return notes;
}
