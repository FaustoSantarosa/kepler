// @file The in-flight HUD over the 3D view, from the last view handed in (hudView): each piece on its own canvas, painted again only when it changes (hudLayers).
// Always shown: the bottom band (health, sleep, food) and the key caps with their action labels, plus the minutes.
// The player hurt: paper turns emergency red and the health bar beats (hudAlarm).
// With the helmet on: the ambient sensor, the surface map, the solar system map and the comm bars. Inside a ship or dome,
// helmet or not: the solar system map seen from above and the comm bars, in the crew's ship its levels too (hudShip); the rest turns out of the screen (hudShift).
// Ink and paper (black and white) swap at night. Every number is in hudScreen.config.json (interface lab).
import type { HudDrawCurves, HudDrawFrame } from './hudDraw';
import { hudGlyph_version } from './hudGlyph';
import { hudLayers_hide, hudLayers_mount, hudLayers_paint, hudLayers_takePainted, hudLayers_turn } from './hudLayers';
import { hudDraw_CONFIG, hudDraw_curves, hudDraw_leave, hudDraw_size, hudDraw_turned } from './hudDraw';
import { hudAlarm_drain, hudAlarm_health, hudAlarm_healthBox } from './hudAlarm';
import { hudAmbient_box, hudAmbient_draw, hudAmbient_key, hudAmbient_place } from './hudAmbient';
import { hudBand_bars, hudBand_barsKey, hudBand_caps, hudBand_capsBox, hudBand_capsKey, hudBand_height, hudBand_verbs, hudBand_verbsBox, hudBand_verbsKey } from './hudBand';
import { hudChart_of } from './hudChart';
import { hudComm_bars, hudComm_deaf, hudComm_draw, hudComm_overhang, hudComm_width } from './hudComm';
import type { HudMapHide, HudMapPlace } from './hudMap';
import { hudMap_alarmed, hudMap_at, hudMap_draw, hudMap_key, hudMap_overhang, hudMap_reach, hudMap_spins } from './hudMap';
import { hudRadiation_angle, hudRadiation_box, hudRadiation_draw, hudRadiation_key } from './hudRadiation';
import { hudShift_of, hudShift_set } from './hudShift';
import { hudShip_box, hudShip_draw, hudShip_key } from './hudShip';
import { hudSystem_box, hudSystem_dots, hudSystem_dotsBox, hudSystem_dotsKey, hudSystem_draw, hudSystem_key, hudSystem_sunHoles } from './hudSystem';
import { hudTravel_box, hudTravel_draw, hudTravel_hides, hudTravel_isShip, hudTravel_line, hudTravel_note, hudTravel_place } from './hudTravel';
import type { HudView, HudViewMap } from './hudView';
import { uiText_t } from './uiText';

let root: HTMLElement | null = null;
let minutes: HTMLElement | null = null;
let view: HudView | null = null;
/** The last body's curves: kept while flying in space (the sensor stays where it was). */
let lastRadius = 10;
/** Steps from the player the map's circle shows (as last drawn). */
let mapReach = 20;
/** The map last drawn with its key, and the drawing of its marks. */
let shownMap: { map: HudViewMap | null; key: string } = { map: null, key: '' };
let mapMarks: (f: HudDrawFrame) => void = () => {};
let config = { at: -Infinity, text: '' };
/** What the minutes' text and zoom were last set to: writing them again would lay the page out every frame. */
let minutesText = '';
let zoom = 0;
/** When the red flash of a hit was first drawn (s); null = from the next frame on. */
let flash: number | null = -Infinity;
/** Time spent drawing since last asked (ms). */
let spent = 0;

export function hudScreen_mount(container: HTMLElement): void {
  root = document.createElement('div');
  root.className = 'hud';
  root.hidden = true;
  hudLayers_mount(root);
  minutes = document.createElement('div');
  minutes.className = 'hud-top';
  root.append(minutes);
  container.append(root);
  const hudScreen_loop = (time: number): void => {
    const start = performance.now();
    if (view && root && !root.hidden) hudScreen_draw(view, time / 1000);
    spent += performance.now() - start;
    requestAnimationFrame(hudScreen_loop);
  };
  requestAnimationFrame(hudScreen_loop);
}

/** Drawing time since the last call (ms), and the pieces painted (bits, hudLayers): for the ?log test flag. */
export function hudScreen_takeWork(): { ms: number; painted: number } {
  const work = { ms: spent, painted: hudLayers_takePainted() };
  spent = 0;
  return work;
}

export function hudScreen_hide(): void {
  if (root) root.hidden = true;
}

/** The new view (drawn from the next frame on). */
export function hudScreen_show(next: HudView): void {
  if (!root || !minutes) return;
  root.hidden = false;
  view = next;
  const word = uiText_t('survival');
  const text = `${word} ${next.minutes}`;
  if (text === minutesText) return;
  minutesText = text;
  const small = document.createElement('span');
  small.textContent = word;
  minutes.replaceChildren(small, ` ${next.minutes}`);
}

/** The player was hit: all as red as in low health for a few frames (alarm.flashSeconds). */
export function hudScreen_flash(): void {
  flash = null;
}

/** The bottom band's height (CSS pixels): the 3D view is drawn above it. */
export function hudScreen_bandHeight(): number {
  return hudBand_height();
}

/** How many steps from the player the map can show: no need to lay cells out further. */
export function hudScreen_mapReach(): number {
  return mapReach;
}

function hudScreen_draw(real: HudView, time: number): void {
  if (!root) return;
  flash ??= time;
  const v: HudView = time - flash < hudDraw_CONFIG.alarm.flashSeconds ? { ...real, healthLevel: 'hurt' } : real;
  const size = hudDraw_size();
  const w = root.clientWidth / size;
  const full = root.clientHeight / size;
  const ratio = (window.devicePixelRatio || 1) * size;
  if (minutes && zoom !== size) minutes.style.zoom = String((zoom = size));
  const colors = hudDraw_CONFIG.colors;
  if (v.landed && v.system) lastRadius = v.system.radius;
  const curves: HudDrawCurves = hudDraw_curves(w, lastRadius);
  const f = {
    w, h: full - hudBand_height() / size, full, time, beats: v.beats, night: v.night,
    ink: v.night ? colors.paper : colors.ink, paper: v.healthLevel === 'hurt' ? colors.emergency : v.night ? colors.ink : colors.paper, curves,
  };
  const common = `${w}|${full}|${ratio}|${v.night}|${f.paper}|${lastRadius}|${hudGlyph_version()}|${hudScreen_config(time)}`;
  hudShift_set(v.inside !== '', time);
  hudTravel_note(v);
  if (v.helmetOn || v.inside) hudScreen_maps(v, f, ratio, size, common);
  else hudScreen_bare(v, f, ratio, common);
  const moved = hudTravel_isShip() ? hudShift_of('spread', time) : 0;
  const { ship } = v;
  if (ship && moved > 0) hudLayers_paint('levels', `${common}|${hudShip_key(ship, moved)}`, hudShip_box(ship), f, ratio, (on) => hudShip_draw(on, ship, moved));
  else hudLayers_hide('levels');
  hudLayers_paint('caps', `${common}|${hudBand_capsKey(v, moved)}`, hudBand_capsBox(f, moved), f, ratio, (on) => hudBand_caps(on, v, moved));
  hudLayers_paint('verbs', `${common}|${hudBand_verbsKey(v)}`, hudBand_verbsBox(f, v.landed), f, ratio, (on) => hudBand_verbs(on, v));
  // The bars shrink a pixel at a time, all the time: a strip of their own.
  hudLayers_paint('bars', `${common}|${hudBand_barsKey(v, w * ratio, time)}`, { x: 0, y: f.h, w, h: full - f.h }, f, ratio, (on) => hudBand_bars(on, v));
  if (real.healthLevel === 'hurt') hudLayers_paint('alarm', `${common}|${v.beats}|${v.health}`, hudAlarm_healthBox(f), f, ratio, (on) => hudAlarm_health(on, v.health));
  else hudLayers_hide('alarm');
}

/** Outside with no helmet there are no instruments; but what is costing health must be told: the radiation's arrow, the air's and the battery's dots. */
function hudScreen_bare(v: HudView, f: Omit<HudDrawFrame, 'g'>, ratio: number, common: string): void {
  hudLayers_hide('ambient', 'system', 'map', 'marks', 'travel', 'comm');
  const { radiation, oxygen, temperature } = v.drains;
  const angle = hudRadiation_angle(v.ambient.radiation, f.time);
  hudLayers_turn(['radiation', 'dots'], 0, 0, 0);
  if (radiation) {
    const at = hudAmbient_place(f);
    hudLayers_paint('radiation', `${common}|bare|${hudRadiation_key(angle, true, f.time)}`, hudRadiation_box(at), f, ratio, (on) => hudRadiation_draw(on, at, angle, true, true));
  } else hudLayers_hide('radiation');
  if (oxygen || temperature) {
    const only: HudView = { ...v, battery: null, oxygen: 0, jet: 0, oxygenLow: false, oxygenBlink: false, jetBlink: false };
    hudLayers_paint('dots', `${common}|bare|${hudSystem_dotsKey(only, f.time)}`, hudSystem_dotsBox(f), f, ratio, (on) => hudSystem_dots(on, only));
  } else hudLayers_hide('dots');
}

/**
 * The maps, the ambient sensor, the dots and the comm bars. On foot (helmet on) and inside a ship or dome they differ:
 * hudShift says how far each step is between the two. Those that leave the screen turn round the curves' center.
 */
function hudScreen_maps(v: HudView, f: Omit<HudDrawFrame, 'g'>, ratio: number, size: number, common: string): void {
  const { curves, time, w, full } = f;
  const { ambient, system } = v;
  const out = hudShift_of('leave', time);
  const lines = v.helmetOn ? hudShift_of('lines', time) : 1;
  /** On foot, or on the way in or out: a helmet's. */
  const onFoot = v.helmetOn && v.landed && out < 1;
  const line = hudDraw_CONFIG.lines.main;
  // Bottom to top: the radiation arrow and the ambient sensor over it (on a body), the system map, the surface map, its marks, the comm bars.
  const map = hudMap_at(curves);
  mapReach = hudMap_reach(map.r);
  const chart = system ? hudChart_of(f, system, hudShift_of('spread', time)) : null;
  const at = hudAmbient_place(f);
  const turn = out * hudDraw_leave(curves, at.x, at.y, at.r + line, w);
  const dim = v.drains.temperature && !hudAlarm_drain(time);
  if (onFoot) {
    hudLayers_paint('ambient', `${common}|${hudAmbient_key(ambient, ratio, time)}|${system?.suns}|${out > 0}|${dim}`, hudAmbient_box(f), f, ratio, (on) => {
      hudAmbient_draw(on, ambient, at, dim);
      if (chart && out === 0) hudSystem_sunHoles(on, chart);
    });
  } else hudLayers_hide('ambient');
  if (onFoot && !ambient.broken) {
    const angle = hudRadiation_angle(ambient.radiation, time);
    hudLayers_paint('radiation', `${common}|${hudRadiation_key(angle, v.drains.radiation, time)}`, hudRadiation_box(at), f, ratio, (on) => hudRadiation_draw(on, at, angle, v.drains.radiation, false));
  } else hudLayers_hide('radiation');
  hudLayers_turn(['ambient', 'radiation'], turn, curves.cx * size, curves.cy * size);

  const onMap = onFoot && v.map !== null;
  const mapTurn = out * hudDraw_leave(curves, map.x, map.y, map.r + line + (v.map ? hudMap_overhang(v.map) : 0), 0);
  const travel = chart && hudTravel_place(f, v, chart, map);
  if (system && chart) {
    const heading = hudTravel_line(travel, chart);
    // The line to the CB curve goes first, in the first part of the curves' way.
    const gone = { line: Math.min(1, lines / Math.max(0.01, hudDraw_CONFIG.shift.lineShare)), curves: lines };
    const hole = hudDraw_turned(curves, map.x, map.y, mapTurn);
    const holes = onMap ? [{ ...hole, r: map.r + line / 2, both: v.map?.broken }] : [];
    hudLayers_paint('system', `${common}|${onMap}|${v.map?.broken}|${mapTurn}|${hudSystem_key(system, chart, gone, heading, ratio)}`, hudSystem_box(f, chart, heading), f, ratio, (on) => hudSystem_draw(on, system, chart, gone, holes, heading));
  } else hudLayers_hide('system');
  if (system && onFoot) {
    const box = hudSystem_dotsBox(f);
    hudLayers_paint('dots', `${common}|${hudSystem_dotsKey(v, time)}`, box, f, ratio, (on) => hudSystem_dots(on, v));
    hudLayers_turn(['dots'], out * hudDraw_leave(curves, box.x + box.w, box.y + box.h, 0, 0), curves.cx * size, curves.cy * size);
  } else hudLayers_hide('dots');
  if (onMap && v.map) hudScreen_map(v.map, map, hudTravel_hides(v, time), common, f, ratio);
  else hudLayers_hide('map', 'marks');
  hudLayers_turn(['map', 'marks'], mapTurn, curves.cx * size, curves.cy * size);
  if (travel) hudLayers_paint('travel', `${common}|${Object.values(travel).map((n) => (typeof n === 'number' ? n.toFixed(2) : n))}`, hudTravel_box(travel), f, ratio, (on) => hudTravel_draw(on, travel));
  else hudLayers_hide('travel');

  const top = map.y + map.r + hudDraw_CONFIG.comm.top;
  const over = hudComm_overhang(v.comm);
  const { bars, key } = hudComm_bars(v, time);
  hudLayers_paint('comm', `${common}|${key}`, { x: 0, y: top - over, w: hudComm_width(bars) + over, h: Math.max(1, full - top + over) }, f, ratio, (on) => hudComm_draw(on, bars, top, hudComm_deaf(v.comm)));
}

/** The surface map: its cells, and over them the north arrow (which can spin) and the marks. */
function hudScreen_map(map: HudViewMap, at: HudMapPlace, hide: HudMapHide, common: string, f: Omit<HudDrawFrame, 'g'>, ratio: number): void {
  if (map !== shownMap.map) shownMap = { map, key: hudMap_key(map) };
  const key = `${common}|${shownMap.key}|${hide.me}|${hide.ship}`;
  const reach = at.r + hudMap_overhang(map);
  const box = { x: at.x - reach, y: at.y - reach, w: reach * 2, h: reach * 2 };
  hudLayers_paint('map', key, box, f, ratio, (on) => (mapMarks = hudMap_draw(on, map, at, hide)));
  hudLayers_paint('marks', `${key}|${hudMap_spins(map) || hudMap_alarmed(map) ? f.time : ''}`, box, f, ratio, (on) => mapMarks(on));
}

/** The config as text, read again a few times a second: the interface lab edits it in place. */
function hudScreen_config(time: number): string {
  if (time - config.at > 0.2 || time < config.at) config = { at: time, text: JSON.stringify(hudDraw_CONFIG) };
  return config.text;
}
