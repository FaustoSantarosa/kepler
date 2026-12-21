// @file In-flight panels: pause menu (ready list, save, controls, abort, leave), key bindings, and the game-over panel.
import type { UiTextId } from './uiText';
import { uiText_t } from './uiText';

export interface PauseScreenActions {
  onReady: () => void;
  onSave: () => void;
  onAbort: () => void;
  onLeave: () => void;
  onControls: () => void;
  onRebind: (key: string) => void;
  onResetKeys: () => void;
  onCloseControls: () => void;
  onInvertPitch: () => void;
  onMail: () => void;
  onSaveFinal: () => void;
  onBackToRoom: () => void;
}

export interface PauseScreenPauseView {
  players: { name: string; ready: boolean; isYou: boolean }[];
  canAbort: boolean;
  canLeave: boolean;
}

export interface PauseScreenControlsView {
  /** Game key name, its label, and the physical keys bound to it. */
  rows: { key: string; label: UiTextId; codes: string[] }[];
  /** The game key waiting for a press, or ''. */
  capturing: string;
  /** Flying the ship: W raises the nose instead of lowering it. */
  invertPitch: boolean;
}

export interface PauseScreenGameOverView {
  deadName: string;
  minutes: number;
  isHost: boolean;
  canLeave: boolean;
}

let root: HTMLElement;
let actions: PauseScreenActions;
let shown: 'none' | 'pause' | 'controls' | 'gameOver' = 'none';
let lastHtml = '';

export function pauseScreen_mount(container: HTMLElement, handlers: PauseScreenActions): void {
  actions = handlers;
  root = document.createElement('div');
  root.className = 'overlay';
  root.hidden = true;
  container.append(root);
  root.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest('button');
    if (!button) return;
    const act = button.dataset.act ?? '';
    const map: Record<string, () => void> = {
      ready: actions.onReady, save: actions.onSave, abort: actions.onAbort, leave: actions.onLeave, controls: actions.onControls,
      reset: actions.onResetKeys, closeControls: actions.onCloseControls, invertPitch: actions.onInvertPitch, mail: actions.onMail, saveFinal: actions.onSaveFinal,
      back: actions.onBackToRoom,
    };
    if (act === 'rebind') actions.onRebind(button.dataset.key ?? '');
    else map[act]?.();
  });
}

export function pauseScreen_hide(): void {
  shown = 'none';
  lastHtml = '';
  root.hidden = true;
}

export function pauseScreen_isOpen(): boolean {
  return shown !== 'none';
}

export function pauseScreen_showPause(view: PauseScreenPauseView): void {
  const list = view.players
    .map((p) => `<li class="${p.ready ? 'ready' : ''}"><span class="name">${pauseScreen_escape(p.name)}${p.isYou ? ' ·' : ''}</span><span class="tags">${uiText_t(p.ready ? 'ready' : 'notReady')}</span></li>`)
    .join('');
  pauseScreen_render('pause', `
    <div class="panel">
      <h2>${uiText_t('paused')}</h2>
      <p>${uiText_t('pressReady')}</p>
      <ul class="crew-list">${list}</ul>
      <button type="button" data-act="ready">${uiText_t('ready')} (P)</button>
      <button type="button" class="secondary" data-act="save">${uiText_t('save')}</button>
      <button type="button" class="secondary" data-act="controls">${uiText_t('controls')}</button>
      ${view.canAbort ? `<button type="button" class="secondary" data-act="abort">${uiText_t('abort')}</button>` : ''}
      ${view.canLeave ? `<button type="button" class="secondary" data-act="leave">${uiText_t('leave')}</button>` : ''}
    </div>`);
}

export function pauseScreen_showControls(view: PauseScreenControlsView): void {
  const rows = view.rows
    .map((r) => `<div class="bind-row"><span>${uiText_t(r.label)}</span><button type="button" class="secondary small" data-act="rebind" data-key="${r.key}">${
      view.capturing === r.key ? uiText_t('pressAKey') : pauseScreen_escape(r.codes.map(pauseScreen_codeName).join(' / '))
    }</button></div>`)
    .join('');
  pauseScreen_render('controls', `
    <div class="panel">
      <h2>${uiText_t('controls')}</h2>
      <div class="binds">${rows}</div>
      <button type="button" class="secondary small" data-act="invertPitch">${uiText_t(view.invertPitch ? 'invertPitchOn' : 'invertPitch')}</button>
      <p class="small">${uiText_t('hintHelp')}</p>
      <div class="row">
        <button type="button" class="secondary" data-act="reset">${uiText_t('resetKeys')}</button>
        <button type="button" data-act="closeControls">${uiText_t('close')}</button>
      </div>
    </div>`);
}

export function pauseScreen_showGameOver(view: PauseScreenGameOverView): void {
  pauseScreen_render('gameOver', `
    <div class="panel">
      <h2>${uiText_t('gameOver')}</h2>
      <p>${pauseScreen_escape(uiText_t('diedText', { name: view.deadName, minutes: view.minutes }))}</p>
      <button type="button" data-act="mail">${uiText_t('mail')}</button>
      <button type="button" class="secondary" data-act="saveFinal">${uiText_t('saveFinal')}</button>
      ${view.isHost ? `<button type="button" data-act="back">${uiText_t('backToRoom')}</button>` : ''}
      ${view.canLeave ? `<button type="button" class="secondary" data-act="leave">${uiText_t('leave')}</button>` : ''}
    </div>`);
}

function pauseScreen_render(kind: typeof shown, html: string): void {
  shown = kind;
  root.hidden = false;
  if (html === lastHtml) return; // keep focus/hover when nothing changed
  lastHtml = html;
  root.innerHTML = html;
}

/** "KeyW" -> "W", "ArrowUp" -> "↑". */
export function pauseScreen_codeName(code: string): string {
  const arrows: Record<string, string> = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' };
  return arrows[code] ?? code.replace(/^Key/, '').replace(/^Digit/, '');
}

function pauseScreen_escape(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
