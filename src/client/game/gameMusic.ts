// @file The music in the game: the score's state inside the game state, steered by the game parameters (gameMood), the same notes on the same tick in every browser.
//
// The host measures the game once per window (the time between keyframes) and the values count from the NEXT window on.
// So every guest has them in a keyframe before they are needed, and composes the same steps by itself: nothing but the
// keyframe carries music. A guest that missed one plays on with the old values and is right again at the next keyframe.
// The music follows header.tick, so it goes on while the game is paused or over. Until the first player gets out of the
// ship (header.musicStart) it is composed but not heard: robots, warps and leaps keep its time. Then it begins from its start.
import { config_KEYFRAME_TICKS, config_TICK_RATE_HZ } from '../../shared/config';
import { gameShip_isAboard } from './gameShip';
import type { GameState } from './gameState';
import { gameState_playerThing } from './gameState';
import type { GameMood, GameMoodMoment, GameMoodValues } from './gameMood';
import { gameMood_CONFIG, gameMood_NAMES, gameMood_calm, gameMood_count, gameMood_measure, gameMood_new, gameMood_scene, gameMood_synth, gameMood_watch } from './gameMood';
import { musicScore_moment, musicScore_new, musicScore_tick } from './musicScore';
import type { MusicGrid } from './musicGrid';
import { musicGrid_bar, musicGrid_nearest, musicGrid_of } from './musicGrid';
import type { MusicState, MusicStateNote, MusicStateParams, MusicStateScene } from './musicState';
import { musicState_PARAMS, musicState_RULES, musicState_SCENES } from './musicState';

/** A note is heard this many ticks after the tick it is composed on (ticks arrive a little early or late). */
export const gameMusic_HEARD_TICKS = 4;
const TICK_MS = 1000 / config_TICK_RATE_HZ;
/** From the start of the music's last tick (during a tick: the one before) to a note in it being heard, as this tick counts. */
const HEARD = (gameMusic_HEARD_TICKS - 1) * TICK_MS;
const WINDOW = config_KEYFRAME_TICKS;
/** Notes nobody plays (tests, a silent browser) are dropped past this. */
const MOST_NOTES = 400;
/** Never replays more than this many ticks to catch up (a minute). */
const MOST_BEHIND = 1200;

export interface GameMusicNote {
  tick: number;
  note: MusicStateNote;
}

export interface GameMusic {
  /** The last header.tick it has composed. */
  tick: number;
  /** The tick it began to be heard on (header.musicStart); 0 = silent still. */
  start: number;
  score: MusicState;
  /** A step of the score began on that tick: the robots act. */
  beat: boolean;
  mood: GameMood;
  /** The composition asked for, since which tick, and the one before. */
  scene: MusicStateScene;
  since: number;
  was: MusicStateScene;
  /** The game parameters of this window and of the next, and the moment that starts with the next ('' none). */
  now: GameMoodValues;
  next: GameMoodValues;
  nextMoment: string;
  /** The most important moment of this window so far. */
  moment: string;
  /** Composed and not taken by the player yet. Never sent. */
  notes: GameMusicNote[];
}

export function gameMusic_new(seed: number, tick = 0): GameMusic {
  const now = gameMood_calm();
  return { tick, start: 0, score: musicScore_new(seed, gameMusic_params(now)), beat: false, mood: gameMood_new(), scene: '', since: 0, was: '', now, next: { ...now }, nextMoment: '', moment: '', notes: [] };
}

/** The score's parameters for these game parameters: the tuned value (musicParams.config.json) plus what each tie adds. */
export function gameMusic_params(values: GameMoodValues): MusicStateParams {
  const params = { ...musicState_PARAMS };
  for (const name of gameMood_NAMES) {
    for (const [to, { at0, at100 }] of Object.entries(gameMood_CONFIG.ties[name]) as [keyof MusicStateParams, { at0: number; at100: number }][]) {
      params[to] += at0 + Math.trunc(((at100 - at0) * values[name]) / 100);
    }
  }
  for (const to of Object.keys(params) as (keyof MusicStateParams)[]) params[to] = Math.max(0, Math.min(100, params[to]));
  return params;
}

/**
 * Everyone, each tick before its music: the scene the host asks for and the place's instrument, at once instead of with the
 * next window, so that it starts to change at take-off. A guest that lost that packet is a step late in loudness only, until the next keyframe.
 */
export function gameMusic_place(music: GameMusic, header: GameState['header']): void {
  gameMusic_begin(music, header);
  const scene = musicState_SCENES[header.musicScene] ?? '';
  if (scene !== music.scene) Object.assign(music, { was: music.scene, scene, since: header.musicSceneTick });
  const synth = gameMood_synth(header);
  if (music.now.synthPlace === synth && music.next.synthPlace === synth) return;
  music.now.synthPlace = music.next.synthPlace = synth;
  if (music.score.step > 0) return;
  const { melodyTimbre, chordTimbre, bassTimbre } = gameMusic_params(music.now); // nothing has sounded: it starts with it
  Object.assign(music.score.now, { melodyTimbre, chordTimbre, bassTimbre });
}

/** Heard from now on, from its beginning, on the same tick for everyone: whoever learns of it late composes from there. */
function gameMusic_begin(music: GameMusic, { musicStart, seed }: GameState['header']): void {
  if (musicStart === 0 || music.start !== 0) return;
  gameMusic_follow(music, musicStart - 1); // silent; the windows' values up to there
  Object.assign(music, { start: musicStart, tick: musicStart - 1, score: musicScore_new(seed, gameMusic_params(music.now)) });
}

/** Host, every running tick, before the players' keys are remembered. */
export function gameMusic_count(state: GameState): void {
  if (state.music) gameMood_count(state, state.music.mood);
}

/** Host, at the end of every tick (also paused or over). `from`: the tick's first event. */
export function gameMusic_tick(state: GameState, from: number): void {
  const { music, header } = state;
  if (!music) return;
  if (header.musicStart === 0 && gameMusic_isOut(state)) header.musicStart = header.tick;
  const scene = musicState_SCENES.indexOf(gameMood_scene(state, musicState_SCENES[header.musicScene] ?? ''));
  if (scene !== header.musicScene) Object.assign(header, { musicScene: scene, musicSceneTick: header.tick });
  gameMusic_place(music, header);
  gameMusic_follow(music, header.tick);
  gameMusic_note(music, gameMood_watch(state, music.mood, from));
  if (header.tick % WINDOW !== 0) return;
  const { values, moments } = gameMood_measure(state, music.mood, WINDOW);
  gameMusic_note(music, moments);
  music.next = values;
  music.nextMoment = music.moment;
  music.moment = '';
}

/** A player (not an NPC mate) is out of the ship, and the game has begun. */
function gameMusic_isOut(state: GameState): boolean {
  if (state.header.intro !== 0) return false;
  return [...state.players.keys()].some((id) => {
    const astro = gameState_playerThing(state, id);
    return !!astro && !gameShip_isAboard(state, astro);
  });
}

/** Keeps the most important moment of the window. */
function gameMusic_note(music: GameMusic, moments: GameMoodMoment[]): void {
  const weight = musicState_RULES.moments as Record<string, number>;
  for (const moment of moments) if ((weight[moment] ?? 0) > (weight[music.moment] ?? 0)) music.moment = moment;
}

/** Composes up to a tick with the values it knows (guests; the host too, one tick at a time). */
export function gameMusic_follow(music: GameMusic, tick: number): void {
  if (tick - music.tick > MOST_BEHIND) music.tick = tick - 1;
  while (music.tick < tick) {
    music.tick++;
    if (music.tick % WINDOW === 0) {
      music.now = { ...music.next };
      if (music.nextMoment) musicScore_moment(music.score, music.nextMoment);
      music.nextMoment = '';
    }
    const step = music.score.step;
    for (const note of musicScore_tick(music.score, gameMusic_params(music.now), music.tick >= music.since ? music.scene : music.was)) if (music.start > 0) music.notes.push({ tick: music.tick, note });
    music.beat = music.score.step !== step;
  }
  if (music.notes.length > MOST_NOTES) music.notes.splice(0, music.notes.length - MOST_NOTES);
}

/** Host, during a tick (before its music): what should happen in about this many ticks falls on a step as heard if it happens in this many. */
export function gameMusic_ticksToStep(music: GameMusic, about: number): number {
  const grid = { ...musicGrid_of(music.score, gameMusic_params(music.now), 0), every: 2 as const };
  return Math.round((musicGrid_nearest(grid, about * TICK_MS - HEARD) + HEARD) / TICK_MS);
}

/** The same for the start of a bar as heard, `offsetMs` later (or before): the first in at least `about` ticks, or the nearest to that. */
export function gameMusic_ticksToBar(music: GameMusic, about: number, offsetMs: number, which: 'after' | 'nearest'): number {
  const grid = musicGrid_of(music.score, gameMusic_params(music.now), 0);
  return Math.round((musicGrid_bar(music.score, grid, about * TICK_MS - HEARD - offsetMs, which) + HEARD + offsetMs) / TICK_MS);
}

/** When what ends on a bar's start (moved by `offsetMs`) in about this many ticks is heard to end, exactly: milliseconds on the grid's clock. For players, between ticks. */
export function gameMusic_barTime(score: MusicState, grid: MusicGrid, about: number, offsetMs: number): number {
  return musicGrid_bar(score, grid, about * TICK_MS - HEARD - offsetMs, 'nearest') + offsetMs;
}

/** Guest: the host's music from a keyframe takes over from its own; the notes still to play are its own, none twice and none lost. `header`: the newer of the two copies'. */
export function gameMusic_join(own: GameMusic, host: GameMusic, header: GameState['header']): GameMusic {
  for (const music of [own, host]) gameMusic_begin(music, header);
  const tick = Math.max(own.tick, host.tick);
  const { scene, since, was } = own.since > host.since ? own : host; // the news either has
  for (const music of [own, host]) Object.assign(music, { scene, since, was });
  gameMusic_follow(own, tick);
  gameMusic_follow(host, tick);
  host.notes = own.notes;
  return host;
}

export function gameMusic_takeNotes(music: GameMusic): GameMusicNote[] {
  const notes = music.notes;
  music.notes = [];
  return notes;
}

/** For the keyframe (and so for saves): everything but the notes. */
export function gameMusic_write(music: GameMusic | null): string {
  return music ? JSON.stringify({ ...music, notes: [] }) : '';
}

/** Missing (old saves) or unreadable: new music from the seed. Fields added later start as new. */
export function gameMusic_read(text: string, seed: number, tick: number): GameMusic {
  const fresh = gameMusic_new(seed, tick);
  try {
    const read = JSON.parse(text) as GameMusic;
    if (!Number.isSafeInteger(read.tick) || !Number.isSafeInteger(read.score.phase) || !Array.isArray(read.score.memories)) return fresh;
    return {
      ...fresh, ...read, notes: [],
      score: { ...fresh.score, ...read.score }, mood: { ...fresh.mood, ...read.mood }, now: { ...fresh.now, ...read.now }, next: { ...fresh.next, ...read.next },
    };
  } catch {
    return fresh;
  }
}
