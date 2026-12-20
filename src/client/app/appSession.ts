// @file Glue: reads the link, handles menu clicks and server messages, and decides what screen and flight to run.
//
// Modes:  start (first screen) -> solo (flying alone, no server at all)
//                              -> crew (in a crew room: waiting room or flight; the server tells us which)
// The crew's state always comes whole from the server (`room` message) and is applied by appSession_applyRoom.
import { config_DEFAULT_NICKNAME } from '../../shared/config';
import type { ProtocolRoomState, ProtocolServerMessage } from '../../shared/protocol';
import { inputKeys_start } from '../input/inputKeys';
import { lobbySocket_connect, lobbySocket_send, lobbySocket_subscribe } from '../net/lobbySocket';
import { peerLink_closeAll, peerLink_handleSignal, peerLink_setEvents } from '../net/peerLink';
import { renderWorld_create } from '../render/renderWorld';
import type { MenuScreenCrewView } from '../ui/menuScreen';
import { menuScreen_mount, menuScreen_showCrew, menuScreen_showFlight, menuScreen_showMessage, menuScreen_showStart } from '../ui/menuScreen';
import {
  appFlight_isRunning,
  appFlight_onPeerClosed,
  appFlight_onPeerMessage,
  appFlight_onPeerOpen,
  appFlight_setHost,
  appFlight_setIdle,
  appFlight_startAsGuest,
  appFlight_startAsHost,
  appFlight_stop,
} from './appFlight';
import { appPeers_acceptsSignal, appPeers_sync } from './appPeers';
import { appView_frame } from './appView';
import { appHud_actions, appHud_frame, appHud_loadBindings } from './appHud';
import { hudScreen_mount } from '../ui/hudScreen';
import { pauseScreen_mount } from '../ui/pauseScreen';
import { localMemory_getNickname, localMemory_getRejoinToken, localMemory_setNickname, localMemory_setRejoinToken } from './localMemory';
import { urlFlags_read, urlFlags_roomLink, urlFlags_setPlace } from './urlFlags';

const SOLO_PLAYER_ID = 'solo';

let mode: 'start' | 'solo' | 'crew' = 'start';
let myId = '';
let room: ProtocolRoomState | null = null;
let lastFrameTime = 0;

export function appSession_start(worldContainer: HTMLElement, uiContainer: HTMLElement): void {
  renderWorld_create(worldContainer);
  inputKeys_start();
  menuScreen_mount(uiContainer, {
    onFlySolo: appSession_flySolo,
    onWaitForCrew: appSession_waitForCrew,
    onConfirmName: (name) => {
      localMemory_setNickname(name);
      lobbySocket_send({ t: 'setName', name });
    },
    onLaunch: appSession_launch,
    onMakeHost: (memberId) => lobbySocket_send({ t: 'makeHost', memberId }),
    onLeave: appSession_toStart,
    onAbort: appSession_abort,
  });
  hudScreen_mount(uiContainer);
  pauseScreen_mount(
    uiContainer,
    appHud_actions({
      onAbort: appSession_abort,
      onLeave: appSession_toStart,
      onSave: () => menuScreen_showMessage('Saving comes soon.'),
      onMail: () => menuScreen_showMessage('Mail comes soon.'),
      onSaveFinal: () => menuScreen_showMessage('Saving comes soon.'),
      onBackToRoom: appSession_endAfterGameOver,
    }),
  );
  appHud_loadBindings();
  peerLink_setEvents({ onOpen: appFlight_onPeerOpen, onMessage: appFlight_onPeerMessage, onClose: appFlight_onPeerClosed });
  lobbySocket_subscribe(appSession_onServerMessage);
  requestAnimationFrame(appSession_frame);

  const flags = urlFlags_read();
  if (flags.solo) appSession_flySolo(localMemory_getNickname());
  else if (flags.roomId) void appSession_joinRoom(flags.roomId);
  else menuScreen_showStart(localMemory_getNickname());
}

/** Flying alone: no server involved. Leaves the crew first if in one. */
function appSession_flySolo(name: string): void {
  appSession_leaveCrew();
  if (name) localMemory_setNickname(name);
  mode = 'solo';
  myId = SOLO_PLAYER_ID;
  urlFlags_setPlace('solo');
  appFlight_startAsHost(myId, [{ id: myId, name: name || config_DEFAULT_NICKNAME }], { difficulty: 1, crewName: '' });
  menuScreen_showFlight({ canAbort: true, canLeave: false });
}

async function appSession_waitForCrew(name: string): Promise<void> {
  localMemory_setNickname(name);
  if (await appSession_connect()) lobbySocket_send({ t: 'createRoom', name });
}

async function appSession_joinRoom(roomId: string): Promise<void> {
  if (await appSession_connect()) lobbySocket_send({ t: 'joinRoom', roomId, rejoinToken: localMemory_getRejoinToken(roomId) });
  else appSession_toStart();
}

function appSession_onServerMessage(message: ProtocolServerMessage): void {
  switch (message.t) {
    case 'joined':
      myId = message.you;
      mode = 'crew';
      localMemory_setRejoinToken(message.room.roomId, message.rejoinToken);
      urlFlags_setPlace({ roomId: message.room.roomId });
      appSession_applyRoom(message.room);
      break;
    case 'room':
      if (mode === 'crew') appSession_applyRoom(message.room);
      break;
    case 'joinFailed':
      appSession_toStart();
      menuScreen_showMessage(message.reason);
      break;
    case 'flightEnded':
      menuScreen_showMessage(message.reason === 'abort' ? 'Mission aborted. Back to the waiting room.' : 'Game over. Back to the waiting room.');
      break;
    case 'signal':
      if (room && appPeers_acceptsSignal(room, myId, message.from)) peerLink_handleSignal(message.from, message.data);
      break;
    case 'error':
      menuScreen_showMessage(message.message);
      break;
  }
}

function appSession_applyRoom(next: ProtocolRoomState): void {
  room = next;
  appPeers_sync(next, myId);
  const iAmHost = next.hostId === myId;

  if (next.phase === 'flying') {
    const players = next.members.map((m) => ({ id: m.id, name: m.name ?? '' }));
    if (!appFlight_isRunning()) {
      if (iAmHost) appFlight_startAsHost(myId, players, { difficulty: 1, crewName: '' });
      else appFlight_startAsGuest(myId, next.hostId);
    } else {
      appFlight_setHost(next.hostId, players);
    }
    appFlight_setIdle(next.members.filter((m) => !m.online).map((m) => m.id));
    menuScreen_showFlight({ canAbort: iAmHost, canLeave: true });
    return;
  }

  if (appFlight_isRunning()) appFlight_stop();
  menuScreen_showCrew(appSession_crewView(next), localMemory_getNickname());
}

function appSession_crewView(crew: ProtocolRoomState): MenuScreenCrewView {
  const iAmHost = crew.hostId === myId;
  const alone = crew.members.length === 1;
  const everyoneNamed = crew.members.every((m) => m.name !== null);
  const hostName = crew.members.find((m) => m.id === crew.hostId)?.name ?? 'the host';
  const me = crew.members.find((m) => m.id === myId);
  return {
    link: urlFlags_roomLink(crew.roomId),
    myName: me?.name ?? null,
    members: crew.members.map((m) => ({
      id: m.id,
      name: m.name,
      isHost: m.id === crew.hostId,
      isYou: m.id === myId,
      online: m.online,
      canMakeHost: iAmHost && m.id !== myId && m.online && m.name !== null,
    })),
    launch: iAmHost ? { label: alone ? 'Flight solo' : 'Take off', enabled: alone || everyoneNamed } : null,
    waitingText: me?.name === null ? 'Confirm your nickname to join the crew.' : `Waiting for ${hostName} to take off.`,
  };
}

/** The host's launch button: alone it means solo (the crew room closes), otherwise take off together. */
function appSession_launch(): void {
  if (!room) return;
  if (room.members.length === 1) appSession_flySolo(room.members[0].name ?? '');
  else lobbySocket_send({ t: 'takeOff' });
}

function appSession_abort(): void {
  if (mode === 'solo') appSession_toStart();
  else lobbySocket_send({ t: 'endFlight', reason: 'abort' });
}

/** After the end: the host takes the crew back to the waiting room (solo: back to the start screen). */
function appSession_endAfterGameOver(): void {
  if (mode === 'solo') appSession_toStart();
  else lobbySocket_send({ t: 'endFlight', reason: 'gameOver' });
}

function appSession_toStart(): void {
  appSession_leaveCrew();
  appFlight_stop();
  mode = 'start';
  urlFlags_setPlace('start');
  menuScreen_showStart(localMemory_getNickname());
}

function appSession_leaveCrew(): void {
  if (mode !== 'crew') return;
  lobbySocket_send({ t: 'leaveRoom' });
  peerLink_closeAll();
  room = null;
}

async function appSession_connect(): Promise<boolean> {
  try {
    await lobbySocket_connect();
    return true;
  } catch (error) {
    menuScreen_showMessage((error as Error).message);
    return false;
  }
}

function appSession_frame(time: number): void {
  const dt = Math.min((time - lastFrameTime) / 1000, 0.1);
  lastFrameTime = time;
  appView_frame(dt);
  appHud_frame(time, { canAbort: mode === 'solo' || room?.hostId === myId, canLeave: mode === 'crew' });
  requestAnimationFrame(appSession_frame);
}
