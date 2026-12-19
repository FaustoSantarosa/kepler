// @file Glue: routes server messages, decides host vs guest, runs the tick and frame loops. The only client file that wires layers together.
//
// Host:  every tick -> read own keys -> gameState_step -> broadcast snapshot to guests -> draw it.
// Guest: every tick -> send own keys to host.  On snapshot from host -> keep it -> draw it.
import { config_TICK_RATE_HZ } from '../../shared/config';
import { peerProtocol_decode, peerProtocol_encode } from '../../shared/peerProtocol';
import type { PeerProtocolGuestMessage, PeerProtocolHostMessage, PeerProtocolPlayerState } from '../../shared/peerProtocol';
import type { ProtocolServerMessage } from '../../shared/protocol';
import type { GameState } from '../game/gameState';
import { gameState_addPlayer, gameState_create, gameState_removePlayer, gameState_setInput, gameState_step, gameState_toSnapshot } from '../game/gameState';
import { inputKeys_read, inputKeys_start } from '../input/inputKeys';
import { lobbySocket_connect, lobbySocket_send, lobbySocket_subscribe } from '../net/lobbySocket';
import { peerLink_broadcast, peerLink_closeAll, peerLink_close, peerLink_connectTo, peerLink_handleSignal, peerLink_send, peerLink_setEvents } from '../net/peerLink';
import { renderWorld_create, renderWorld_draw } from '../render/renderWorld';
import { lobbyScreen_mount, lobbyScreen_setRooms, lobbyScreen_showError, lobbyScreen_showLobby, lobbyScreen_showNickname, lobbyScreen_showRoom } from '../ui/lobbyScreen';

type AppSessionScreen = 'nickname' | 'lobby' | 'room';

let screen: AppSessionScreen = 'nickname';
let myId = '';
let hostId = '';
/** Only the host has a game state. Guests only have the latest snapshot. */
let hostState: GameState | null = null;
let snapshot: PeerProtocolPlayerState[] = [];
let tickTimer = 0;
let lastFrameTime = 0;

export async function appSession_start(worldContainer: HTMLElement, uiContainer: HTMLElement): Promise<void> {
  renderWorld_create(worldContainer);
  inputKeys_start();
  lobbyScreen_mount(uiContainer, {
    onNickname: (name) => lobbySocket_send({ t: 'hello', name }),
    onCreateRoom: (roomName) => lobbySocket_send({ t: 'createRoom', roomName }),
    onJoinRoom: (code) => lobbySocket_send({ t: 'joinRoom', code }),
    onLeaveRoom: appSession_leaveRoom,
  });
  peerLink_setEvents({ onOpen: () => {}, onMessage: appSession_onPeerMessage, onClose: appSession_onPeerClosed });
  lobbySocket_subscribe(appSession_onServerMessage);
  lobbyScreen_showNickname();
  requestAnimationFrame(appSession_frame);

  try {
    await lobbySocket_connect();
  } catch (error) {
    lobbyScreen_showError((error as Error).message);
  }
}

function appSession_onServerMessage(message: ProtocolServerMessage): void {
  switch (message.t) {
    case 'welcome':
      myId = message.playerId;
      break;
    case 'roomList':
      lobbyScreen_setRooms(message.rooms);
      if (screen === 'nickname') appSession_setScreen('lobby');
      break;
    case 'roomJoined':
      appSession_enterRoom(message.hostId, message.players);
      lobbyScreen_showRoom(message.code, message.roomName, hostId === myId);
      break;
    case 'peerJoined': // host only
      if (!hostState) break;
      gameState_addPlayer(hostState, message.player.id, message.player.name);
      void peerLink_connectTo(message.player.id);
      break;
    case 'peerLeft': // host only
      peerLink_close(message.playerId);
      break;
    case 'roomClosed':
      appSession_exitRoom();
      lobbyScreen_showError(message.reason);
      break;
    case 'signal':
      peerLink_handleSignal(message.from, message.data);
      break;
    case 'error':
      lobbyScreen_showError(message.message);
      break;
  }
}

function appSession_enterRoom(roomHostId: string, players: { id: string; name: string }[]): void {
  appSession_stopRoom();
  hostId = roomHostId;
  screen = 'room';
  if (hostId === myId) {
    hostState = gameState_create();
    const me = players.find((p) => p.id === myId);
    gameState_addPlayer(hostState, myId, me?.name ?? 'Host');
    snapshot = gameState_toSnapshot(hostState).players;
    tickTimer = window.setInterval(appSession_hostTick, 1000 / config_TICK_RATE_HZ);
  } else {
    tickTimer = window.setInterval(appSession_guestTick, 1000 / config_TICK_RATE_HZ);
  }
}

function appSession_hostTick(): void {
  if (!hostState) return;
  const intent = inputKeys_read();
  gameState_setInput(hostState, myId, intent.move, intent.turn);
  gameState_step(hostState, 1 / config_TICK_RATE_HZ);
  const message = gameState_toSnapshot(hostState);
  peerLink_broadcast(peerProtocol_encode(message));
  snapshot = message.players;
}

function appSession_guestTick(): void {
  const intent = inputKeys_read();
  peerLink_send(hostId, peerProtocol_encode({ t: 'input', move: intent.move, turn: intent.turn }));
}

function appSession_onPeerMessage(peerId: string, text: string): void {
  if (hostState) {
    const message = peerProtocol_decode<PeerProtocolGuestMessage>(text);
    if (message?.t === 'input') gameState_setInput(hostState, peerId, message.move, message.turn);
  } else if (peerId === hostId) {
    const message = peerProtocol_decode<PeerProtocolHostMessage>(text);
    if (message?.t === 'state') snapshot = message.players;
  }
}

function appSession_onPeerClosed(peerId: string): void {
  if (hostState) gameState_removePlayer(hostState, peerId);
}

function appSession_leaveRoom(): void {
  lobbySocket_send({ t: 'leaveRoom' });
  appSession_exitRoom();
}

function appSession_exitRoom(): void {
  appSession_stopRoom();
  appSession_setScreen('lobby');
}

function appSession_stopRoom(): void {
  window.clearInterval(tickTimer);
  peerLink_closeAll();
  hostState = null;
  hostId = '';
  snapshot = [];
}

function appSession_setScreen(next: AppSessionScreen): void {
  screen = next;
  if (next === 'lobby') lobbyScreen_showLobby();
  if (next === 'nickname') lobbyScreen_showNickname();
}

function appSession_frame(time: number): void {
  const dt = Math.min((time - lastFrameTime) / 1000, 0.1);
  lastFrameTime = time;
  renderWorld_draw(snapshot, myId, dt);
  requestAnimationFrame(appSession_frame);
}
