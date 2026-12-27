// @file The score's state and words: its parameters (0–100 each), what it remembers, the notes it hands out, its dice. Plain integers and short strings, ready for saves and snapshots.
//
// Two config files: musicParams.config.json (the parameters' starting values, what the game will steer) and
// musicScore.config.json (the rules' numbers). Both edited in the score lab (dev/lab/score.html).
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import paramsFile from './musicParams.config.json';
import rulesFile from './musicScore.config.json';

/** What steers the score, each 0–100. The names are the contract with the game: a game parameter will be tied to one of them. */
export type MusicStateParams = Record<keyof typeof paramsFile, number>;
export type MusicStateInstrument = keyof typeof rulesFile.instruments;
export type MusicStateVariation = keyof typeof rulesFile.variations;

export const musicState_PARAMS: MusicStateParams = paramsFile;
export const musicState_RULES = rulesFile;
/**
 * What the crew is going through, when it asks for another composition: '' = the usual one. Each scene (rules `scenes`)
 * puts its own numbers over the parameters and the rules, from the start of a bar to the start of another.
 */
export const musicState_SCENES = ['', 'hurt', 'over'] as const satisfies readonly (keyof typeof rulesFile.scenes | '')[];
export type MusicStateScene = (typeof musicState_SCENES)[number];
type Ruled = 'melody' | 'chords' | 'bass' | 'ostinato' | 'drums' | 'phrase' | 'variations';
export const musicState_INSTRUMENTS = ['strings', 'piano', 'synth'] as const satisfies readonly MusicStateInstrument[];
/** Steps (eighth notes) in a bar. */
export const musicState_BAR = 8;
/** A step without a note, in a tune's text. */
export const musicState_REST = '.';

/**
 * A remembered tune. `notes`: one character per step, the place in the melody's scale in base 36 (never a pitch: it
 * follows the key and mode of the moment it is played), `chords`: one digit per bar, the chord's root (0–6).
 */
export interface MusicStateMemory {
  id: number;
  notes: string;
  chords: string;
  /** The key it was born in (0 = C … 11 = B). */
  key: number;
  /** What happened when it played ('' = nothing: an ordinary tune, soon forgotten). */
  moment: string;
  /** What its bass line is rolled from: the same tune always has the same bass figure. */
  groove: number;
  /** 0–100: how likely it comes back; the least important is forgotten first. */
  importance: number;
  /** The step it was stored, and how often it has come back. */
  born: number;
  plays: number;
}

/** The phrase being played. */
export interface MusicStatePhrase {
  bars: number;
  chords: string;
  /** The notes to play when it is a remembered tune ('' = made up as it goes). */
  tune: string;
  /** The notes played so far. */
  played: string;
  /** The memory it plays (0 = none), what its bass line is rolled from, how it is varied, and how many times in a row it has come. */
  memory: number;
  groove: number;
  variation: MusicStateVariation | '';
  again: number;
  why: 'improvise' | 'repeat' | 'recall' | 'asked';
}

export interface MusicState {
  seed: number;
  /** Steps started since the beginning; the dice depend on it. */
  step: number;
  /** Time toward the next step (see musicScore_STEP). */
  phase: number;
  /** The step inside the phrase. */
  at: number;
  key: number;
  mode: number;
  /** The scene being played, and the key to come back to after it. */
  scene: MusicStateScene;
  home: number;
  /** The parameters that slide toward their target instead of jumping. */
  now: { tempo: number; volume: number; drums: number; melodyTimbre: number; chordTimbre: number; bassTimbre: number };
  /** How loud each voice is (0–100): it goes down and up again while its instrument changes. */
  levels: { melody: number; chord: number; bass: number };
  /** The melody's last note, and whether it is running up (1), down (-1) or neither (0). */
  last: number;
  run: number;
  phrase: MusicStatePhrase;
  phrases: number;
  memories: MusicStateMemory[];
  nextId: number;
  /** An important moment waiting for the phrase to end ('' = none), and a memory asked for next (0 = none). */
  moment: string;
  importance: number;
  asked: number;
  /** Running fingerprint of every note so far: equal on two browsers = the same music. */
  check: number;
}

export interface MusicStateNote {
  /** Milliseconds after the start of the tick. */
  at: number;
  /** 'outside': not the score's; a sound of the world fitted into it (musicGrid). */
  voice: 'melody' | 'chord' | 'bass' | 'ostinato' | 'drum' | 'outside';
  sound: MusicStateInstrument | 'hat' | 'kick' | 'rim' | 'crash';
  /** MIDI number (60 = middle C); 0 for drums. Outside, drums have one too: 60 = as recorded. */
  pitch: number;
  /** 0–100. */
  volume: number;
  /** Ends the earlier notes of the same voice and sound. */
  cuts: boolean;
  /** Dies away after this long (missing: rings on, or until cut). */
  lengthMs?: number;
}

/** Dice ids: two throws on the same step must never share one. */
export const musicState_DICE = {
  key: 1, bars: 2, choice: 3, which: 4, vary: 5, variation: 6, amount: 7, modulate: 8, keyStep: 9, keep: 10, home: 11,
  note: 20, smooth: 21, way: 22, pull: 23, leap: 24, loud: 25,
  third: 30, fifth: 31, extra: 32, extraWhich: 33, early: 34,
  kick: 40, crash: 41,
  bassWay: 50,
  /** One per step of the bar, twice (the last bar has its own figure). */
  bassStep: 60, bassDegree: 80,
  ostinatoPlays: 200, ostinatoKind: 201, ostinatoBeats: 202,
  /** One per note of the cell. */
  ostinatoNote: 210,
  /** One per bar and one per note of a tune: keep these last. */
  root: 100, tune: 1000,
} as const;

/** An integer in [0, n) that depends only on the seed, the step and the die. */
export function musicState_dice(state: MusicState, n: number, die: number): number {
  return gameRandom_below(n, state.seed, state.step, die, gameRandom_PURPOSE.music);
}

/** True in `percent` of the cases. */
export function musicState_chance(state: MusicState, percent: number, die: number): boolean {
  return musicState_dice(state, 100, die) < percent;
}

/** An index picked by whole weights (0 if they are all 0). */
export function musicState_weighted(state: MusicState, weights: readonly number[], die: number): number {
  let rest = musicState_dice(state, weights.reduce((sum, w) => sum + w, 0), die);
  for (let i = 0; i < weights.length; i++) if ((rest -= weights[i]) < 0) return i;
  return 0;
}

/** The rules of one part of the score, with the scene's own numbers over them. */
export function musicState_rules<G extends Ruled>(state: MusicState, group: G): (typeof rulesFile)[G] {
  if (!state.scene) return musicState_RULES[group];
  const own = musicState_RULES.scenes[state.scene].rules as Partial<{ [K in Ruled]: Partial<(typeof rulesFile)[K]> }>;
  return { ...musicState_RULES[group], ...own[group] };
}

/** The parameters, with the scene's own over them: those no game parameter moves while it lasts. */
export function musicState_steer(state: MusicState, params: MusicStateParams): MusicStateParams {
  return state.scene ? { ...params, ...musicState_RULES.scenes[state.scene].params } : params;
}

export function musicState_modeNames(): string[] {
  return Object.keys(musicState_RULES.modes);
}

export function musicState_mode(state: MusicState): { scale: number[]; tune: number[] } {
  const modes = Object.values(musicState_RULES.modes);
  return modes[Math.min(state.mode, modes.length - 1)];
}

/** How many notes the melody has to choose from. */
export function musicState_span(state: MusicState): number {
  return musicState_mode(state).tune.length * musicState_rules(state, 'melody').octaves;
}
