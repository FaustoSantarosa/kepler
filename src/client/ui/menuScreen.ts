// @file The HTML overlay: start screen, in-flight bar, messages, and which screen shows (the waiting room's dialog is waitingScreen). Shows what it is given; reports clicks.
//
// This file decides nothing about the game or the network. appSession computes a "view" object
// (who is listed, which button is enabled, its label) and calls menuScreen_show*; clicks go back through callbacks.
import { config_NICKNAME_MAX_LENGTH } from '../../shared/config';
import { uiText_t } from './uiText';
import type { WaitingScreenActions, WaitingScreenView } from './waitingScreen';
import { waitingScreen_mount, waitingScreen_show } from './waitingScreen';

export interface MenuScreenActions extends Omit<WaitingScreenActions, 'onCopy'> {
  onFlySolo: (name: string) => void;
  onWaitForCrew: (name: string) => void;
  onAbort: () => void;
  /** A save file was picked on the start screen (its text). */
  onLoadFile: (text: string, nickname: string) => void;
}

export interface MenuScreenStartView {
  prefillName: string;
  /** Hall of fame: "CREW NAME - MINUTES" and the players, or null to hide it. */
  fame: { title: string; players: string[] } | null;
}

export interface MenuScreenFlightView {
  canAbort: boolean;
  canLeave: boolean;
}

/** Made when mounted, in the player's language. */
const menuScreen_template = (): string => `
  <form class="dialog" data-dialog="start" data-view="start">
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

  <div class="flight-bar" data-view="flight" hidden>
    <span class="hint">${uiText_t('flightKeys')}</span>
    <button type="button" data-ref="abort">${uiText_t('abort')}</button>
    <button type="button" class="secondary" data-ref="leaveFlight">${uiText_t('leave')}</button>
  </div>

  <div class="message" data-ref="message" hidden></div>
`;

let root: HTMLElement;
let actions: MenuScreenActions;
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
  waitingScreen_mount(root, { ...actions, onCopy: menuScreen_copy });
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
export function menuScreen_showCrew(view: WaitingScreenView, prefillName: string): void {
  waitingScreen_show(view, prefillName);
  menuScreen_showView('crew');
}

export function menuScreen_showFlight(view: MenuScreenFlightView): void {
  menuScreen_button('abort').hidden = !view.canAbort;
  menuScreen_button('leaveFlight').hidden = !view.canLeave;
  menuScreen_showView('flight');
}

/** No screen of its own: the picture alone (messages still show). */
export function menuScreen_showNothing(): void {
  menuScreen_showView('none');
}

export function menuScreen_showMessage(text: string): void {
  const box = menuScreen_get('[data-ref="message"]');
  box.textContent = text;
  box.hidden = false;
  window.clearTimeout(messageTimer);
  messageTimer = window.setTimeout(() => (box.hidden = true), 4000);
}

function menuScreen_copy(text: string, done: string): void {
  navigator.clipboard.writeText(text).then(
    () => menuScreen_showMessage(done),
    () => menuScreen_showMessage(text), // clipboard blocked: show it so it can be copied by hand
  );
}

function menuScreen_showView(name: 'start' | 'crew' | 'flight' | 'none'): void {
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
