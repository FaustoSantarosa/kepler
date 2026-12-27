// @file Glue for the sound of a flight: hands the score's notes to the player at steady times, lowers music and sounds while someone talks, makes the music echo in space and caves, keeps this player's three volumes.
//
// The notes come from the game state (game/gameMusic), the same in every browser; when they sound, how loud, and which
// voices lower them is each browser's own.
import { config_TICK_RATE_HZ } from '../../shared/config';
import { gameCave_LAYER, gameCave_carrierLayer } from '../game/gameCave';
import { gameMusic_HEARD_TICKS, gameMusic_params, gameMusic_takeNotes } from '../game/gameMusic';
import { gameShip_isAboard } from '../game/gameShip';
import type { GameState } from '../game/gameState';
import { gameState_playerThing } from '../game/gameState';
import type { MusicGrid } from '../game/musicGrid';
import { musicGrid_of } from '../game/musicGrid';
import { musicScore_duck } from '../game/musicScore';
import type { MusicState } from '../game/musicState';
import { musicState_RULES } from '../game/musicState';
import { voiceEffects_heard, voiceEffects_micLevel, voiceEffects_peerIds, voiceEffects_setVolume } from '../net/voiceEffects';
import { voiceMic_track } from '../net/voiceMic';
import { appFlight_myId, appFlight_state } from './appFlight';
import { appSound_echo, appSound_now, appSound_play, appSound_resume, appSound_setVolume, appSound_stop, appSound_talk } from './appSound';
import { localMemory_getVolumes, localMemory_setVolumes } from './localMemory';

/** Ticks arrive a little early or late (timers, the network): notes sound this many seconds after theirs. */
const DELAY = gameMusic_HEARD_TICKS / config_TICK_RATE_HZ;
/** Further off than this, the clock jumps instead of sliding. */
const JUMP = 0.3;
const SLIDE = 0.02;
const EVERY_MS = 25;

/** This player's volumes, 0–100: the crew's voices, the score, the sounds outside. */
export type AppMusicVolumes = { comm: number; radio: number; outside: number };
let volumes: AppMusicVolumes = { comm: 100, radio: 100, outside: 100 };
/** The audio time of tick 0. */
let zero = 0;
let playing = false;
let seenTick = -1;
/** Where this player hears the music, as far as its echo goes ('' = not known yet). */
type Place = 'ground' | 'cave' | 'space';
let place: Place | '' = '';

export function appMusic_start(): void {
  volumes = { ...volumes, ...localMemory_getVolumes() };
  appMusic_apply();
  for (const kind of ['pointerdown', 'keydown'] as const) window.addEventListener(kind, appSound_resume);
  window.setInterval(appMusic_update, EVERY_MS);
}

export function appMusic_volumes(): AppMusicVolumes {
  return volumes;
}

export function appMusic_setVolume(which: keyof AppMusicVolumes, volume: number): void {
  volumes = { ...volumes, [which]: Math.max(0, Math.min(100, Math.round(volume))) };
  appMusic_apply();
  localMemory_setVolumes(volumes);
}

/** The score's grid now, its state, and the audio time (seconds) the grid's milliseconds count from; null while no music plays. */
export function appMusic_clock(eighthAboveBpm: number): { grid: MusicGrid; score: MusicState; origin: number } | null {
  const music = appFlight_state()?.music;
  if (!music || !playing) return null;
  return { grid: musicGrid_of(music.score, gameMusic_params(music.now), eighthAboveBpm), score: music.score, origin: zero + music.tick / config_TICK_RATE_HZ };
}

function appMusic_apply(): void {
  voiceEffects_setVolume((volumes.comm / 100) ** 2);
  appSound_setVolume('radio', volumes.radio);
  appSound_setVolume('outside', volumes.outside);
}

/** The echo of the place: it comes in with the take-off, goes with the landing, and quicker in and out of a cave. */
function appMusic_echo(state: GameState): void {
  const me = gameState_playerThing(state, appFlight_myId());
  if (!me) return;
  const layer = me.holder === 0 ? me.layer : gameCave_carrierLayer(state, me);
  const here: Place = state.header.shipMode !== 0 && gameShip_isAboard(state, me) ? 'space' : layer === gameCave_LAYER ? 'cave' : 'ground';
  if (here === place) return;
  const { takeOffMs, landingMs, caveMs } = musicState_RULES.reverb;
  const ms = place === '' ? 0 : here === 'space' ? takeOffMs : place === 'space' ? landingMs : caveMs;
  if (appSound_echo(here === 'ground' ? 0 : 100, ms)) place = here;
}

function appMusic_update(): void {
  const state = appFlight_state();
  const music = state?.music ?? null;
  const now = appSound_now();
  if (!state || !music) {
    if (playing) appSound_stop();
    playing = false;
    place = '';
    seenTick = -1;
    return;
  }
  const notes = gameMusic_takeNotes(music); // also while sound is off: they are gone
  if (now === null) return;
  appMusic_echo(state);
  const params = gameMusic_params(music.now);
  const mine = voiceEffects_peerIds().length > 0 ? voiceEffects_micLevel(voiceMic_track()) : 0; // alone, nobody to talk to
  appSound_talk(Math.round(Math.max(voiceEffects_heard(), mine) * 100), (voice) => musicScore_duck(params, voice));
  if (music.tick !== seenTick) {
    seenTick = music.tick;
    const off = now + DELAY - music.tick / config_TICK_RATE_HZ - zero;
    zero += !playing || Math.abs(off) > JUMP ? off : off * SLIDE;
    playing = true;
  }
  for (const { tick, note } of notes) appSound_play(note, zero + tick / config_TICK_RATE_HZ + note.at / 1000);
}
