// @file The in-flight HUD: ship stats (aboard), suit meters and outside measurements in separate boxes (instruments can be broken), alerts, what each hand holds, storage, minutes, a short log. Every element is either always shown or shown only with the helmet on (HUD_LAYER).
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

/** Always on screen, or only while the helmet is on (its display shows it). */
export type HudScreenLayer = 'always' | 'helmet';

/** Which elements the helmet shows. Name tags over the crew are helmet too (appHud, drawn by renderBubbles). */
export const hudScreen_LAYER: Record<'minutes' | 'suit' | 'outside' | 'ship' | 'hands' | 'hint' | 'log', HudScreenLayer> = {
  minutes: 'always',
  ship: 'always', // the ship's own display
  suit: 'helmet',
  outside: 'helmet',
  hands: 'always',
  hint: 'always',
  log: 'always',
};

export interface HudScreenAlert {
  /** Already in the player's language. */
  text: string;
  layer: HudScreenLayer;
}

export interface HudScreenView {
  /** The local astronaut wears the helmet: helmet elements show. */
  helmetOn: boolean;
  minutes: number;
  /** The suit's own meters. */
  meters: HudScreenMeter[];
  /** Outside measurements (air, temperature, radiation); null = a kind place, one "benign ambient" line instead. */
  outside: HudScreenMeter[] | null;
  /** The body's gravity (felt pull, 1 g = one z unit per tick per tick): always in the outside box. */
  gravity: HudScreenMeter;
  /** Aboard the ship: its stats (fuel, battery); null = not aboard. */
  ship: HudScreenMeter[] | null;
  alerts: HudScreenAlert[];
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
  const hudScreen_on = (layer: HudScreenLayer): boolean => layer === 'always' || view.helmetOn;
  const meters = view.meters.map(hudScreen_meter).join('');
  const outside = (view.outside ? view.outside.map(hudScreen_meter).join('') : `<div class="benign">${uiText_t('benignAmbient')}</div>`) + hudScreen_meter(view.gravity);
  const suitBox = hudScreen_on(hudScreen_LAYER.suit) ? `<div class="hud-meters"><div class="box-title">${uiText_t('suitBox')}</div>${meters}</div>` : '';
  const outsideBox = hudScreen_on(hudScreen_LAYER.outside) ? `<div class="hud-meters outside"><div class="box-title">${uiText_t('outsideBox')}</div>${outside}</div>` : '';
  const shipBox = view.ship && hudScreen_on(hudScreen_LAYER.ship) ? `<div class="hud-meters"><div class="box-title">${uiText_t('shipBox')}</div>${view.ship.map(hudScreen_meter).join('')}</div>` : '';
  const alerts = view.alerts.filter((a) => hudScreen_on(a.layer)).map((a) => `<div class="alert">${a.text}</div>`).join('');
  const stored = view.stored.length ? `<div class="stored">${uiText_t('storage')}: ${view.stored.map(hudScreen_escape).join(', ')}</div>` : '';
  const hint = hudScreen_on(hudScreen_LAYER.hint) ? `<div class="hint">${hudScreen_escape(view.hint)}</div>` : '';
  const hands = hudScreen_on(hudScreen_LAYER.hands)
    ? `<div class="hud-hands">
      <div class="hand"><b>${uiText_t('leftHand')}</b> ${hudScreen_escape(view.leftHand || uiText_t('empty'))}</div>
      <div class="hand"><b>${uiText_t('rightHand')}</b> ${hudScreen_escape(view.rightHand || uiText_t('empty'))}</div>
      ${stored}
      ${hint}
    </div>`
    : '';
  const minutes = hudScreen_on(hudScreen_LAYER.minutes) ? `<div class="hud-top"><span class="minutes">${view.minutes} ${uiText_t('minutes')}</span></div>` : '';
  const log = hudScreen_on(hudScreen_LAYER.log) ? `<div class="hud-log">${view.log.map((line) => `<div>${hudScreen_escape(line)}</div>`).join('')}</div>` : '';
  root.innerHTML = `
    ${minutes}
    <div class="hud-boxes">${shipBox}${suitBox}${outsideBox}</div>
    <div class="hud-alerts">${alerts}</div>
    ${hands}
    ${log}`;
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
