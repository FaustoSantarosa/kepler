// @file Glue for the in-flight overlays: the HUD (appHudView builds its view), pause menu, key bindings screen, game-over panel.
import { appActions_note } from './appActions';
import { peerProtocol_CHECK, peerProtocol_KEY } from '../../shared/peerProtocol';
import type { PeerProtocolEvent, PeerProtocolKeyName } from '../../shared/peerProtocol';
import { gameCrew_name } from '../game/gameCrew';
import { gameEvents_KIND } from '../game/gameEvents';
import type { GameState } from '../game/gameState';
import type { InputKeysBindings } from '../input/inputKeys';
import { inputVoiceKey_CODE } from '../input/inputVoiceKey';
import { inputKeys_DEFAULT_BINDINGS, inputKeys_bindings, inputKeys_captureNext, inputKeys_rebound, inputKeys_setBindings } from '../input/inputKeys';
import { hudScreen_bandHeight, hudScreen_hide, hudScreen_show } from '../ui/hudScreen';
import type { PauseScreenActions, PauseScreenCheckView } from '../ui/pauseScreen';
import { pauseScreen_hide, pauseScreen_isOpen, pauseScreen_showControls, pauseScreen_showGameOver, pauseScreen_showPause } from '../ui/pauseScreen';
import type { UiTextId } from '../ui/uiText';
import { appFlight_blockKeys, appFlight_invertPitch, appFlight_isHost, appFlight_setInvertPitch, appFlight_myId, appFlight_pulseKeys, appFlight_state, appFlight_takeEvents } from './appFlight';
import { renderQuality_mode } from '../render/renderQuality';
import { renderViewport_setBottom } from '../render/renderViewport';
import { appQuality_next } from './appQuality';
import { appCheck_decide, appCheck_open } from './appCheck';
import { appHurt_frame, appHurt_note } from './appHurt';
import { appOutside_frame } from './appOutside';
import { appMusic_setVolume, appMusic_volumes } from './appMusic';
import { appBubbles_say } from './appBubbles';
import { appTales_meet, appTales_tell } from './appTales';
import { appHudView_build, appHudView_said } from './appHudView';
import { appIntro_frame } from './appIntro';
import { localMemory_getBindings, localMemory_getInvertPitch, localMemory_setBindings, localMemory_setInvertPitch } from './localMemory';

export interface AppHudContext {
  canAbort: boolean;
  canLeave: boolean;
}

const KEY_LABELS: Record<PeerProtocolKeyName, UiTextId> = {
  forward: 'keyForward', back: 'keyBack', left: 'keyLeft', right: 'keyRight', turnLeft: 'keyTurnLeft', turnRight: 'keyTurnRight',
  jump: 'keyJump', leftHand: 'keyLeftHand', rightHand: 'keyRightHand', pause: 'keyPause',
};

let controlsOpen = false;
let capturing = '';
/** The microphone's key was pressed for a game key: refused, still waiting for another. */
let refused = false;

export function appHud_loadBindings(): void {
  const saved = localMemory_getBindings();
  if (saved) inputKeys_setBindings(saved as InputKeysBindings);
  appFlight_setInvertPitch(localMemory_getInvertPitch());
}

/** The pause-panel buttons that only need the hud (others come from appSession). */
export function appHud_actions(rest: Pick<PauseScreenActions, 'onAbort' | 'onLeave' | 'onSave' | 'onMail' | 'onSaveFinal' | 'onBackToRoom'>): PauseScreenActions {
  return {
    ...rest,
    onReady: () => appFlight_pulseKeys(peerProtocol_KEY.pause),
    onControls: () => (controlsOpen = true),
    onInvertPitch: () => {
      const next = !appFlight_invertPitch();
      appFlight_setInvertPitch(next);
      localMemory_setInvertPitch(next);
    },
    onRefresh: () => location.reload(),
    onCheckDecide: appCheck_decide,
    onQuality: appQuality_next,
    onVolume: appMusic_setVolume,
    onCloseControls: () => {
      controlsOpen = false;
      appHud_capture('');
    },
    onResetKeys: () => {
      appHud_capture('');
      inputKeys_setBindings(inputKeys_DEFAULT_BINDINGS);
      localMemory_setBindings(null);
    },
    onRebind: (key) => appHud_capture(key as PeerProtocolKeyName),
  };
}

/** Waits for the new key of a game key ('' = stop waiting). One in use swaps the two; the microphone's is refused. */
function appHud_capture(key: PeerProtocolKeyName | '', again = false): void {
  capturing = key;
  refused = again;
  inputKeys_captureNext(key === '' ? null : (code) => {
    if (code === inputVoiceKey_CODE) return appHud_capture(key, true);
    const next = inputKeys_rebound(inputKeys_bindings(), key, code);
    inputKeys_setBindings(next);
    localMemory_setBindings(next);
    appHud_capture('');
  });
}

/** Each frame: updates the overlays from the state (HUD ~6 times a second). */
export function appHud_frame(time: number, context: AppHudContext): void {
  const state = appFlight_state();
  appIntro_frame(state);
  if (!state) {
    hudScreen_hide();
    renderViewport_setBottom(0);
    if (pauseScreen_isOpen()) pauseScreen_hide();
    appFlight_blockKeys(false);
    return;
  }
  const events = appFlight_takeEvents();
  appOutside_frame(state, events);
  const me = state.players.get(appFlight_myId());
  for (const event of events) {
    if (event.kind === gameEvents_KIND.damage && event.a === me?.thingId) appHurt_note(event);
    else appActions_note(event);
    appHud_event(state, event);
  }
  appHurt_frame();
  const check = appHud_check(state);

  if (controlsOpen) {
    const bindings = inputKeys_bindings();
    pauseScreen_showControls({
      rows: (Object.keys(KEY_LABELS) as PeerProtocolKeyName[]).map((key) => ({ key, label: KEY_LABELS[key], codes: bindings[key] })),
      micCode: inputVoiceKey_CODE,
      capturing,
      refused,
      invertPitch: appFlight_invertPitch(),
    });
  } else if (state.header.gameOver) {
    pauseScreen_showGameOver({ deadName: gameCrew_name(state, state.header.deadThingId) || '?', minutes: appHud_minutes(state), isHost: appFlight_isHost() && context.canAbort, canLeave: context.canLeave });
  } else if (state.header.paused || check?.role === 'refresh') { // left out of a running game: the way back stays on screen
    pauseScreen_showPause({
      robotName: state.robotName,
      players: [...state.players.values()].map((p) => ({ name: p.name, ready: p.ready === 1, isYou: p.id === me?.id })),
      canAbort: context.canAbort,
      canLeave: context.canLeave,
      readyCode: inputKeys_bindings().pause[0] ?? '',
      quality: renderQuality_mode(),
      volumes: appMusic_volumes(),
      check,
    });
  } else if (pauseScreen_isOpen()) {
    pauseScreen_hide();
  }
  appFlight_blockKeys(controlsOpen);

  const view = me ? appHudView_build(state, me.id, appHud_minutes(state), time) : null;
  if (view) hudScreen_show(view);
  renderViewport_setBottom(hudScreen_bandHeight());
}

/** Who does not have the host's world, as the pause panel shows it to this player. */
function appHud_check(state: GameState): PauseScreenCheckView | null {
  const { reason, decision } = peerProtocol_CHECK;
  const open = appCheck_open();
  const mine = open.some((f) => f.id === appFlight_myId());
  const shown = mine ? open.filter((f) => f.id === appFlight_myId()) : open.filter((f) => f.decision === decision.none);
  if (shown.length === 0) return null;
  return {
    rows: shown.map((f) => ({
      name: state.players.get(f.id)?.name ?? '?',
      reason: f.reason === reason.world ? 'checkWorld' : f.reason === reason.version ? 'checkVersion' : 'checkSilent',
    })),
    role: mine ? 'refresh' : appFlight_isHost() ? 'decide' : 'wait',
  };
}

/** Whole minutes survived (paused time excluded). */
export function appHud_minutes(state: GameState): number {
  return Math.floor(state.header.activeTicks / 20 / 60);
}

/** Events the HUD reacts to: speech goes to the bubbles and to the comm bars of the crew's NPCs and of every robot. */
function appHud_event(state: GameState, event: PeerProtocolEvent): void {
  if (event.kind === gameEvents_KIND.comm) return appHudView_said(state, event);
  if (event.kind === gameEvents_KIND.meet) return appTales_meet(state, event);
  if (event.kind !== gameEvents_KIND.say && event.kind !== gameEvents_KIND.tell) return;
  if (event.kind === gameEvents_KIND.tell) return appTales_tell(state, event);
  appBubbles_say(state, event);
  appHudView_said(state, event);
}
