// @file The running flight in this browser: the host simulates and broadcasts, a guest keeps a copy and sends keys; handover.
//
// Host:  every tick -> own keys + guests' latest keys -> gameStep -> motion (fast, only the guest's planet) + events
//        (reliable) to all guests;
//        a keyframe (reliable) every config_KEYFRAME_TICKS and to each guest whose link opens.
// Guest: every tick -> own keys to the host. Keeps a full copy of the state from keyframes + motion + events.
// If the host drops, the server names a new host; that guest carries on from its copy.
import { config_KEYFRAME_TICKS, config_TICK_RATE_HZ } from '../../shared/config';
import type { PeerProtocolEvent } from '../../shared/peerProtocol';
import { peerProtocol_KEY, peerProtocol_decode, peerProtocol_encode } from '../../shared/peerProtocol';
import { gameRandom_newSeed } from '../game/gameRandom';
import type { GameSetupPlayer } from '../game/gameSetup';
import { gameSetup_aboard, gameSetup_atCave, gameSetup_new } from '../game/gameSetup';
import type { GameState } from '../game/gameState';
import { gameState_SLOT } from '../game/gameState';
import { gamePause_pause } from '../game/gamePause';
import { gameStep_tick } from '../game/gameStep';
import type { GameSyncReplica, GameSyncTracker } from '../game/gameSync';
import { gameSync_applyEvents, gameSync_applyMotion, gameSync_fromKeyframe, gameSync_keyframe, gameSync_motion, gameSync_motionFor, gameSync_replica, gameSync_tracker } from '../game/gameSync';
import { gamePlanets_focus, gamePlanets_of } from '../game/gamePlanets';
import { inputKeys_read } from '../input/inputKeys';
import { peerLink_broadcast, peerLink_send } from '../net/peerLink';

export type AppFlightPlayer = GameSetupPlayer;

export interface AppFlightOptions {
  difficulty: number;
  crewName: string;
  /** World seed (test flag ?seed); random when missing. */
  seed?: number | null;
  /** Test flag ?inmortal: crew astronauts cannot die. */
  immortal?: boolean;
  /** Test flag ?infinite: crew meters and the crew ship stay full. */
  infinite?: boolean;
  /** Test flag &aboard: the crew starts in the ship. */
  aboard?: boolean;
  /** Test flag &cave: the crew starts on the rim of a cave's hole. */
  cave?: boolean;
  /** Test flag &body: the planet or moon (system index) a new flight starts on; null = the landing planet. */
  body?: number | null;
  /** Test flag &npc: NPC astronauts in the crew. */
  npc?: number;
  /** A loaded game (time machine) instead of a new world. */
  loaded?: GameState;
}

let role: 'host' | 'guest' | null = null;
let myId = '';
let hostId = '';
let state: GameState | null = null;
let tracker: GameSyncTracker = gameSync_tracker();
let replica: GameSyncReplica = gameSync_replica();
let idleIds = new Set<string>();
let tickTimer = 0;
/** Events since the UI last asked (for the log, sounds, game over). */
let pendingEvents: PeerProtocolEvent[] = [];
/** Set by the app (pause menu, keys screen) to stop this browser's keys reaching the game. */
let keysBlocked = false;
let pulsedKeys = 0;
let lastPlanetBody = -1;

export function appFlight_isRunning(): boolean {
  return role !== null;
}

export function appFlight_state(): GameState | null {
  return state;
}

export function appFlight_myId(): string {
  return myId;
}

export function appFlight_isHost(): boolean {
  return role === 'host';
}

export function appFlight_blockKeys(blocked: boolean): void {
  keysBlocked = blocked;
}

export function appFlight_startAsHost(me: string, players: AppFlightPlayer[], options: AppFlightOptions): void {
  appFlight_stop();
  myId = me;
  state = options.loaded ?? gameSetup_new(options.seed ?? gameRandom_newSeed(), options.difficulty, players, options.crewName, options.body ?? -1, options.npc ?? 0);
  if (options.immortal) state.header.immortal = 1;
  if (options.infinite) state.header.infinite = 1;
  if (options.cave && !options.loaded) gameSetup_atCave(state);
  if (options.aboard && !options.loaded) gameSetup_aboard(state);
  gamePlanets_focus(state, me);
  appFlight_setRole('host', me);
  peerLink_broadcast(peerProtocol_encode(gameSync_keyframe(state)), true);
}

export function appFlight_startAsGuest(me: string, host: string): void {
  appFlight_stop();
  myId = me;
  appFlight_setRole('guest', host);
}

/** Called whenever the crew's host may have changed during a flight. */
export function appFlight_setHost(newHostId: string, players: AppFlightPlayer[]): void {
  if (!role || newHostId === hostId) return;
  if (newHostId === myId) {
    if (!state) state = gameSetup_new(gameRandom_newSeed(), 1, players, ''); // never got a keyframe: start fresh
    gamePlanets_focus(state, myId);
    appFlight_setRole('host', myId);
    peerLink_broadcast(peerProtocol_encode(gameSync_keyframe(state)), true);
  } else {
    appFlight_setRole('guest', newHostId);
  }
}

/** Members currently offline. Their characters keep existing but get no keys. A new disconnect pauses the game. */
export function appFlight_setIdle(ids: string[]): void {
  const next = new Set(ids);
  const someoneDropped = ids.some((id) => !idleIds.has(id));
  idleIds = next;
  if (someoneDropped && role === 'host' && state) gamePause_pause(state);
}

/** Adds key bits to this browser's next tick only (a click on "Ready" = a P press). */
export function appFlight_pulseKeys(bits: number): void {
  pulsedKeys |= bits;
}

/** A link to a guest just opened: it needs the whole state now. */
export function appFlight_onPeerOpen(peerId: string): void {
  if (role === 'host' && state) peerLink_send(peerId, peerProtocol_encode(gameSync_keyframe(state)), true);
}

export function appFlight_onPeerMessage(peerId: string, data: Uint8Array): void {
  const message = peerProtocol_decode(data);
  if (!message) return;
  if (role === 'host' && state) {
    if (message.t !== 'input') return;
    const player = state.players.get(peerId);
    if (player && !idleIds.has(peerId)) player.keys = message.keys;
    return;
  }
  if (role !== 'guest' || peerId !== hostId) return;
  if (message.t === 'keyframe') {
    if (!state || message.header.tick >= state.header.tick || message.header.seed !== state.header.seed) state = gameSync_fromKeyframe(message);
    gamePlanets_focus(state, myId);
  } else if (message.t === 'motion' && state) {
    gameSync_applyMotion(state, replica, message);
    gamePlanets_focus(state, myId);
  } else if (message.t === 'events' && state) {
    gameSync_applyEvents(state, replica, message);
    pendingEvents.push(...message.events);
  }
}

export function appFlight_onPeerClosed(peerId: string): void {
  const player = state?.players.get(peerId);
  if (player) player.keys = 0;
}

/** Events since the last call (both roles). */
export function appFlight_takeEvents(): PeerProtocolEvent[] {
  const list = pendingEvents;
  pendingEvents = [];
  return list;
}

export function appFlight_stop(): void {
  window.clearInterval(tickTimer);
  role = null;
  hostId = '';
  state = null;
  tracker = gameSync_tracker();
  replica = gameSync_replica();
  idleIds = new Set();
  pendingEvents = [];
}

function appFlight_setRole(next: 'host' | 'guest', host: string): void {
  role = next;
  hostId = host;
  window.clearInterval(tickTimer);
  tickTimer = window.setInterval(next === 'host' ? appFlight_hostTick : appFlight_guestTick, 1000 / config_TICK_RATE_HZ);
}

/** Flying the ship with W/S and A/D swapped; the player's choice (Controls). */
let invertPitch = false;

export function appFlight_invertPitch(): boolean {
  return invertPitch;
}

export function appFlight_setInvertPitch(on: boolean): void {
  invertPitch = on;
}

function appFlight_myKeys(): number {
  let keys = (keysBlocked ? 0 : inputKeys_read()) | pulsedKeys;
  pulsedKeys = 0;
  if (invertPitch && appFlight_flyingAboard()) {
    keys = appFlight_swap(keys, peerProtocol_KEY.forward, peerProtocol_KEY.back);
    keys = appFlight_swap(keys, peerProtocol_KEY.left, peerProtocol_KEY.right);
  }
  return keys;
}

/** Two key bits exchanged. */
function appFlight_swap(keys: number, a: number, b: number): number {
  return (keys & ~(a | b)) | (keys & a ? b : 0) | (keys & b ? a : 0);
}

/** This browser's astronaut is aboard the flying ship (where W/S/A/D steer it). */
function appFlight_flyingAboard(): boolean {
  if (!state || state.header.shipMode !== 1) return false;
  const thing = state.things.get(state.players.get(myId)?.thingId ?? 0);
  return !!thing && thing.holder !== 0 && thing.slot === gameState_SLOT.aboard;
}

function appFlight_hostTick(): void {
  if (!state) return;
  const me = state.players.get(myId);
  if (me) me.keys = appFlight_myKeys();
  for (const id of idleIds) {
    const player = state.players.get(id);
    if (!player) continue;
    player.keys = 0;
    if (state.header.paused) player.ready = 1; // offline players never block the others
  }
  gameStep_tick(state);
  gamePlanets_focus(state, myId); // this browser draws its own player's planet
  const motion = gameSync_motion(state, tracker);
  for (const player of state.players.values()) {
    if (player.id !== myId) peerLink_send(player.id, peerProtocol_encode(gameSync_motionFor(state, motion, gamePlanets_of(state, player.id))), false);
  }
  if (state.events.length > 0) {
    peerLink_broadcast(peerProtocol_encode({ t: 'events', tick: state.header.tick, events: state.events }), true);
    pendingEvents.push(...state.events);
    state.events = [];
  }
  // The ship reached a new planet: guests must rebuild their world now (their motion packets are ignored until this keyframe).
  const changedPlanet = state.header.planetBody !== lastPlanetBody;
  lastPlanetBody = state.header.planetBody;
  if (changedPlanet || state.header.tick % config_KEYFRAME_TICKS === 0) peerLink_broadcast(peerProtocol_encode(gameSync_keyframe(state)), true);
}

function appFlight_guestTick(): void {
  peerLink_send(hostId, peerProtocol_encode({ t: 'input', keys: appFlight_myKeys() }), false);
}
