// @file Glue for the crew voice call: mesh links follow the crew, microphone, mute, and per-speaker effects from the game.
//
// Listens to the lobby socket by itself (crew updates and `voice` signals), so appSession only starts it and
// tells it when this browser leaves the crew. Solo never opens voice. Every 100 ms each speaker's effect
// numbers are recomputed from this browser's game state copy (appVoiceMix_params).
import type { ProtocolRoomState, ProtocolServerMessage } from '../../shared/protocol';
import { inputVoiceKey_start } from '../input/inputVoiceKey';
import { lobbySocket_subscribe } from '../net/lobbySocket';
import { voiceEffects_attach, voiceEffects_detach, voiceEffects_detachAll, voiceEffects_peerIds, voiceEffects_resume, voiceEffects_set } from '../net/voiceEffects';
import { voiceLink_closeAll, voiceLink_handleSignal, voiceLink_setEvents, voiceLink_setMic, voiceLink_sync } from '../net/voiceLink';
import { voiceMic_available, voiceMic_get, voiceMic_isMuted, voiceMic_setMuted } from '../net/voiceMic';
import { voiceButton_mount, voiceButton_show } from '../ui/voiceButton';
import { appFlight_isRunning, appFlight_state } from './appFlight';
import { appVoiceMix_params } from './appVoiceMix';

const UPDATE_MS = 100;

let myId = '';
let room: ProtocolRoomState | null = null;
let interference = 0;

export function appVoice_start(uiContainer: HTMLElement): void {
  voiceButton_mount(uiContainer, appVoice_toggleMute);
  inputVoiceKey_start(appVoice_toggleMute);
  voiceLink_setEvents({ onStream: voiceEffects_attach, onClose: voiceEffects_detach });
  lobbySocket_subscribe(appVoice_onServerMessage);
  // Browsers keep audio suspended until the page gets a click or a key.
  for (const kind of ['pointerdown', 'keydown'] as const) window.addEventListener(kind, voiceEffects_resume);
  window.setInterval(appVoice_update, UPDATE_MS);
}

/** This browser left the crew (or went solo): hang up everything. The microphone is kept for next time. */
export function appVoice_leave(): void {
  room = null;
  voiceLink_closeAll();
  voiceEffects_detachAll();
  appVoice_showButton();
}

/** Extra interference on top of the world's (planet core and storms, appVoiceMix): 0 = none, 1 = strongest. */
export function appVoice_setInterference(level: number): void {
  interference = Math.max(0, Math.min(1, level));
}

export function appVoice_toggleMute(): void {
  if (!voiceMic_available()) return;
  voiceMic_setMuted(!voiceMic_isMuted());
  appVoice_showButton();
}

function appVoice_onServerMessage(message: ProtocolServerMessage): void {
  switch (message.t) {
    case 'joined':
      myId = message.you;
      void voiceMic_get().then((track) => {
        voiceLink_setMic(track);
        appVoice_showButton();
      });
      appVoice_applyRoom(message.room);
      break;
    case 'room':
      if (room) appVoice_applyRoom(message.room);
      break;
    case 'signal':
      if (message.data.voice && room && appVoice_others(room).includes(message.from)) voiceLink_handleSignal(message.from, message.data);
      break;
    default:
      break;
  }
}

function appVoice_applyRoom(next: ProtocolRoomState): void {
  room = next;
  voiceLink_sync(myId, appVoice_others(next));
  appVoice_showButton();
}

/** Everyone else in the crew who is online: one voice link each. */
function appVoice_others(crew: ProtocolRoomState): string[] {
  return crew.members.filter((m) => m.online && m.id !== myId).map((m) => m.id);
}

function appVoice_update(): void {
  const state = appFlight_isRunning() ? appFlight_state() : null;
  for (const peerId of voiceEffects_peerIds()) voiceEffects_set(peerId, appVoiceMix_params(state, myId, peerId, interference));
}

function appVoice_showButton(): void {
  voiceButton_show({ visible: room !== null, hasMic: voiceMic_available(), muted: voiceMic_isMuted() });
}
