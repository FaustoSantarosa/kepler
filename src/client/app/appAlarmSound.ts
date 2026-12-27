// @file The sounds of an emergency: a flare's launch and its soft pulse while it glows, heard from far away; and this player's own heartbeat while hurt, unless the music is already beating (the score's scene for a hurt crew).
import type { PeerProtocolEvent } from '../../shared/peerProtocol';
import { gameAlarm_of } from '../game/gameAlarm';
import { gameEvents_KIND } from '../game/gameEvents';
import { gameFlare_list } from '../game/gameFlare';
import type { GameState, GameStateThing } from '../game/gameState';
import { lifeSound_CONFIG, lifeSound_flare } from '../game/lifeSound';
import type { MusicGridSound } from '../game/musicGrid';
import { musicGrid_BASE_PITCH } from '../game/musicGrid';
import { appBeat_music, appBeat_now } from './appBeat';
import { appSound_now, appSound_play } from './appSound';
import { appVoiceMix_cellsApart } from './appVoiceMix';

/** A flare's sound for the score's grid (appOutside plays it). */
export interface AppAlarmSoundFlare {
  maker: string;
  volume: number;
  sound: () => MusicGridSound;
}

/** The pulse each glowing flare (by who fired it) sounded last. */
let pulses = new Map<number, number>();

/** What the flares sound like in this frame, from where this player is. */
export function appAlarmSound_flares(state: GameState, me: GameStateThing, cell: number, events: readonly PeerProtocolEvent[]): AppAlarmSoundFlare[] {
  const { pulseTicks, nearCells, farCells } = lifeSound_CONFIG.flare;
  const fired = new Set(events.filter((e) => e.kind === gameEvents_KIND.flare).map((e) => e.a));
  const list: AppAlarmSoundFlare[] = [];
  const now = new Map<number, number>();
  for (const flare of me.body === state.here ? gameFlare_list(state) : []) {
    const pulse = Math.floor(flare.age / pulseTicks);
    now.set(flare.id, pulse);
    const launched = fired.has(flare.id);
    // One already glowing when this browser first sees it waits for its next pulse.
    if (!launched && (pulse === 0 || pulse === (pulses.get(flare.id) ?? pulse))) continue;
    // Through a cave's roof it is not heard.
    const heard = me.holder !== 0 || me.layer === flare.layer ? (farCells - appVoiceMix_cellsApart(state, cell, flare.cell)) / Math.max(1, farCells - nearCells) : 0;
    list.push({ maker: `flare ${flare.id}`, volume: Math.round(100 * Math.max(0, Math.min(1, heard))), sound: () => lifeSound_flare(launched ? 'launch' : 'pulse') });
  }
  pulses = now;
  return list;
}

/** When in a beat its two thumps are (hudAlarm's curve beats at the same moments), and how loud the second is. */
const THUMPS: readonly (readonly [number, number])[] = [[0, 1], [0.25, 0.6]];
let last = 0;

/** Each frame: the thumps passed since the last one, at once (they follow the screen's beat, not the grid). */
export function appAlarmSound_heart(state: GameState, me: GameStateThing): void {
  const [from, to] = [last, appBeat_now()];
  last = to;
  const when = appSound_now();
  const still = state.header.paused !== 0 || state.header.gameOver !== 0;
  if (when === null || still || me.health <= 0 || to <= from || to - from > 0.5 || gameAlarm_of(state, me) !== 'hurt' || appBeat_music()) return;
  const { volume, pitch, lengthMs } = lifeSound_CONFIG.heart;
  for (const [at, loud] of THUMPS) {
    if (Math.floor(to - at) === Math.floor(from - at)) continue;
    appSound_play({ at: 0, voice: 'outside', sound: 'kick', pitch: musicGrid_BASE_PITCH + pitch, volume: Math.round(volume * loud), cuts: false, lengthMs }, when);
  }
}
