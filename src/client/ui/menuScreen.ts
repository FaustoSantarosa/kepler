// @file The HTML overlay: start screen, crew waiting room, in-flight bar, messages. Shows what it is given; reports clicks.
//
// This file decides nothing about the game or the network. appSession computes a "view" object
// (who is listed, which button is enabled, its label) and calls menuScreen_show*; clicks go back through callbacks.
import { config_NICKNAME_MAX_LENGTH } from '../../shared/config';

export interface MenuScreenActions {
  onFlySolo: (name: string) => void;
  onWaitForCrew: (name: string) => void;
  onConfirmName: (name: string) => void;
  onLaunch: () => void;
  onMakeHost: (memberId: string) => void;
  onLeave: () => void;
  onAbort: () => void;
}

export interface MenuScreenMember {
  id: string;
  /** null = not confirmed yet: shown as an empty slot. */
  name: string | null;
  isHost: boolean;
  isYou: boolean;
  online: boolean;
  canMakeHost: boolean;
}

export interface MenuScreenCrewView {
  link: string;
  /** null = this player still has to type and confirm a nickname. */
  myName: string | null;
  members: MenuScreenMember[];
  /** The host's launch button ("flight solo" / "take off"), or null for guests. */
  launch: { label: string; enabled: boolean } | null;
  /** Shown to guests instead of the launch button. */
  waitingText: string;
}

export interface MenuScreenFlightView {
  canAbort: boolean;
  canLeave: boolean;
}

const TEMPLATE = `
  <form class="panel" data-view="start">
    <h1>Kepler</h1>
    <p>A tiny planet. Fly alone or with your crew.</p>
    <input data-ref="startName" placeholder="Nickname" maxlength="${config_NICKNAME_MAX_LENGTH}" autocomplete="off" />
    <div class="row">
      <button type="button" data-ref="solo">Flight solo</button>
      <button type="submit" data-ref="crew">Wait for crew</button>
    </div>
  </form>

  <div class="panel" data-view="crew" hidden>
    <h2>Crew</h2>
    <form class="row" data-ref="nameForm">
      <input data-ref="crewName" placeholder="Your nickname" maxlength="${config_NICKNAME_MAX_LENGTH}" autocomplete="off" />
      <button type="submit" data-ref="confirm">Confirm</button>
    </form>
    <ul class="crew-list" data-ref="members"></ul>
    <button type="button" class="secondary" data-ref="copy">Copy crew link</button>
    <button type="button" data-ref="launch"></button>
    <p class="waiting" data-ref="waiting"></p>
    <button type="button" class="secondary" data-ref="leaveCrew">Leave crew</button>
  </div>

  <div class="flight-bar" data-view="flight" hidden>
    <span class="hint">WASD walk · QE turn · L jump · J/K hands · P pause</span>
    <button type="button" data-ref="abort">Abort mission</button>
    <button type="button" class="secondary" data-ref="leaveFlight">Leave</button>
  </div>

  <div class="message" data-ref="message" hidden></div>
`;

let root: HTMLElement;
let actions: MenuScreenActions;
let crewLink = '';
let messageTimer = 0;

export function menuScreen_mount(container: HTMLElement, handlers: MenuScreenActions): void {
  root = container;
  actions = handlers;
  root.innerHTML = TEMPLATE;

  const startName = menuScreen_input('startName');
  // "Wait for crew" needs a nickname; "flight solo" does not.
  startName.addEventListener('input', () => (menuScreen_button('crew').disabled = startName.value.trim() === ''));
  menuScreen_get('[data-view="start"]').addEventListener('submit', (event) => {
    event.preventDefault();
    if (startName.value.trim()) actions.onWaitForCrew(startName.value.trim());
  });
  menuScreen_button('solo').addEventListener('click', () => actions.onFlySolo(startName.value.trim()));

  const crewName = menuScreen_input('crewName');
  crewName.addEventListener('input', () => (menuScreen_button('confirm').disabled = crewName.value.trim() === ''));
  menuScreen_get('[data-ref="nameForm"]').addEventListener('submit', (event) => {
    event.preventDefault();
    if (crewName.value.trim()) actions.onConfirmName(crewName.value.trim());
  });

  menuScreen_button('copy').addEventListener('click', menuScreen_copyLink);
  menuScreen_button('launch').addEventListener('click', () => actions.onLaunch());
  menuScreen_button('leaveCrew').addEventListener('click', () => actions.onLeave());
  menuScreen_button('abort').addEventListener('click', () => actions.onAbort());
  menuScreen_button('leaveFlight').addEventListener('click', () => actions.onLeave());
}

export function menuScreen_showStart(prefillName: string): void {
  const input = menuScreen_input('startName');
  input.value = prefillName;
  input.dispatchEvent(new Event('input'));
  menuScreen_showView('start');
}

/** Can be called again on every crew change: the nickname being typed is kept. */
export function menuScreen_showCrew(view: MenuScreenCrewView, prefillName: string): void {
  crewLink = view.link;
  const nameForm = menuScreen_get('[data-ref="nameForm"]');
  const crewName = menuScreen_input('crewName');
  if (view.myName === null && nameForm.hidden) {
    crewName.value = prefillName;
    crewName.dispatchEvent(new Event('input'));
  }
  nameForm.hidden = view.myName !== null;

  const list = menuScreen_get('[data-ref="members"]');
  list.replaceChildren(...view.members.map(menuScreen_memberItem));

  const launch = menuScreen_button('launch');
  launch.hidden = view.launch === null;
  launch.textContent = view.launch?.label ?? '';
  launch.disabled = !view.launch?.enabled;
  const waiting = menuScreen_get('[data-ref="waiting"]');
  waiting.hidden = view.launch !== null;
  waiting.textContent = view.waitingText;
  menuScreen_showView('crew');
}

export function menuScreen_showFlight(view: MenuScreenFlightView): void {
  menuScreen_button('abort').hidden = !view.canAbort;
  menuScreen_button('leaveFlight').hidden = !view.canLeave;
  menuScreen_showView('flight');
}

export function menuScreen_showMessage(text: string): void {
  const box = menuScreen_get('[data-ref="message"]');
  box.textContent = text;
  box.hidden = false;
  window.clearTimeout(messageTimer);
  messageTimer = window.setTimeout(() => (box.hidden = true), 4000);
}

function menuScreen_memberItem(member: MenuScreenMember): HTMLLIElement {
  const item = document.createElement('li');
  item.classList.toggle('offline', !member.online);
  const name = document.createElement('span');
  name.className = 'name';
  // textContent, never innerHTML: names are typed by other players.
  name.textContent = member.name ?? '';
  const tags = document.createElement('span');
  tags.className = 'tags';
  tags.textContent = [member.isHost ? 'host' : '', member.isYou ? 'you' : '', member.online ? '' : 'offline'].filter(Boolean).join(' · ');
  item.append(name, tags);
  if (member.canMakeHost) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'secondary small';
    button.textContent = 'Make host';
    button.addEventListener('click', () => actions.onMakeHost(member.id));
    item.append(button);
  }
  return item;
}

function menuScreen_copyLink(): void {
  navigator.clipboard.writeText(crewLink).then(
    () => menuScreen_showMessage('Crew link copied. Send it to your friends.'),
    () => menuScreen_showMessage(crewLink), // clipboard blocked: show it so it can be copied by hand
  );
}

function menuScreen_showView(name: 'start' | 'crew' | 'flight'): void {
  for (const view of root.querySelectorAll<HTMLElement>('[data-view]')) view.hidden = view.dataset.view !== name;
}

function menuScreen_input(ref: string): HTMLInputElement {
  return menuScreen_get(`[data-ref="${ref}"]`) as HTMLInputElement;
}

function menuScreen_button(ref: string): HTMLButtonElement {
  return menuScreen_get(`[data-ref="${ref}"]`) as HTMLButtonElement;
}

function menuScreen_get(selector: string): HTMLElement {
  const element = root.querySelector<HTMLElement>(selector);
  if (!element) throw new Error(`menuScreen: missing ${selector}`);
  return element;
}
