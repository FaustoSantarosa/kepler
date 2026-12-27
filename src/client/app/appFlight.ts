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
import type { GameState } from '../game/gameState';
import { gameShip_isAboard } from '../game/gameShip';
import { gamePause_excuse, gamePause_pause } from '../game/gamePause';
import { gameStep_tick } from '../game/gameStep';
import type { GameSyncReplica, GameSyncTracker } from '../game/gameSync';
import { gameSync_applyEvents, gameSync_applyMotion, gameSync_takeKeyframe, gameSync_keyframe, gameSync_motion, gameSync_motionFor, gameSync_replica, gameSync_tracker } from '../game/gameSync';
import { gamePlanets_focus, gamePlanets_of } from '../game/gamePlanets';
import { appCheck_askWhole, appCheck_forget, appCheck_guestTick, appCheck_hostTick, appCheck_lacksPast, appCheck_onCheck, appCheck_onVerdict, appCheck_report, appCheck_reset } from './appCheck';
import { appFlightStart_make } from './appFlightStart';
import { appLogTimes_run } from './appLogTimes';
import { inputKeys_read } from '../input/inputKeys';
import { peerLink_broadcast, peerLink_send } from '../net/peerLink';

export type AppFlightPlayer = GameSetupPlayer;

export interface AppFlightOptions {
  difficulty: number;
  crewName: string;
  /** The crew robot's name; missing or '' = a loaded game's own, or none. */
  robotName?: string;
  /** World seed (test flag ?seed); random when missing. */
  seed?: number | null;
  /** Test flag ?inmortal: crew astronauts cannot die. */
  immortal?: boolean;
  /** Test flag ?infinite: crew meters and the crew ship stay full. */
  infinite?: boolean;
  /** Test flags &aboard: the crew starts in the ship ready to fly; &out: outside it. Without them, in it and about to jump out. */
  aboard?: boolean; out?: boolean;
  /** Test flag &cave: the crew starts on the rim of a cave's hole; intro (urlFlags_start; always from the waiting room): the robot's introduction first. */
  cave?: boolean; intro?: boolean;
  /** Test flag &body: the planet or moon (system index) a new flight starts on; null = the landing planet. */
  body?: number | null;
  /** Test flag &npc: NPC astronauts in the crew. */
  npc?: number;
  /** Test flag &speed: game ticks per real tick (1 = normal). */
  speed?: number;
  /** Test flag &past: simulated minutes before the flight (gamePast); 0 = none. */
  past?: number;
  /** A loaded game (time machine) instead of a new world: builds its state, only when this browser hosts it. */
  loaded?: () => GameState | undefined;
}

/** One keyframe of this many carries the ecosystems too (gameSync_keyframe): every 30 s. */
const WHOLE_EVERY = 10;

let role: 'host' | 'guest' | null = null;
let myId = '';
let hostId = '';
let state: GameState | null = null;
/** The seed of the world being made, kept apart from the state so a crash while making it can still name it. */
let makingSeed: number | null = null;
/** Goes up with every state asked for or given up. */
let making = 0;
let tracker: GameSyncTracker = gameSync_tracker();
let replica: GameSyncReplica = gameSync_replica();
let idleIds = new Set<string>();
let tickTimer = 0;
let options: AppFlightOptions = { difficulty: 1, crewName: '' }; // the same in every browser of the crew: a guest that takes over goes on with it
/** The part of a tick still owed (&speed). */
let owedTicks = 0;
/** Events since the UI last asked (for the log, sounds, game over). */
let pendingEvents: PeerProtocolEvent[] = [];
/** Set by the app (pause menu, keys screen) to stop this browser's keys reaching the game. */
let keysBlocked = false;
let held = false;
let pulsedKeys = 0;
let lastPlanetBody = -1;

export function appFlight_isRunning(): boolean {
  return role !== null;
}

export function appFlight_state(): GameState | null {
  return state;
}

/** The current flight's seed (also while its world is being made), or null. */
export function appFlight_seed(): number | null {
  return state?.header.seed ?? makingSeed;
}

export function appFlight_myId(): string {
  return myId;
}

export function appFlight_isHost(): boolean {
  return role === 'host';
}

/** While on (the run is loading), this browser sends no keys, and its game stands still when it is the host. */
export function appFlight_hold(on: boolean): void {
  held = on;
}

export function appFlight_blockKeys(blocked: boolean): void {
  keysBlocked = blocked;
}

export function appFlight_startAsHost(me: string, players: AppFlightPlayer[], start: AppFlightOptions): void {
  appFlight_stop();
  myId = me;
  options = start;
  appFlight_setRole('host', me);
  appFlight_make(players);
}

/** The flight's first state, from its options: there may be none for a while (its past is being made). */
function appFlight_make(players: AppFlightPlayer[]): void {
  const mine = ++making;
  makingSeed = options.seed ?? gameRandom_newSeed();
  appFlightStart_make(makingSeed, options, players, (made) => {
    if (mine !== making) return; // stopped meanwhile
    state = made;
    gamePlanets_focus(state, myId);
    peerLink_broadcast(peerProtocol_encode(gameSync_keyframe(state)), true);
  });
}

export function appFlight_startAsGuest(me: string, host: string, start: AppFlightOptions): void {
  appFlight_stop();
  myId = me;
  options = start;
  appFlight_setRole('guest', host);
  appCheck_askWhole(host);
}

/** Called whenever the crew's host may have changed during a flight. */
export function appFlight_setHost(newHostId: string, players: AppFlightPlayer[]): void {
  if (!role || newHostId === hostId) return;
  if (newHostId === myId) {
    appFlight_setRole('host', myId);
    if (!state) return appFlight_make(players); // never got a keyframe: the same start again
    gamePlanets_focus(state, myId);
    peerLink_broadcast(peerProtocol_encode(gameSync_keyframe(state)), true);
  } else {
    making++;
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
    if (message.t === 'check') appCheck_onCheck(state, peerId, message);
    if (message.t !== 'input') return;
    const player = state.players.get(peerId);
    if (player && !idleIds.has(peerId)) player.keys = message.keys;
    return;
  }
  if (role !== 'guest' || peerId !== hostId) return;
  if (message.t === 'keyframe' && !appCheck_lacksPast(state, message, hostId)) {
    state = gameSync_takeKeyframe(state, message);
    gamePlanets_focus(state, myId);
    appCheck_report(state, hostId);
  } else if (message.t === 'verdict') {
    appCheck_onVerdict(hostId, message);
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
  if (role === 'host') appCheck_forget(peerId);
}

/** Events since the last call (both roles). */
export function appFlight_takeEvents(): PeerProtocolEvent[] {
  const list = pendingEvents;
  pendingEvents = [];
  return list;
}

export function appFlight_stop(): void {
  window.clearInterval(tickTimer);
  appCheck_reset();
  role = state = makingSeed = null;
  hostId = '';
  making++;
  options = { difficulty: 1, crewName: '' };
  owedTicks = 0;
  [tracker, replica] = [gameSync_tracker(), gameSync_replica()];
  idleIds = new Set();
  pendingEvents = [];
}

function appFlight_setRole(next: 'host' | 'guest', host: string): void {
  appCheck_reset();
  role = next;
  hostId = host;
  window.clearInterval(tickTimer);
  tickTimer = window.setInterval(next === 'host' ? appFlight_hostTicks : appFlight_guestTick, 1000 / config_TICK_RATE_HZ);
}

let invertPitch = false; // flying the ship with W/S and A/D swapped; the player's choice (Controls)

export function appFlight_invertPitch(): boolean {
  return invertPitch;
}

export function appFlight_setInvertPitch(on: boolean): void {
  invertPitch = on;
}

function appFlight_myKeys(): number {
  let keys = (keysBlocked || held || !state ? 0 : inputKeys_read()) | pulsedKeys;
  pulsedKeys = 0;
  if (invertPitch && appFlight_flyingAboard()) {
    keys = appFlight_swap(keys, peerProtocol_KEY.forward, peerProtocol_KEY.back);
    keys = appFlight_swap(keys, peerProtocol_KEY.left, peerProtocol_KEY.right);
  }
  return keys;
}

/** Two key bits exchanged. */
const appFlight_swap = (keys: number, a: number, b: number): number => (keys & ~(a | b)) | (keys & a ? b : 0) | (keys & b ? a : 0);

/** This browser's astronaut is aboard the flying ship (where W/S/A/D steer it). */
function appFlight_flyingAboard(): boolean {
  if (!state || state.header.shipMode !== 1) return false;
  const thing = state.things.get(state.players.get(myId)?.thingId ?? 0);
  return !!thing && gameShip_isAboard(state, thing);
}

/** One real tick of the host: `speed` game ticks (fractions carried over). */
function appFlight_hostTicks(): void {
  if (held) return;
  owedTicks += options.speed ?? 1;
  for (; owedTicks >= 1; owedTicks--) appLogTimes_run('tick', appFlight_hostTick);
}

function appFlight_hostTick(): void {
  if (!state) return;
  const me = state.players.get(myId);
  if (me) me.keys = appFlight_myKeys();
  for (const id of idleIds) {
    const player = state.players.get(id);
    if (!player) continue;
    player.keys = 0;
    gamePause_excuse(state, player); // offline players never block the others
  }
  appCheck_hostTick(state, myId, idleIds);
  gameStep_tick(state);
  gamePlanets_focus(state, myId); // this browser draws its own player's planet
  const motion = state.players.size > 1 ? gameSync_motion(state, tracker) : null; // alone: nobody to send it to
  for (const player of state.players.values()) {
    if (motion && player.id !== myId) peerLink_send(player.id, peerProtocol_encode(gameSync_motionFor(state, motion, gamePlanets_of(state, player.id))), false);
  }
  if (state.events.length > 0) {
    peerLink_broadcast(peerProtocol_encode({ t: 'events', tick: state.header.tick, events: state.events }), true);
    pendingEvents.push(...state.events);
    state.events = [];
  }
  // The ship reached a new planet: guests must rebuild their world now (their motion packets are ignored until this keyframe).
  const changedPlanet = state.header.planetBody !== lastPlanetBody;
  lastPlanetBody = state.header.planetBody;
  if (changedPlanet || state.header.tick % config_KEYFRAME_TICKS === 0) peerLink_broadcast(peerProtocol_encode(gameSync_keyframe(state, state.header.tick % (config_KEYFRAME_TICKS * WHOLE_EVERY) === 0)), true);
}

function appFlight_guestTick(): void {
  if (appCheck_guestTick(hostId) && !state?.header.paused) appFlight_pulseKeys(peerProtocol_KEY.pause);
  peerLink_send(hostId, peerProtocol_encode({ t: 'input', keys: appFlight_myKeys() }), false);
}
