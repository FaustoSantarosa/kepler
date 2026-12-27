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
  /** The next graphics quality. */
  onQuality: () => void;
  /** 0–100, while the slider moves. */
  onVolume: (which: PauseScreenVolume, volume: number) => void;
  onMail: () => void;
  onSaveFinal: () => void;
  onBackToRoom: () => void;
  /** World check: this player refreshes the page; the host lets those who differ play, or goes on without them. */
  onRefresh: () => void;
  onCheckDecide: (play: boolean) => void;
}

/** The crew's voices, the score, the sounds outside. */
export type PauseScreenVolume = 'comm' | 'radio' | 'outside';

export interface PauseScreenPauseView {
  /** The crew robot's name, first in the list; '' = not named (no row). */
  robotName: string;
  players: { name: string; ready: boolean; isYou: boolean }[];
  canAbort: boolean;
  canLeave: boolean;
  /** The physical key bound to pause (= ready). */
  readyCode: string;
  /** Graphics quality now. */
  quality: 'high' | 'low' | 'auto' | 'toaster';
  volumes: Record<PauseScreenVolume, number>;
  /** Who does not have the host's world (app/appCheck), or null when everyone does. */
  check: PauseScreenCheckView | null;
}

export interface PauseScreenCheckView {
  rows: { name: string; reason: UiTextId }[];
  /** What this player can do about it: refresh (they differ), decide (host), or wait. */
  role: 'refresh' | 'decide' | 'wait';
}

export interface PauseScreenControlsView {
  /** Game key name, its label, and the physical keys bound to it. */
  rows: { key: string; label: UiTextId; codes: string[] }[];
  /** The microphone's key (fixed: not a game key). */
  micCode: string;
  /** The game key waiting for a press, or ''. */
  capturing: string;
  /** The microphone's key was just pressed for it: not allowed, still waiting. */
  refused: boolean;
  /** Flying the ship: W raises the nose instead of lowering it. */
  invertPitch: boolean;
}

export interface PauseScreenGameOverView {
  deadName: string;
  minutes: number;
  isHost: boolean;
  canLeave: boolean;
}

const QUALITY_TEXT: Record<PauseScreenPauseView['quality'], UiTextId> = { high: 'qualityHigh', low: 'qualityLow', auto: 'qualityAuto', toaster: 'qualityToaster' };

const VOLUME_TEXT: Record<PauseScreenVolume, UiTextId> = { comm: 'volumeComm', radio: 'volumeRadio', outside: 'volumeOutside' };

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
      reset: actions.onResetKeys, closeControls: actions.onCloseControls, invertPitch: actions.onInvertPitch, quality: actions.onQuality, mail: actions.onMail, saveFinal: actions.onSaveFinal,
      back: actions.onBackToRoom, refresh: actions.onRefresh, checkOut: () => actions.onCheckDecide(false), checkPlay: () => actions.onCheckDecide(true),
    };
    if (act === 'rebind') actions.onRebind(button.dataset.key ?? '');
    else map[act]?.();
  });
}

/** Volume sliders: heard while they move; then the keys go back to the game (P = ready). */
function pauseScreen_sliders(volumes: PauseScreenPauseView['volumes']): void {
  root.querySelectorAll<HTMLInputElement>('input[data-volume]').forEach((input) => {
    const which = input.dataset.volume as PauseScreenVolume;
    input.value = String(volumes[which]);
    input.oninput = () => actions.onVolume(which, Number(input.value));
    input.onpointerup = () => input.blur();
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
  const robot = view.robotName ? `<li class="robot"><span class="name">${pauseScreen_escape(view.robotName)}</span><span class="tags">${uiText_t('tagRobot')}</span></li>` : '';
  const list = view.players
    .map((p) => `<li class="${p.ready ? 'ready' : ''}"><span class="name">${pauseScreen_escape(p.name)}${p.isYou ? ' ·' : ''}</span><span class="tags">${uiText_t(p.ready ? 'ready' : 'notReady')}</span></li>`)
    .join('');
  const volumes = (Object.keys(VOLUME_TEXT) as PauseScreenVolume[])
    .map((which) => `<label class="bind-row"><span>${uiText_t(VOLUME_TEXT[which])}</span><input type="range" min="0" max="100" step="5" data-volume="${which}"></label>`)
    .join('');
  const drawn = pauseScreen_render('pause', `
    <div class="dialog" data-dialog="pause">
      <h2>${uiText_t('paused')}</h2>
      ${view.check ? pauseScreen_check(view.check) : `<p data-item="text">${pauseScreen_escape(uiText_t('pressReady', { p: pauseScreen_codeName(view.readyCode) }))}</p>`}
      <ul class="crew-list" data-item="list">${robot}${list}</ul>
      ${view.check?.role === 'refresh' ? '' : `<button type="button" data-act="ready" data-item="ready">${uiText_t('ready')} (${pauseScreen_escape(pauseScreen_codeName(view.readyCode))})</button>`}
      <button type="button" class="secondary" data-act="save" data-item="save">${uiText_t('save')}</button>
      <button type="button" class="secondary" data-act="controls" data-item="controls">${uiText_t('controls')}</button>
      <button type="button" class="secondary" data-act="quality" data-item="quality">${uiText_t(QUALITY_TEXT[view.quality])}</button>
      <div class="binds" data-item="volumes">${volumes}</div>
      ${view.canAbort ? `<button type="button" class="secondary" data-act="abort" data-item="abort">${uiText_t('abort')}</button>` : ''}
      ${view.canLeave ? `<button type="button" class="secondary" data-act="leave" data-item="leave">${uiText_t('leave')}</button>` : ''}
    </div>`);
  if (drawn) pauseScreen_sliders(view.volumes);
}

/** The world check's part of the pause panel. */
function pauseScreen_check(view: PauseScreenCheckView): string {
  const rows = view.rows.map((r) => `<strong>${pauseScreen_escape(uiText_t(r.reason, { name: r.name }))}</strong>`).join('<br>');
  const text = uiText_t(view.role === 'refresh' ? 'checkYou' : view.role === 'decide' ? 'checkHost' : 'checkWait');
  const buttons = view.role === 'refresh'
    ? `<button type="button" data-act="refresh">${uiText_t('checkRefresh')}</button>`
    : view.role === 'decide'
      ? `<button type="button" data-act="checkOut">${uiText_t('checkOut')}</button><button type="button" class="secondary" data-act="checkPlay">${uiText_t('checkPlay')}</button>`
      : '';
  return `<p class="check">${rows}<br>${text}</p>${buttons}`;
}

export function pauseScreen_showControls(view: PauseScreenControlsView): void {
  const rows = view.rows
    .map((r) => `<div class="bind-row"><span>${uiText_t(r.label)}</span><button type="button" class="secondary small" data-act="rebind" data-key="${r.key}">${
      view.capturing === r.key ? pauseScreen_escape(uiText_t(view.refused ? 'keyTaken' : 'pressAKey', { m: pauseScreen_codeName(view.micCode) })) : pauseScreen_escape(r.codes.map(pauseScreen_codeName).join(' / '))
    }</button></div>`)
    .join('');
  pauseScreen_render('controls', `
    <div class="dialog" data-dialog="controls">
      <h2>${uiText_t('controls')}</h2>
      <div class="binds">${rows}<div class="bind-row"><span>${uiText_t('mute')}</span><span>${pauseScreen_escape(pauseScreen_codeName(view.micCode))}</span></div></div>
      <button type="button" class="secondary small" data-act="invertPitch">${pauseScreen_hint(view.invertPitch ? 'invertPitchOn' : 'invertPitch', view, false)}</button>
      <p class="small">${pauseScreen_hint('hintHands', view, false)}</p>
      <p class="small">${pauseScreen_hint('hintShip', view, view.invertPitch)}</p>
      <div class="row">
        <button type="button" class="secondary" data-act="reset">${uiText_t('resetKeys')}</button>
        <button type="button" data-act="closeControls">${uiText_t('close')}</button>
      </div>
    </div>`);
}

/** A text about the keys, with the player's own (first) ones in it; `swapped`: W with S and A with D, as an inverted ship reads them. */
function pauseScreen_hint(id: UiTextId, view: PauseScreenControlsView, swapped: boolean): string {
  const pauseScreen_key = (key: string) => pauseScreen_codeName(view.rows.find((r) => r.key === key)?.codes[0] ?? '?');
  const [w, s, a, d] = (swapped ? ['back', 'forward', 'right', 'left'] : ['forward', 'back', 'left', 'right']).map(pauseScreen_key);
  const values = { w, s, a, d, q: pauseScreen_key('turnLeft'), e: pauseScreen_key('turnRight'), l: pauseScreen_key('jump'), j: pauseScreen_key('leftHand'), k: pauseScreen_key('rightHand') };
  return pauseScreen_escape(uiText_t(id, values)).replaceAll('\n', '<br>');
}

export function pauseScreen_showGameOver(view: PauseScreenGameOverView): void {
  pauseScreen_render('gameOver', `
    <div class="dialog" data-dialog="gameOver">
      <h2>${uiText_t('gameOver')}</h2>
      <p>${pauseScreen_escape(uiText_t('diedText', { name: view.deadName, minutes: view.minutes }))}</p>
      <button type="button" data-act="mail">${uiText_t('mail')}</button>
      <button type="button" class="secondary" data-act="saveFinal">${uiText_t('saveFinal')}</button>
      ${view.isHost ? `<button type="button" data-act="back">${uiText_t('backToRoom')}</button>` : ''}
      ${view.canLeave ? `<button type="button" class="secondary" data-act="leave">${uiText_t('leave')}</button>` : ''}
    </div>`);
}

/** Returns whether it drew the panel anew. */
function pauseScreen_render(kind: typeof shown, html: string): boolean {
  const held = kind === shown && root.querySelector('input:active') !== null; // a slider being dragged: draw after
  shown = kind;
  root.hidden = false;
  if (html === lastHtml || held) return false; // keep focus/hover when nothing changed
  lastHtml = html;
  root.innerHTML = html;
  return true;
}

/** "KeyW" -> "W", "ArrowUp" -> "↑". */
export function pauseScreen_codeName(code: string): string {
  const arrows: Record<string, string> = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' };
  return arrows[code] ?? code.replace(/^Key/, '').replace(/^Digit/, '');
}

function pauseScreen_escape(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
