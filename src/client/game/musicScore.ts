// @file The score: music composed step by step from the seed and its parameters. One call per game tick gives the notes that start in it, the same ones in every browser.
//
// Pure rules on integers (decision 0067): the state can go in a save or a snapshot at any tick and carry on exactly.
// It makes no sound: whoever calls it hands the notes to a player.
import { config_TICK_RATE_HZ } from '../../shared/config';
import type { MusicState, MusicStateNote, MusicStateParams, MusicStateScene } from './musicState';
import { musicState_BAR, musicState_DICE, musicState_PARAMS, musicState_RULES, musicState_dice, musicState_steer } from './musicState';
import { musicNotes_step } from './musicNotes';
import { musicPhrase_make, musicPhrase_next, musicPhrase_scene } from './musicPhrase';

const TICK_MS = 1000 / config_TICK_RATE_HZ;
/** A step (an eighth note) is this much phase; each tick adds the tempo in tenths of a beat per minute. */
export const musicScore_STEP = 300 * config_TICK_RATE_HZ;

export function musicScore_new(seed: number, start: MusicStateParams = musicState_PARAMS): MusicState {
  const params = musicScore_clean(start);
  const { tempo, volume, drums, melodyTimbre, chordTimbre, bassTimbre } = params;
  const state: MusicState = {
    seed, step: 0, phase: musicScore_STEP - 1, at: 0, key: 0, mode: 0, scene: '', home: 0, now: { tempo, volume, drums, melodyTimbre, chordTimbre, bassTimbre }, levels: { melody: 100, chord: 100, bass: 100 }, last: 5, run: 0,
    phrase: { bars: 0, chords: '', tune: '', played: '', memory: 0, groove: 0, variation: '', again: 0, why: 'improvise' },
    phrases: 0, memories: [], nextId: 1, moment: '', importance: 0, asked: 0, check: 0,
  };
  state.key = musicState_dice(state, 12, musicState_DICE.key);
  state.phrase = musicPhrase_make(state, params, undefined, 'improvise', '');
  state.mode = Math.min(Object.keys(musicState_RULES.modes).length - 1, Math.floor((params.brightness * Object.keys(musicState_RULES.modes).length) / 100));
  return state;
}

/**
 * One tick: changes the state, returns the notes that start in it (most ticks none). `scene`: the composition wanted
 * from now on; it changes with the next bar that is not composed yet, even in the middle of a phrase.
 */
export function musicScore_tick(state: MusicState, wanted: MusicStateParams, scene: MusicStateScene = ''): MusicStateNote[] {
  const tempo = musicScore_bpm10(state);
  state.phase += tempo;
  if (state.phase < musicScore_STEP) return [];
  state.phase -= musicScore_STEP;
  // The step began part way through the tick; an offbeat one waits for the swing.
  const began = TICK_MS - Math.floor((TICK_MS * state.phase) / tempo);
  const asked = musicScore_clean(wanted);
  if (scene !== state.scene && state.at % musicState_BAR === 0) musicPhrase_scene(state, asked, scene);
  else if (state.at >= state.phrase.bars * musicState_BAR) musicPhrase_next(state, asked);
  const params = musicState_steer(state, asked);
  const swing = state.at % 2 === 1 ? Math.floor((musicScore_stepMs(state) * params.swing * musicState_RULES.tempo.swingPercent) / 10000) : 0;
  // Half a step late (sixteenths): midway between this step and the next, whichever of the two the swing delays.
  const half = Math.floor((musicScore_stepMs(state) + Math.floor((musicScore_stepMs(state) * params.swing * musicState_RULES.tempo.swingPercent) / 10000)) / 2);
  const notes = musicNotes_step(state, params).map(({ late, ...note }) => ({ ...note, at: began + (late ? half : swing) }));
  for (const note of notes) state.check = Math.imul(state.check ^ (note.pitch * 128 + note.volume + note.sound.length * 65536), 16777619) >>> 0;
  musicScore_glide(state, params);
  state.at++;
  state.step++;
  return notes;
}

/** Something important happened: the phrase playing now will probably (`importance` %) be remembered for it. The most important one wins. */
export function musicScore_moment(state: MusicState, moment: string, importance = (musicState_RULES.moments as Record<string, number>)[moment] ?? 50): void {
  if (importance <= state.importance) return;
  state.moment = moment;
  state.importance = Math.min(100, importance);
}

/** Asks for a remembered tune as the next phrase: a memory's id, or the most important one of a moment. False if there is none. */
export function musicScore_ask(state: MusicState, which: number | string): boolean {
  const found = state.memories.filter((m) => m.id === which || m.moment === which).sort((a, b) => b.importance - a.importance || a.id - b.id)[0];
  if (found) state.asked = found.id;
  return found !== undefined;
}

/**
 * How loud a player plays everything (%), while the loudest voice this listener hears is at `voice` (0–100).
 * For players only: each browser hears its own voices, so this never touches the notes or the state.
 */
export function musicScore_duck(params: MusicStateParams, voice: number): number {
  const { voiceFrom, most } = musicState_RULES.duck;
  return voice < voiceFrom ? 100 : 100 - Math.floor((musicScore_clean(params).voiceDuck * most) / 100);
}

/** Beats per minute, in tenths. */
export function musicScore_bpm10(state: MusicState): number {
  const [slow, fast] = musicState_RULES.tempo.bpm;
  return Math.max(10, 10 * slow + Math.floor(((fast - slow) * state.now.tempo) / 10));
}

export function musicScore_stepMs(state: MusicState): number {
  return Math.floor(300000 / musicScore_bpm10(state));
}

/** Whole numbers from 0 to 100, whatever comes in. */
function musicScore_clean(params: MusicStateParams): MusicStateParams {
  const clean = { ...musicState_PARAMS };
  for (const key of Object.keys(clean) as (keyof MusicStateParams)[]) clean[key] = Math.max(0, Math.min(100, Math.round(params[key]) || 0));
  return clean;
}

/** The sliding parameters go a little toward their target. */
function musicScore_glide(state: MusicState, params: MusicStateParams): void {
  const most = Math.max(1, musicState_RULES.tempo.glide);
  const { from, downSteps, upSteps } = musicState_RULES.change;
  const changing = new Set<string>();
  // Another instrument (a timbre far from the present one): the voice fades out on the old one, then in on the new one.
  for (const voice of ['melody', 'chord', 'bass'] as const) {
    const key = `${voice}Timbre` as const;
    if (Math.abs(params[key] - state.now[key]) < from) state.levels[voice] = Math.min(100, state.levels[voice] + Math.ceil(100 / Math.max(1, upSteps)));
    else {
      state.levels[voice] = Math.max(0, state.levels[voice] - Math.ceil(100 / Math.max(1, downSteps)));
      if (state.levels[voice] === 0) state.now[key] = params[key];
      changing.add(key);
    }
  }
  for (const key of Object.keys(state.now) as (keyof MusicState['now'])[]) if (!changing.has(key)) state.now[key] += Math.max(-most, Math.min(most, params[key] - state.now[key]));
}
