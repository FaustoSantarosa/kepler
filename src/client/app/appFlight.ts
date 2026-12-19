// @file The running flight in this browser: the host simulates and broadcasts, a guest sends input; host handover mid-flight.
//
// Host:  every tick -> own keys + guests' latest input -> gameState_step -> snapshot to all guests.
// Guest: every tick -> own keys to the host. Draws the latest snapshot from the host.
// If the host drops, the server names a new host; that guest rebuilds the game from its last snapshot.
import { config_TICK_RATE_HZ } from '../../shared/config';
import { peerProtocol_decode, peerProtocol_encode } from '../../shared/peerProtocol';
import type { PeerProtocolGuestMessage, PeerProtocolHostMessage, PeerProtocolPlayerState } from '../../shared/peerProtocol';
import type { GameState } from '../game/gameState';
import { gameState_addPlayer, gameState_create, gameState_fromSnapshot, gameState_setInput, gameState_step, gameState_toSnapshot } from '../game/gameState';
import { inputKeys_read } from '../input/inputKeys';
import { peerLink_broadcast, peerLink_send } from '../net/peerLink';

export interface AppFlightPlayer {
  id: string;
  name: string;
}

let role: 'host' | 'guest' | null = null;
let myId = '';
let hostId = '';
/** Only while host. */
let state: GameState | null = null;
let lastSnapshot: PeerProtocolHostMessage | null = null;
/** Players who left or disconnected: their character stays, but does nothing. */
let idleIds = new Set<string>();
let tickTimer = 0;

export function appFlight_isRunning(): boolean {
  return role !== null;
}

export function appFlight_startAsHost(me: string, players: AppFlightPlayer[]): void {
  appFlight_stop();
  myId = me;
  state = gameState_create();
  for (const player of players) gameState_addPlayer(state, player.id, player.name);
  lastSnapshot = gameState_toSnapshot(state);
  appFlight_setRole('host', me);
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
    if (lastSnapshot) {
      state = gameState_fromSnapshot(lastSnapshot);
    } else {
      state = gameState_create(); // never got a snapshot: start everyone fresh
      for (const player of players) gameState_addPlayer(state, player.id, player.name);
    }
    appFlight_setRole('host', myId);
  } else {
    state = null;
    appFlight_setRole('guest', newHostId);
  }
}

/** Members currently offline. Their characters keep existing but stop moving. */
export function appFlight_setIdle(ids: string[]): void {
  idleIds = new Set(ids);
}

export function appFlight_onPeerMessage(peerId: string, text: string): void {
  if (role === 'host' && state) {
    const message = peerProtocol_decode<PeerProtocolGuestMessage>(text);
    if (message?.t === 'input' && !idleIds.has(peerId)) gameState_setInput(state, peerId, message.move, message.turn);
  } else if (role === 'guest' && peerId === hostId) {
    const message = peerProtocol_decode<PeerProtocolHostMessage>(text);
    if (message?.t === 'state') lastSnapshot = message;
  }
}

export function appFlight_onPeerClosed(peerId: string): void {
  if (state) gameState_setInput(state, peerId, 0, 0);
}

/** What to draw this frame (empty when no flight). */
export function appFlight_players(): PeerProtocolPlayerState[] {
  return lastSnapshot?.players ?? [];
}

export function appFlight_stop(): void {
  window.clearInterval(tickTimer);
  role = null;
  hostId = '';
  state = null;
  lastSnapshot = null;
  idleIds = new Set();
}

function appFlight_setRole(next: 'host' | 'guest', host: string): void {
  role = next;
  hostId = host;
  window.clearInterval(tickTimer);
  tickTimer = window.setInterval(next === 'host' ? appFlight_hostTick : appFlight_guestTick, 1000 / config_TICK_RATE_HZ);
}

function appFlight_hostTick(): void {
  if (!state) return;
  const intent = inputKeys_read();
  gameState_setInput(state, myId, intent.move, intent.turn);
  for (const id of idleIds) gameState_setInput(state, id, 0, 0);
  gameState_step(state, 1 / config_TICK_RATE_HZ);
  lastSnapshot = gameState_toSnapshot(state);
  peerLink_broadcast(peerProtocol_encode(lastSnapshot));
}

function appFlight_guestTick(): void {
  const intent = inputKeys_read();
  peerLink_send(hostId, peerProtocol_encode({ t: 'input', move: intent.move, turn: intent.turn }));
}
