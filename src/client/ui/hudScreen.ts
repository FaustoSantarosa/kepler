// @file The in-flight HUD: suit meters and outside measurements in separate boxes (instruments can be broken), alerts, what each hand holds, storage, minutes, a short log.
import type { UiTextId } from './uiText';
import { uiText_t } from './uiText';

export interface HudScreenMeter {
  label: UiTextId;
  /** 0..1 */
  value: number;
  /** Shown next to the bar ("12°C", "3/9"). */
  text: string;
  /** Instrument broken: the bar is hidden. */
  broken: boolean;
  danger: boolean;
}

export interface HudScreenView {
  minutes: number;
  /** The suit's own meters. */
  meters: HudScreenMeter[];
  /** Outside measurements (air, temperature, radiation); null = a kind place, one "benign ambient" line instead. */
  outside: HudScreenMeter[] | null;
  /** Alert lines, already in the player's language. */
  alerts: string[];
  leftHand: string;
  rightHand: string;
  stored: string[];
  /** What a J / K tap would do now when it does not act on the thing in front ("J Eat"), or the flight keys. */
  hint: string;
  log: string[];
}

let root: HTMLElement | null = null;

export function hudScreen_mount(container: HTMLElement): void {
  root = document.createElement('div');
  root.className = 'hud';
  root.hidden = true;
  container.append(root);
}

export function hudScreen_hide(): void {
  if (root) root.hidden = true;
}

export function hudScreen_show(view: HudScreenView): void {
  if (!root) return;
  root.hidden = false;
  const meters = view.meters.map(hudScreen_meter).join('');
  const outside = view.outside ? view.outside.map(hudScreen_meter).join('') : `<div class="benign">${uiText_t('benignAmbient')}</div>`;
  const alerts = view.alerts.map((a) => `<div class="alert">${a}</div>`).join('');
  const stored = view.stored.length ? `<div class="stored">${uiText_t('storage')}: ${view.stored.map(hudScreen_escape).join(', ')}</div>` : '';
  root.innerHTML = `
    <div class="hud-top"><span class="minutes">${view.minutes} ${uiText_t('minutes')}</span></div>
    <div class="hud-boxes">
      <div class="hud-meters"><div class="box-title">${uiText_t('suitBox')}</div>${meters}</div>
      <div class="hud-meters outside"><div class="box-title">${uiText_t('outsideBox')}</div>${outside}</div>
    </div>
    <div class="hud-alerts">${alerts}</div>
    <div class="hud-hands">
      <div class="hand"><b>${uiText_t('leftHand')}</b> ${hudScreen_escape(view.leftHand || uiText_t('empty'))}</div>
      <div class="hand"><b>${uiText_t('rightHand')}</b> ${hudScreen_escape(view.rightHand || uiText_t('empty'))}</div>
      ${stored}
      <div class="hint">${hudScreen_escape(view.hint)}</div>
    </div>
    <div class="hud-log">${view.log.map((line) => `<div>${hudScreen_escape(line)}</div>`).join('')}</div>`;
}

function hudScreen_meter(m: HudScreenMeter): string {
  const bar = m.broken
    ? `<span class="meter-broken">— ${uiText_t('broken')} —</span>`
    : `<span class="meter-bar${m.danger ? ' danger' : ''}"><span style="width:${Math.round(Math.max(0, Math.min(1, m.value)) * 100)}%"></span></span><span class="meter-text">${hudScreen_escape(m.text)}</span>`;
  return `<div class="meter"><span class="meter-label">${uiText_t(m.label)}</span>${bar}</div>`;
}

/** Names come from other players: never inject HTML. */
function hudScreen_escape(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
