// @file The HTML overlay: nickname form, room list, create/join forms, and the in-room bar. Reports clicks via callbacks.
//
// This file only shows things and reports what the player clicked. It never talks to the network:
// appSession passes callbacks in and calls the lobbyScreen_show* functions.
import type { ProtocolRoomSummary } from '../../shared/protocol';

export interface LobbyScreenActions {
  onNickname: (name: string) => void;
  onCreateRoom: (roomName: string) => void;
  onJoinRoom: (code: string) => void;
  onLeaveRoom: () => void;
}

const TEMPLATE = `
  <form class="panel" data-view="nickname">
    <h1>Kepler</h1>
    <p>A tiny planet. Walk around with friends.</p>
    <input name="nickname" placeholder="Your nickname" maxlength="16" autocomplete="off" required />
    <button>Enter</button>
  </form>

  <div class="panel" data-view="lobby" hidden>
    <h2>Rooms</h2>
    <ul class="room-list" data-ref="rooms"></ul>
    <form data-ref="create">
      <input name="roomName" placeholder="New room name (optional)" maxlength="24" autocomplete="off" />
      <button>Create room</button>
    </form>
    <form data-ref="join">
      <input name="code" placeholder="Room code" maxlength="8" autocomplete="off" required />
      <button>Join by code</button>
    </form>
  </div>

  <div class="room-bar" data-view="room" hidden>
    <span data-ref="roomLabel"></span>
    <span class="hint">WASD / arrows to walk</span>
    <button data-ref="leave">Leave</button>
  </div>

  <div class="error" data-ref="error" hidden></div>
`;

let root: HTMLElement;
let actions: LobbyScreenActions;
let errorTimer = 0;

export function lobbyScreen_mount(container: HTMLElement, handlers: LobbyScreenActions): void {
  root = container;
  actions = handlers;
  root.innerHTML = TEMPLATE;

  lobbyScreen_onSubmit('[data-view="nickname"]', (form) => actions.onNickname(lobbyScreen_field(form, 'nickname')));
  lobbyScreen_onSubmit('[data-ref="create"]', (form) => actions.onCreateRoom(lobbyScreen_field(form, 'roomName')));
  lobbyScreen_onSubmit('[data-ref="join"]', (form) => actions.onJoinRoom(lobbyScreen_field(form, 'code')));
  lobbyScreen_get('[data-ref="leave"]').addEventListener('click', () => actions.onLeaveRoom());
}

export function lobbyScreen_showNickname(): void {
  lobbyScreen_showView('nickname');
}

export function lobbyScreen_showLobby(): void {
  lobbyScreen_showView('lobby');
}

export function lobbyScreen_showRoom(code: string, roomName: string, isHost: boolean): void {
  lobbyScreen_get('[data-ref="roomLabel"]').textContent = `${roomName} · code ${code}${isHost ? ' · you are host' : ''}`;
  lobbyScreen_showView('room');
}

export function lobbyScreen_setRooms(rooms: ProtocolRoomSummary[]): void {
  const list = lobbyScreen_get('[data-ref="rooms"]');
  list.replaceChildren();
  if (rooms.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'empty';
    empty.textContent = 'No rooms yet. Create one!';
    list.append(empty);
    return;
  }
  for (const room of rooms) {
    const full = room.playerCount >= room.maxPlayers;
    const button = document.createElement('button');
    button.disabled = full;
    // textContent, never innerHTML: room names are typed by other players.
    button.textContent = `${room.name} (${room.playerCount}/${room.maxPlayers})${full ? ' full' : ''}`;
    button.addEventListener('click', () => actions.onJoinRoom(room.code));
    const item = document.createElement('li');
    item.append(button);
    list.append(item);
  }
}

export function lobbyScreen_showError(message: string): void {
  const box = lobbyScreen_get('[data-ref="error"]');
  box.textContent = message;
  box.hidden = false;
  window.clearTimeout(errorTimer);
  errorTimer = window.setTimeout(() => (box.hidden = true), 4000);
}

function lobbyScreen_showView(name: 'nickname' | 'lobby' | 'room'): void {
  for (const view of root.querySelectorAll<HTMLElement>('[data-view]')) view.hidden = view.dataset.view !== name;
}

function lobbyScreen_onSubmit(selector: string, handler: (form: HTMLFormElement) => void): void {
  const form = lobbyScreen_get(selector) as HTMLFormElement;
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    handler(form);
    form.reset();
  });
}

function lobbyScreen_field(form: HTMLFormElement, name: string): string {
  return String(new FormData(form).get(name) ?? '').trim();
}

function lobbyScreen_get(selector: string): HTMLElement {
  const element = root.querySelector<HTMLElement>(selector);
  if (!element) throw new Error(`lobbyScreen: missing ${selector}`);
  return element;
}
