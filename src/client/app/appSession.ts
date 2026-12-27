// @file Glue: reads the link, handles menu clicks and server messages, and decides what screen and flight to run.
//
// Modes:  start (first screen) -> solo (flying alone, no server at all)
//                              -> crew (in a crew room: waiting room or flight; the server tells us which)
// The crew's state always comes whole from the server (`room` message) and is applied by appSession_applyRoom.
import { config_DEFAULT_NICKNAME } from '../../shared/config';
import { hallOfFame_ENTRY } from '../../shared/hallOfFame';
import { gameRandom_newSeed } from '../game/gameRandom';
import { gameSave_assignSeats, gameSave_read } from '../game/gameSave';
import type { ProtocolRoomState, ProtocolServerMessage } from '../../shared/protocol';
import { inputKeys_start } from '../input/inputKeys';
import { lobbySocket_connect, lobbySocket_send, lobbySocket_subscribe } from '../net/lobbySocket';
import { peerLink_closeAll, peerLink_handleSignal, peerLink_setEvents } from '../net/peerLink';
import { renderActorBounce_setOn } from '../render/renderActorBounce';
import { renderWorld_create } from '../render/renderWorld';
import { appInfo_frame } from './appInfo';
import { appLog_draw, appLog_frame, appLog_start } from './appLog';
import { appLogTimes_run } from './appLogTimes';
import { appLoading_frame } from './appLoading';
import { appQuality_choose, appQuality_start } from './appQuality';
import { menuScreen_mount, menuScreen_showCrew, menuScreen_showFlight, menuScreen_showMessage, menuScreen_showStart } from '../ui/menuScreen';
import { uiServerText_of } from '../ui/uiServerText';
import { uiText_t } from '../ui/uiText';
import { appCrewView_of } from './appCrewView';
import {
  appFlight_isRunning, appFlight_onPeerClosed, appFlight_onPeerMessage, appFlight_onPeerOpen,
  appFlight_setHost, appFlight_setIdle, appFlight_startAsGuest, appFlight_startAsHost,
  appFlight_state, appFlight_stop,
} from './appFlight';
import {
  appSave_download, appSave_enterCrew, appSave_forget, appSave_isMissing,
  appSave_loadedFile, appSave_mail, appSave_mySeat, appSave_onPeerMessage,
  appSave_onPeerOpen, appSave_setLoaded, appSave_setSeatTokens,
} from './appSave';
import { appBoarding_cancel, appBoarding_isOn, appBoarding_start } from './appBoarding';
import { appStart_ahead, appStart_chooseSeed, appStart_crew, appStart_crewOptions, appStart_loaded, appStart_new, appStart_options } from './appStart';
import { appPeers_acceptsSignal, appPeers_sync } from './appPeers';
import { appView_frame } from './appView';
import { appWaitingRoom_frame, appWaitingRoom_isShown, appWaitingRoom_set } from './appWaitingRoom';
import { appHud_actions, appHud_frame, appHud_loadBindings } from './appHud';
import { hudScreen_mount } from '../ui/hudScreen';
import { pauseScreen_mount } from '../ui/pauseScreen';
import { appVoice_leave, appVoice_start } from './appVoice';
import { localMemory_getNickname, localMemory_getRejoinToken, localMemory_setNickname, localMemory_setRejoinToken } from './localMemory';
import { urlFlags_asked, urlFlags_dropAsked, urlFlags_read, urlFlags_startQuery, urlFlags_setPlace } from './urlFlags';

const SOLO_PLAYER_ID = 'solo';
let mode: 'start' | 'solo' | 'crew' = 'start';
let myId = '';
let room: ProtocolRoomState | null = null;
let lastFrameTime = 0;

export function appSession_start(worldContainer: HTMLElement, uiContainer: HTMLElement): void {
  appQuality_start(); // before the canvas exists: antialiasing is fixed with it
  renderWorld_create(worldContainer);
  renderActorBounce_setOn(!urlFlags_read().noBounce); // &nobounce: no chest-lamp ground bounce
  inputKeys_start();
  appLog_start(); // ?log
  menuScreen_mount(uiContainer, {
    onFlySolo: (name) => appSession_flySolo(name, urlFlags_asked()),
    onWaitForCrew: appSession_waitForCrew,
    onConfirmName: (name) => {
      localMemory_setNickname(name);
      lobbySocket_send({ t: 'setName', name });
    },
    onLaunch: appSession_launch,
    onMakeHost: (memberId) => lobbySocket_send({ t: 'makeHost', memberId }),
    onLeave: appSession_toStart,
    onAbort: () => appSession_end('abort'),
    onLoadFile: appSession_loadFile,
    onSetCrew: (crewName, difficulty, robotName) => lobbySocket_send({ t: 'setCrew', crewName, difficulty, robotName }),
    onQuality: appQuality_choose,
    onSetSeed: (seed) => room && appStart_chooseSeed(room, seed ?? gameRandom_newSeed()),
  });
  hudScreen_mount(uiContainer);
  pauseScreen_mount(
    uiContainer,
    appHud_actions({
      onAbort: () => appSession_end('abort'),
      onLeave: appSession_toStart,
      onSave: appSession_save,
      onMail: () => {
        const state = appFlight_state();
        if (state) appSave_mail(state);
      },
      onSaveFinal: appSession_save,
      onBackToRoom: () => appSession_end('gameOver'),
    }),
  );
  appHud_loadBindings();
  peerLink_setEvents({ onOpen: appSession_onPeerOpen, onMessage: appSession_onPeerMessage, onClose: appFlight_onPeerClosed });
  lobbySocket_subscribe(appSession_onServerMessage);
  appVoice_start(uiContainer);
  requestAnimationFrame(appSession_frame);

  const flags = urlFlags_read();
  if (flags.solo) appSession_flySolo(localMemory_getNickname(), urlFlags_startQuery(location.search)); // a refresh flies the same seed
  else if (flags.roomId) void appSession_joinRoom(flags.roomId, flags.seat);
  else appSession_showStart();
}

function appSession_showStart(): void {
  const fame = hallOfFame_ENTRY;
  menuScreen_showStart({
    prefillName: localMemory_getNickname(),
    fame: fame ? { title: `${fame.crewName} - ${fame.minutes}`, players: fame.players } : null,
  });
}

function appSession_save(): void {
  const state = appFlight_state();
  if (state) appSave_download(state);
  else menuScreen_showMessage(uiText_t('nothingToSave'));
}

/** Start screen "load": one seat flies solo at once; more seats open a crew room with the saved names as seats. */
async function appSession_loadFile(text: string, nickname: string): Promise<void> {
  const loaded = gameSave_read(text);
  if (!loaded) return menuScreen_showMessage(uiText_t('loadFailed'));
  if (loaded.file.seats.length <= 1) {
    appSession_leaveCrew();
    mode = 'solo';
    myId = SOLO_PLAYER_ID;
    const start = appStart_loaded(loaded.state.header.seed, urlFlags_asked());
    urlFlags_setPlace('solo', start);
    gameSave_assignSeats(loaded.state, [myId]);
    appFlight_startAsHost(myId, [], { ...appStart_options(start, loaded.state.header.difficulty, loaded.state.crewName), loaded: () => loaded.state });
    menuScreen_showFlight({ canAbort: true, canLeave: false });
    return;
  }
  const mySeat = appSave_mySeat(loaded.file, nickname);
  appSave_setLoaded(text);
  if (await appSession_connect()) lobbySocket_send({ t: 'createRoom', name: loaded.file.seats[mySeat], seats: loaded.file.seats, mySeat });
  else appSave_forget();
}

/** Flying alone with these start parameters: no server involved. Leaves the crew first if in one. `boards`: from the waiting room, seen getting into the ship first. */
function appSession_flySolo(name: string, params: string, robotName = '', difficulty = 1, boards = false): void {
  const appSession_fly = (): void => {
    appFlight_startAsHost(myId, [{ id: myId, name: name || config_DEFAULT_NICKNAME }], { ...appStart_options(start, difficulty, '', robotName), ...(boards && { intro: true }) });
    menuScreen_showFlight({ canAbort: true, canLeave: false });
  };
  if (boards) appBoarding_start(appSession_fly); // before leaving the crew, which empties the waiting room otherwise
  appSession_leaveCrew();
  if (name) localMemory_setNickname(name);
  mode = 'solo';
  myId = SOLO_PLAYER_ID;
  const start = appStart_new(params);
  urlFlags_setPlace('solo', start);
  if (!boards) appSession_fly();
}

async function appSession_waitForCrew(name: string): Promise<void> {
  localMemory_setNickname(name);
  if (await appSession_connect()) lobbySocket_send({ t: 'createRoom', name });
}

async function appSession_joinRoom(roomId: string, seat: string | null = null): Promise<void> {
  if (await appSession_connect()) lobbySocket_send({ t: 'joinRoom', roomId, rejoinToken: seat ?? localMemory_getRejoinToken(roomId) });
  else appSession_toStart();
}

function appSession_onServerMessage(message: ProtocolServerMessage): void {
  switch (message.t) {
    case 'joined':
      myId = message.you;
      mode = 'crew';
      localMemory_setRejoinToken(message.room.roomId, message.rejoinToken);
      // The host's link gives the crew its start parameters; a guest's never count, not even if they become host later.
      if (message.room.hostId !== myId) urlFlags_dropAsked();
      else if (message.room.phase === 'waiting' && urlFlags_asked()) lobbySocket_send({ t: 'setParams', params: urlFlags_asked() });
      appSave_enterCrew(message.room);
      if (message.room.loaded && message.room.hostId === myId) {
        // keep the saved crew name and difficulty: the world was made with them
        const file = appSave_loadedFile();
        if (file) lobbySocket_send({ t: 'setCrew', crewName: file.crewName, difficulty: file.difficulty, robotName: message.room.robotName || file.robotName || '' });
      }
      appSession_applyRoom(message.room);
      break;
    case 'room':
      appSave_setSeatTokens(message.seatTokens ?? []);
      if (mode === 'crew') appSession_applyRoom(message.room);
      break;
    case 'joinFailed':
      appSession_toStart();
      menuScreen_showMessage(uiServerText_of(message.reason));
      break;
    case 'flightEnded':
      menuScreen_showMessage(uiText_t(message.reason === 'abort' ? 'aborted' : 'endedBack'));
      break;
    case 'signal':
      // Voice mesh signals (`voice: true`) are appVoice's.
      if (!message.data.voice && room && appPeers_acceptsSignal(room, myId, message.from)) peerLink_handleSignal(message.from, message.data);
      break;
    case 'error':
      menuScreen_showMessage(uiServerText_of(message.message));
      break;
  }
}

function appSession_applyRoom(next: ProtocolRoomState): void {
  room = next;
  appPeers_sync(next, myId);
  const iAmHost = next.hostId === myId;
  urlFlags_setPlace({ roomId: next.roomId }, next.phase === 'flying' ? next.start : next.params);

  if (next.phase === 'flying' && !appFlight_isRunning() && !next.loaded) {
    if (appBoarding_isOn()) return; // its end comes back here, with the crew as it is then
    if (appWaitingRoom_isShown()) return appBoarding_start(() => room && appSession_applyRoom(room));
  }
  if (next.phase === 'waiting') appBoarding_cancel(); // called back before the flight began
  appWaitingRoom_set(next.phase === 'waiting' ? next : null, myId);
  if (next.phase === 'flying') {
    // Host of a saved game with neither the flight nor the save: back to the waiting room, never another world.
    if (iAmHost && !appFlight_state() && appSave_isMissing(next)) return lobbySocket_send({ t: 'endFlight', reason: 'abort' });
    const players = next.members.map((m) => ({ id: m.id, name: m.name ?? '' }));
    if (!appFlight_isRunning()) {
      if (iAmHost) appFlight_startAsHost(myId, players, appStart_crewOptions(next));
      else appFlight_startAsGuest(myId, next.hostId, appStart_crewOptions(next));
    } else {
      appFlight_setHost(next.hostId, players);
    }
    appFlight_setIdle(next.members.filter((m) => !m.online).map((m) => m.id));
    menuScreen_showFlight({ canAbort: iAmHost, canLeave: true });
    return;
  }

  if (appFlight_isRunning()) appFlight_stop();
  if (iAmHost) appStart_ahead(next);
  menuScreen_showCrew(appCrewView_of(next, myId), localMemory_getNickname());
}

/** Linked to a member: the save first (a loaded game), then the flight's state. */
function appSession_onPeerOpen(peerId: string): void {
  appSave_onPeerOpen(peerId);
  appFlight_onPeerOpen(peerId);
}

function appSession_onPeerMessage(peerId: string, data: Uint8Array): void {
  const save = appSave_onPeerMessage(room, peerId, data);
  if (save === 'other') appFlight_onPeerMessage(peerId, data);
  else if (save === 'new' && room?.phase === 'waiting') appSession_applyRoom(room); // the host can take off now
}

/** The host's launch button: alone it means solo (the crew room closes), otherwise take off together. */
function appSession_launch(): void {
  if (!room || !room.robotName || appSave_isMissing(room)) return;
  const start = appStart_crew(room); // the world whose stars the waiting room shows
  if (room.members.length === 1) return appSession_flySolo(room.members[0].name ?? '', start, room.robotName, room.difficulty, !room.loaded);
  lobbySocket_send({ t: 'takeOff', start });
}

/** Abort, or after the end: the host takes the crew back to the waiting room (solo: back to the start screen). */
function appSession_end(reason: 'abort' | 'gameOver'): void {
  if (mode === 'solo') appSession_toStart();
  else lobbySocket_send({ t: 'endFlight', reason });
}

function appSession_toStart(): void {
  appBoarding_cancel();
  appSession_leaveCrew();
  appFlight_stop();
  mode = 'start';
  urlFlags_setPlace('start');
  appSave_forget();
  appSession_showStart();
}

function appSession_leaveCrew(): void {
  if (mode !== 'crew') return;
  lobbySocket_send({ t: 'leaveRoom' });
  peerLink_closeAll();
  appVoice_leave();
  room = null;
  appWaitingRoom_set(null);
}

async function appSession_connect(): Promise<boolean> {
  try {
    await lobbySocket_connect();
    return true;
  } catch (error) {
    menuScreen_showMessage(uiServerText_of((error as Error).message));
    return false;
  }
}

function appSession_frame(time: number): void {
  const dt = Math.min((time - lastFrameTime) / 1000, 0.1);
  lastFrameTime = time;
  const loading = appLoading_frame();
  if (!loading) { // while loading, its screen covers everything
    appLogTimes_run('view', () => appLog_draw(() => void (appWaitingRoom_frame(dt) || appView_frame(dt))));
    appLogTimes_run('hud', () => appHud_frame(time, { canAbort: mode === 'solo' || room?.hostId === myId, canLeave: mode === 'crew' }));
    appInfo_frame(time, dt); // ?fps, ?info
  }
  appLog_frame(time, loading);
  requestAnimationFrame(appSession_frame);
}
