// @file The HUD's always-shown part: the bottom band (health full width; sleep and food from the middle out, on opaque
// backgrounds, so the 3D view ends above it) and the key caps (movement block, J K L, J and K
// together, P) with their action labels and the contour that loads round them. A key with nothing to do is not drawn.
import { hudAlarm_drain } from './hudAlarm';
import type { HudDrawFrame } from './hudDraw';
import { hudDraw_CONFIG, hudDraw_FONT, hudDraw_size } from './hudDraw';
import { hudGlyph_draw } from './hudGlyph';
import type { HudView, HudViewKey, HudViewLabel } from './hudView';
import { pauseScreen_codeName } from './pauseScreen';
import type { UiTextId } from './uiText';
import { uiText_t, uiText_thing } from './uiText';

/** Words shared by the ship, L and the menu are act_, the hands' verb_. */
const ACTS = new Set(['leave', 'warp', 'reverse', 'takeOff', 'propulsion', 'jump', 'jet', 'duck', 'callRobot', 'callRobots']);

/** The band's height in whole CSS pixels (global size included): the 3D view stops above it. */
export function hudBand_height(): number {
  return Math.round((hudDraw_CONFIG.band.healthHeight + hudDraw_CONFIG.band.barsHeight) * hudDraw_size());
}

/** An action's words in the player's language. */
export function hudBand_label({ id, name }: Pick<HudViewLabel, 'id' | 'name'>): string {
  return uiText_t((ACTS.has(id) ? `act_${id}` : `verb_${id}`) as UiTextId, { name: name || uiText_thing('robot') });
}

/** The bars' lengths as text; `pixels` = the canvas's width (they change by whole pixels). */
export function hudBand_barsKey(view: HudView, pixels: number, time: number): string {
  const { food, sleep } = view.drains;
  return `${food}|${sleep}|${(food || sleep) && hudAlarm_drain(time)}|${view.healthLevel}|${[view.health, view.sleep, view.food].map((v) => Math.round(hudBand_clamp(v) * pixels))}`;
}

/** The key caps along the bottom edge; the others (hands, jump) are in the middle of the view, with their labels. */
const CAPS: readonly HudViewKey[] = ['turnLeft', 'forward', 'turnRight', 'left', 'back', 'right', 'pause'];
/** The walking block's places, column and row up from the bottom: on foot, and in a ship. */
const PLACES: readonly { key: HudViewKey; foot: readonly [number, number]; ship: readonly [number, number] }[] = [
  { key: 'turnLeft', foot: [0, 1], ship: [0, 2] }, { key: 'forward', foot: [1, 1], ship: [1, 2] },
  { key: 'left', foot: [0, 0], ship: [0, 1] }, { key: 'right', foot: [2, 0], ship: [2, 1] },
  { key: 'back', foot: [1, 0], ship: [1, 0] }, { key: 'turnRight', foot: [2, 1], ship: [2, 0] },
];

/** Everything the bottom caps' picture depends on, as text; `moved`: 0 on foot … 1 in a ship. */
export function hudBand_capsKey(view: HudView, moved: number): string {
  return `${moved}|${view.keys.walk}|${view.keys.turn}|${CAPS.filter((key) => view.pressed.has(key))}|${Object.values(view.codes)}`;
}

/** Everything the picture of the hands' and jump's caps depends on, as text. */
export function hudBand_verbsKey(view: HudView): string {
  return `${view.landed}|${[...view.pressed].filter((key) => !CAPS.includes(key))}|${Object.values(view.codes)}|${Object.entries(view.keys.labels).map(([key, l]) => `${key}:${l.id},${l.name ?? ''},${l.what ?? ''},${l.dim},${l.off},${Math.round(l.load * 100)}`)}`;
}

/** The strip holding the bottom caps. */
export function hudBand_capsBox(f: Pick<HudDrawFrame, 'w' | 'h'>, moved: number): { x: number; y: number; w: number; h: number } {
  const k = hudDraw_CONFIG.keys;
  const h = hudDraw_CONFIG.layout.margin + (k.size + k.gap) * (moved > 0 ? 3 : 2) + 2;
  return { x: 0, y: f.h - h, w: f.w, h };
}

/** The strip holding the hands' and jump's caps, as wide as the view (labels have any length). */
export function hudBand_verbsBox(f: Pick<HudDrawFrame, 'w' | 'h'>, landed: boolean): { x: number; y: number; w: number; h: number } {
  const k = hudDraw_CONFIG.keys;
  const round = k.loadGap + k.loadWidth + 1;
  const hands = (0.5 + (landed ? k.handY : k.spaceHandY)) * f.h;
  const jump = (0.5 + (landed ? k.jumpY : k.spaceJumpY)) * f.h;
  const y = Math.min(hands, jump - k.combinedGap - k.size) - round;
  return { x: 0, y, w: f.w, h: Math.max(hands, jump) + k.size + round - y };
}

export function hudBand_bars(f: HudDrawFrame, view: HudView): void {
  const g = f.g;
  const band = hudDraw_CONFIG.band;
  const colors = hudDraw_CONFIG.colors;
  const half = f.w / 2;
  // Sleep (left) and food (right) from the middle out; health below, full width.
  g.fillStyle = colors.barsBack;
  g.fillRect(0, f.h, f.w, band.barsHeight);
  g.fillStyle = colors.sleep;
  g.fillRect(half - half * hudBand_clamp(view.sleep), f.h, half * hudBand_clamp(view.sleep), band.barsHeight);
  g.fillStyle = colors.food;
  g.fillRect(half, f.h, half * hudBand_clamp(view.food), band.barsHeight);
  // Its lack is costing health: its whole half flashes red.
  g.fillStyle = colors.emergency;
  if (view.drains.sleep && hudAlarm_drain(f.time)) g.fillRect(0, f.h, half, band.barsHeight);
  if (view.drains.food && hudAlarm_drain(f.time)) g.fillRect(half, f.h, half, band.barsHeight);
  g.fillStyle = colors.healthBack;
  g.fillRect(0, f.h + band.barsHeight, f.w, band.healthHeight);
  g.fillStyle = view.healthLevel === 'hurt' ? colors.emergency : view.healthLevel === 'warn' ? colors.healthWarn : colors.healthGood;
  g.fillRect(0, f.h + band.barsHeight, f.w * hudBand_clamp(view.health), band.healthHeight);
}

/** The caps along the bottom edge: walking and turning on the left, the menu on the right. */
export function hudBand_caps(f: HudDrawFrame, view: HudView, moved: number): void {
  const k = hudDraw_CONFIG.keys;
  const m = hudDraw_CONFIG.layout.margin;
  const step = k.size + k.gap;
  for (const { key, foot, ship } of PLACES) {
    if (!(key === 'turnLeft' || key === 'turnRight' ? view.keys.turn : view.keys.walk)) continue;
    const [column, row] = foot.map((from, i) => from + (ship[i] - from) * moved);
    hudBand_cap(f, view, key, m + column * step, f.h - m - k.size - row * step);
  }
  hudBand_group(f, view, ['pause'], f.w - m - k.size, f.h - m - k.size, uiText_t('act_pause'), 'left');
}

/** The hands' and jump's caps with what they would do now. */
export function hudBand_verbs(f: HudDrawFrame, view: HudView): void {
  const k = hudDraw_CONFIG.keys;
  const { leftHand, rightHand, jump, both } = view.keys.labels;
  const cx = f.w / 2;
  const cy = f.h / 2;
  // J and K mirror each other about the middle (their inner edges `handX` from it); L with its label is centred.
  const handX = (view.landed ? k.handX : k.spaceHandX) * f.h;
  const handY = cy + (view.landed ? k.handY : k.spaceHandY) * f.h;
  const jumpY = cy + (view.landed ? k.jumpY : k.spaceJumpY) * f.h;
  if (leftHand) hudBand_group(f, view, ['leftHand'], cx - handX - k.size, handY, hudBand_label(leftHand), 'left', leftHand);
  if (rightHand) hudBand_group(f, view, ['rightHand'], cx + handX, handY, hudBand_label(rightHand), 'right', rightHand);
  if (jump) hudBand_middle(f, view, ['jump'], cx, jumpY, jump);
  if (both) hudBand_middle(f, view, ['leftHand', 'rightHand'], cx, jumpY - k.combinedGap - k.size, both);
}

/** One key with its label on a canvas of its own, just as big as they are: as by day, with `ink` in place of black, its letter and words white (the robot's introduction). */
export function hudBand_picture(canvas: HTMLCanvasElement, code: string, label: string, ink: string): void {
  const g = canvas.getContext('2d');
  if (!g) return;
  const k = hudDraw_CONFIG.keys;
  const w = Math.ceil(k.size / 2 + hudBand_labelWidth(g, label));
  const [size, ratio] = [hudDraw_size(), window.devicePixelRatio || 1];
  canvas.width = Math.round(w * size * ratio);
  canvas.height = Math.round(k.size * size * ratio);
  canvas.style.width = `${w * size}px`;
  canvas.style.height = `${k.size * size}px`;
  g.scale(size * ratio, size * ratio);
  hudBand_group({ g, ink, paper: hudDraw_CONFIG.colors.paper }, { pressed: new Set(), codes: { leftHand: code } }, ['leftHand'], 0, 0, label, 'right');
}

/** What drawing a key takes of the frame and of the view. */
type HudBandFrame = Pick<HudDrawFrame, 'g' | 'ink' | 'paper'>;
type HudBandKeys = { pressed: HudView['pressed']; codes: Partial<HudView['codes']> };

/** Keys and their label, centred on `cx`. */
function hudBand_middle(f: HudDrawFrame, view: HudView, keys: readonly HudViewKey[], cx: number, y: number, look: HudViewLabel): void {
  const k = hudDraw_CONFIG.keys;
  const label = hudBand_label(look);
  const width = (keys.length - 1) * (k.size + k.gap) + k.size / 2 + hudBand_labelWidth(f.g, label, look.what);
  hudBand_group(f, view, keys, cx - width / 2, y, label, 'right', look);
}

/** How far a label reaches out from its key's middle. */
function hudBand_labelWidth(g: CanvasRenderingContext2D, label: string, what = ''): number {
  const k = hudDraw_CONFIG.keys;
  g.font = `400 ${k.whatFont}px ${hudDraw_FONT}`;
  const second = what ? g.measureText(what).width : 0;
  g.font = `700 ${k.labelFont}px ${hudDraw_FONT}`;
  return k.size / 2 + k.labelPad * 2 + Math.max(second, g.measureText(label).width);
}

/**
 * Keys side by side from (x, y) (their top-left) and one label on `side`: as tall as the keys, from the last key's middle
 * outward and under it; with `look.what` it has a second line, both centred. Pressed, all are shorter (same bottom edge). `look`: the label dimmed or dark, and the contour
 * round them all, drawn clockwise from the top left as far as it is loaded.
 */
function hudBand_group(f: HudBandFrame, view: HudBandKeys, keys: readonly HudViewKey[], x: number, y: number, label: string, side: 'left' | 'right', look?: HudViewLabel): void {
  const g = f.g;
  const k = hudDraw_CONFIG.keys;
  const height = keys.some((key) => view.pressed.has(key)) ? k.size * k.pressed : k.size;
  const top = y + k.size - height;
  const caps = (keys.length - 1) * (k.size + k.gap) + k.size;
  const what = look?.what ?? '';
  const width = hudBand_labelWidth(g, label, what); // sets the font too
  const lx = side === 'left' ? x + k.size / 2 - width : x + caps - k.size / 2;
  if (!look?.off) {
    g.globalAlpha = look?.dim ? k.dimAlpha : 1;
    g.fillStyle = f.ink;
    hudBand_round(g, lx, top, width, height, k.radius);
    g.fill();
    g.fillStyle = f.paper;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const middle = side === 'left' ? lx + (width - k.size / 2) / 2 : lx + k.size / 2 + (width - k.size / 2) / 2;
    // Two lines share the height, each as tall as its letters' size.
    const block = k.labelFont + k.lineGap + k.whatFont;
    g.fillText(label, middle, what ? top + (height - block + k.labelFont) / 2 : top + height / 2 + 1);
    if (what) {
      g.font = `400 ${k.whatFont}px ${hudDraw_FONT}`;
      g.fillText(what, middle, top + (height + block - k.whatFont) / 2);
    }
    g.globalAlpha = 1;
  }
  keys.forEach((key, i) => hudBand_cap(f, view, key, x + i * (k.size + k.gap), y));
  if (look && look.load > 0) hudBand_contour(f, Math.min(x, lx), top, Math.max(x + caps, lx + width) - Math.min(x, lx), height, look.load);
}

/** The part `share` (0..1) of a line round a box, `loadGap` out from it. */
function hudBand_contour(f: HudBandFrame, x: number, y: number, w: number, h: number, share: number): void {
  const g = f.g;
  const k = hudDraw_CONFIG.keys;
  const out = k.loadGap + k.loadWidth / 2;
  const r = k.radius + out;
  const [left, top, wide, high] = [x - out, y - out, w + out * 2, h + out * 2];
  const length = 2 * (wide + high) - (8 - 2 * Math.PI) * r;
  hudBand_round(g, left, top, wide, high, r);
  g.strokeStyle = f.ink;
  g.lineWidth = k.loadWidth;
  g.setLineDash([length * hudBand_clamp(share), length]);
  g.stroke();
  g.setLineDash([]);
}

/**
 * A key cap at (x, y) (its top-left): a paper body with an ink face inside it, `border` from the edges and
 * `bottomNarrowing` more at the bottom; the letter's ink is in the middle of the face. Pressed: the cap is shorter, its
 * bottom part first. Q and E have the two colors swapped and only their letter turned 45° (Q to the left).
 */
function hudBand_cap(f: HudBandFrame, view: HudBandKeys, key: HudViewKey, x: number, y: number): void {
  const g = f.g;
  const k = hudDraw_CONFIG.keys;
  const height = view.pressed.has(key) ? k.size * k.pressed : k.size;
  const top = y + k.size - height;
  const turn = key === 'turnLeft' ? -Math.PI / 4 : key === 'turnRight' ? Math.PI / 4 : 0;
  const body = turn ? f.ink : f.paper;
  const face = turn ? f.paper : f.ink;
  const faceWidth = Math.max(1, k.size - k.border * 2);
  const faceHeight = Math.max(1, height - k.border * 2 - Math.max(0, k.bottomNarrowing - (k.size - height)));
  hudBand_round(g, x, top, k.size, height, k.radius);
  g.fillStyle = body;
  g.fill();
  hudBand_round(g, x + k.border, top + k.border, faceWidth, faceHeight, k.faceRadius);
  g.fillStyle = face;
  g.fill();
  hudGlyph_draw(f, pauseScreen_codeName(view.codes[key] ?? '?').slice(0, 5), x + k.size / 2, top + k.border + faceHeight / 2, k.font, turn, body, faceWidth - 4);
}

function hudBand_round(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  g.roundRect(x, y, w, Math.max(1, h), Math.max(0, Math.min(r, h / 2)));
}

function hudBand_clamp(v: number): number {
  return Math.max(0, Math.min(1, v));
}
