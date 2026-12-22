// @file The HTML overlay: start screen, crew waiting room, in-flight bar, messages. Shows what it is given; reports clicks.
//
// This file decides nothing about the game or the network. appSession computes a "view" object
// (who is listed, which button is enabled, its label) and calls menuScreen_show*; clicks go back through callbacks.
import { config_CREW_NAME_MAX_LENGTH, config_NICKNAME_MAX_LENGTH } from '../../shared/config';
import { uiText_t } from './uiText';

export interface MenuScreenActions {
  onFlySolo: (name: string) => void;
  onWaitForCrew: (name: string) => void;
  onConfirmName: (name: string) => void;
  onLaunch: () => void;
  onMakeHost: (memberId: string) => void;
  onLeave: () => void;
  onAbort: () => void;
  /** A save file was picked on the start screen (its text). */
  onLoadFile: (text: string, nickname: string) => void;
  /** Host: crew name or difficulty changed. */
  onSetCrew: (crewName: string, difficulty: number) => void;
}

export interface MenuScreenStartView {
  prefillName: string;
  /** Hall of fame: "CREW NAME - MINUTES" and the players, or null to hide it. */
  fame: { title: string; players: string[] } | null;
}

export interface MenuScreenMember {
  id: string;
  /** null = not confirmed yet: shown as an empty slot. */
  name: string | null;
  isHost: boolean;
  isYou: boolean;
  online: boolean;
  canMakeHost: boolean;
  /** Host of a loaded game: the link that gives this empty seat to its player. */
  seatLink: string | null;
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
  crewName: string;
  difficulty: number;
  /** Only the host edits the crew name and difficulty. */
  canEditCrew: boolean;
  /** A loaded game: no plain crew link (only seat links). */
  loaded: boolean;
}

export interface MenuScreenFlightView {
  canAbort: boolean;
  canLeave: boolean;
}

/** Made when mounted, in the player's language. */
const menuScreen_template = (): string => `
  <form class="panel" data-view="start">
    <h1>Kepler</h1>
    <p>${uiText_t('tagline')}</p>
    <input data-ref="startName" placeholder="${uiText_t('nickname')}" maxlength="${config_NICKNAME_MAX_LENGTH}" autocomplete="off" />
    <div class="row">
      <button type="button" data-ref="solo">${uiText_t('flySolo')}</button>
      <button type="submit" data-ref="crew">${uiText_t('waitForCrew')}</button>
    </div>
    <button type="button" class="secondary" data-ref="load">${uiText_t('loadGame')}</button>
    <input type="file" accept=".json,.kepler,application/json" data-ref="file" hidden />
    <div class="fame" data-ref="fame" hidden></div>
  </form>

  <div class="panel" data-view="crew" hidden>
    <h2>${uiText_t('crew')}</h2>
    <form class="row" data-ref="nameForm">
      <input data-ref="crewName" placeholder="${uiText_t('yourNickname')}" maxlength="${config_NICKNAME_MAX_LENGTH}" autocomplete="off" />
      <button type="submit" data-ref="confirm">${uiText_t('confirm')}</button>
    </form>
    <div class="row" data-ref="crewEdit">
      <input data-ref="crewTitle" placeholder="${uiText_t('crewName')}" maxlength="${config_CREW_NAME_MAX_LENGTH}" autocomplete="off" />
      <select data-ref="difficulty" title="${uiText_t('difficulty')}">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<option value="${n}">${uiText_t('difficulty')} ${n}</option>`).join('')}</select>
    </div>
    <p class="small" data-ref="crewInfo"></p>
    <ul class="crew-list" data-ref="members"></ul>
    <button type="button" class="secondary" data-ref="copy">${uiText_t('copyLink')}</button>
    <button type="button" data-ref="launch"></button>
    <p class="waiting" data-ref="waiting"></p>
    <button type="button" class="secondary" data-ref="leaveCrew">${uiText_t('leaveCrew')}</button>
  </div>

  <div class="flight-bar" data-view="flight" hidden>
    <span class="hint">${uiText_t('flightKeys')}</span>
    <button type="button" data-ref="abort">${uiText_t('abort')}</button>
    <button type="button" class="secondary" data-ref="leaveFlight">${uiText_t('leave')}</button>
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
  root.innerHTML = menuScreen_template();

  const startName = menuScreen_input('startName');
  // "Wait for crew" needs a nickname; "flight solo" does not.
  startName.addEventListener('input', () => (menuScreen_button('crew').disabled = startName.value.trim() === ''));
  menuScreen_get('[data-view="start"]').addEventListener('submit', (event) => {
    event.preventDefault();
    if (startName.value.trim()) actions.onWaitForCrew(startName.value.trim());
  });
  menuScreen_button('solo').addEventListener('click', () => actions.onFlySolo(startName.value.trim()));
  const file = menuScreen_input('file');
  menuScreen_button('load').addEventListener('click', () => file.click());
  file.addEventListener('change', () => {
    const picked = file.files?.[0];
    file.value = '';
    if (picked) void picked.text().then((text) => actions.onLoadFile(text, startName.value.trim()));
  });
  const crewTitle = menuScreen_input('crewTitle');
  const difficulty = menuScreen_get('[data-ref="difficulty"]') as HTMLSelectElement;
  const menuScreen_sendCrew = (): void => actions.onSetCrew(crewTitle.value.trim(), Number(difficulty.value));
  crewTitle.addEventListener('change', menuScreen_sendCrew);
  difficulty.addEventListener('change', menuScreen_sendCrew);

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

export function menuScreen_showStart(view: MenuScreenStartView): void {
  const fame = menuScreen_get('[data-ref="fame"]');
  fame.hidden = view.fame === null;
  if (view.fame) {
    const title = document.createElement('strong');
    title.textContent = `${uiText_t('hallOfFame')}: ${view.fame.title}`;
    const players = document.createElement('p');
    players.className = 'small';
    players.textContent = view.fame.players.join(' · ');
    fame.replaceChildren(title, players);
  }
  const input = menuScreen_input('startName');
  input.value = view.prefillName;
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

  menuScreen_get('[data-ref="crewEdit"]').hidden = !view.canEditCrew;
  const crewTitle = menuScreen_input('crewTitle');
  const difficulty = menuScreen_get('[data-ref="difficulty"]') as HTMLSelectElement;
  if (document.activeElement !== crewTitle) crewTitle.value = view.crewName;
  if (document.activeElement !== difficulty) difficulty.value = String(view.difficulty);
  const info = menuScreen_get('[data-ref="crewInfo"]');
  info.hidden = view.canEditCrew;
  info.textContent = `${view.crewName || uiText_t('unnamedCrew')} · ${uiText_t('difficulty')} ${view.difficulty}${view.loaded ? ` · ${uiText_t('savedGame')}` : ''}`;
  menuScreen_button('copy').hidden = view.loaded;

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
  tags.textContent = [member.isHost ? uiText_t('tagHost') : '', member.isYou ? uiText_t('tagYou') : '', member.online ? '' : uiText_t('tagOffline')].filter(Boolean).join(' · ');
  item.append(name, tags);
  if (member.canMakeHost) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'secondary small';
    button.textContent = uiText_t('makeHost');
    button.addEventListener('click', () => actions.onMakeHost(member.id));
    item.append(button);
  }
  if (member.seatLink) {
    const link = member.seatLink;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'secondary small';
    button.textContent = uiText_t('copySeat');
    button.addEventListener('click', () => menuScreen_copy(link, uiText_t('seatCopied')));
    item.append(button);
  }
  return item;
}

function menuScreen_copyLink(): void {
  menuScreen_copy(crewLink, uiText_t('linkCopied'));
}

function menuScreen_copy(text: string, done: string): void {
  navigator.clipboard.writeText(text).then(
    () => menuScreen_showMessage(done),
    () => menuScreen_showMessage(text), // clipboard blocked: show it so it can be copied by hand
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
