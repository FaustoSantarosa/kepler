// @file The HUD's drawing kit: its config (hudScreen.config.json, tuned in the interface lab), the frame's canvas and
// colors, and the shared geometry (the two concentric curves at the top, points along them, hexagons).
import config from './hudScreen.config.json';
import { uiText_t } from './uiText';

export type HudDrawConfig = typeof config;
/** Every HUD text is Noto Sans (bundled with the game: @fontsource/noto-sans, imported in app/main.ts). */
export const hudDraw_FONT = '"Noto Sans", sans-serif';
/** The live config: the interface lab edits this object in place. */
export const hudDraw_CONFIG: HudDrawConfig = config;

/** The global size (global.size): every HUD size is multiplied by it (the HUD is drawn on a screen that much smaller, then enlarged). */
export function hudDraw_size(): number {
  return Math.max(0.1, config.global.size);
}

export interface HudDrawFrame {
  g: CanvasRenderingContext2D;
  /** Canvas size in HUD pixels (CSS pixels / global.size); `h` = the 3D view's height (above the bottom band), `full` = the window's. */
  w: number;
  h: number;
  full: number;
  /** Seconds (blinks, waves). */
  time: number;
  /** The same in heartbeats (hudAlarm). */
  beats: number;
  /** Black and white of the moment (swapped at night); `paper` is the emergency red while the player is hurt. */
  night: boolean;
  ink: string;
  paper: string;
  curves: HudDrawCurves;
}

/** Two concentric circles: the CB curve (radius `r`) and, `separation` outside it, the system curve. */
export interface HudDrawCurves {
  cx: number;
  cy: number;
  r: number;
  system: number;
}

/** The curves for a body of `radius` world units, on a canvas `w` wide (radiusScale: screen widths per world unit). */
export function hudDraw_curves(w: number, radius: number): HudDrawCurves {
  const s = config.system;
  const r = w * Math.max(0.55, radius * s.radiusScale);
  return { cx: w / 2, cy: s.top + s.separation + r, r, system: r + s.separation };
}

/** The point `s` pixels along a circle of radius `radius` from its top (positive = right). */
export function hudDraw_along(c: HudDrawCurves, radius: number, s: number): { x: number; y: number; angle: number } {
  const angle = s / radius;
  return { x: c.cx + radius * Math.sin(angle), y: c.cy - radius * Math.cos(angle), angle };
}

/** Arc length from the top to where the circle crosses x (x within the circle). */
export function hudDraw_arcAt(c: HudDrawCurves, radius: number, x: number): number {
  return radius * Math.asin(Math.max(-1, Math.min(1, (x - c.cx) / radius)));
}

/** Height of the circle at x (its upper half). */
export function hudDraw_yAt(c: HudDrawCurves, radius: number, x: number): number {
  const dx = x - c.cx;
  return c.cy - Math.sqrt(Math.max(0, radius * radius - dx * dx));
}

/** A body's drawn radius (px) from its real radius (world units): system.bodyScale (linear, sqrt, square, log) × its kind's factor. */
export function hudDraw_bodyRadius(units: number, factor: number): number {
  const mode = config.system.bodyScale;
  const v = Math.max(0, units);
  return factor * (mode === 'log' ? Math.log1p(v) : mode === 'square' ? v * v : mode === 'linear' ? v : Math.sqrt(v));
}

/** The map's center: the point of the CB curve, left half, as far from the left edge as from the top. */
export function hudDraw_mapCenter(c: HudDrawCurves): number {
  let lo = 0;
  let hi = c.cx;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (hudDraw_yAt(c, c.r, mid) > mid) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** A point turned round the curves' center (radians, clockwise). */
export function hudDraw_turned(c: HudDrawCurves, x: number, y: number, turn: number): { x: number; y: number } {
  const [dx, dy] = [x - c.cx, y - c.cy];
  return { x: c.cx + dx * Math.cos(turn) - dy * Math.sin(turn), y: c.cy + dx * Math.sin(turn) + dy * Math.cos(turn) };
}

/** How far to turn something `reach` big at x, y round the curves' center until it is off the screen by its left (edge 0) or right (edge = the width) side. */
export function hudDraw_leave(c: HudDrawCurves, x: number, y: number, reach: number, edge: number): number {
  const goal = edge > 0 ? edge + reach : -reach;
  return Math.asin(Math.max(-1, Math.min(1, (goal - c.cx) / Math.hypot(x - c.cx, y - c.cy)))) - Math.atan2(x - c.cx, c.cy - y);
}

/** A hexagon path (pointy side at `turn` + 30°). */
export function hudDraw_hexPath(g: CanvasRenderingContext2D, x: number, y: number, radius: number, turn: number, sides = 6): void {
  // Five sides (a pentagon cell): sides as far from the middle as the hexagon's.
  const reach = sides === 6 ? radius : (radius * Math.cos(Math.PI / 6)) / Math.cos(Math.PI / sides);
  g.beginPath();
  for (let k = 0; k < sides; k++) {
    const a = turn + ((k + 0.5) * 2 * Math.PI) / sides;
    const px = x + reach * Math.cos(a);
    const py = y + reach * Math.sin(a);
    if (k === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  g.closePath();
}

/** The arrow of the map's north and of the radiation: a triangle on the line from (x, y) in a direction (0 = up, clockwise), its tip and the middle of its base (`base` wide) so far out. */
export function hudDraw_arrow(g: CanvasRenderingContext2D, x: number, y: number, angle: number, tip: number, foot: number, base: number): void {
  const [out, up] = [Math.sin(angle), -Math.cos(angle)];
  g.beginPath();
  g.moveTo(x + out * tip, y + up * tip);
  g.lineTo(x + out * foot - (up * base) / 2, y + up * foot + (out * base) / 2);
  g.lineTo(x + out * foot + (up * base) / 2, y + up * foot - (out * base) / 2);
  g.closePath();
}

/** A pie of colors filling a circle (one slice per color). */
export function hudDraw_pie(g: CanvasRenderingContext2D, x: number, y: number, radius: number, colors: string[]): void {
  const n = colors.length;
  for (let i = 0; i < n; i++) {
    g.beginPath();
    g.moveTo(x, y);
    g.arc(x, y, radius, -Math.PI / 2 + (i * 2 * Math.PI) / n, -Math.PI / 2 + ((i + 1) * 2 * Math.PI) / n);
    g.closePath();
    g.fillStyle = colors[i];
    g.fill();
  }
}

/** 0..1 blink: 1 most of the time, dipping once per `period` seconds. */
export function hudDraw_blink(time: number, period: number): number {
  return 0.55 + 0.45 * Math.cos((time / Math.max(0.05, period)) * Math.PI * 2);
}

/** The map from above is white on black by day and by night (emergency red while hurt): a color of the moment on its way there. */
export function hudDraw_above(f: Pick<HudDrawFrame, 'paper'>, from: string, to: 'white' | 'black', spread: number): string {
  const c = config.colors;
  return spread <= 0 ? from : hudDraw_mix(from, to === 'black' ? c.ink : f.paper === c.emergency ? c.emergency : c.paper, spread);
}

/** '#rrggbb' mixed toward another by t (0..1). */
export function hudDraw_mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const hudDraw_ch = (shift: number) => Math.round(((pa >> shift) & 255) * (1 - t) + ((pb >> shift) & 255) * t);
  return `rgb(${hudDraw_ch(16)}, ${hudDraw_ch(8)}, ${hudDraw_ch(0)})`;
}

/** The font whose tall letters are `tall` high, by those of the word "habitable" on the ambient sensor. */
export function hudDraw_wordFont(g: CanvasRenderingContext2D, tall: number): string {
  g.font = `700 100px ${hudDraw_FONT}`;
  return `700 ${(100 * tall) / Math.max(1, g.measureText(uiText_t('habitable')).actualBoundingBoxAscent)}px ${hudDraw_FONT}`;
}

/** What a broken instrument says, in emergency red with no background, as big as "habitable"; (x, y): its left end or its middle, at half its height. */
export function hudDraw_error(g: CanvasRenderingContext2D, x: number, y: number, align: 'left' | 'center'): void {
  const { ambient, colors } = hudDraw_CONFIG;
  const word = uiText_t('error');
  g.font = hudDraw_wordFont(g, ambient.habitableHeight - ambient.habitablePad * 2);
  g.textAlign = align;
  g.textBaseline = 'alphabetic';
  g.fillStyle = colors.emergency;
  g.fillText(word, x, y + g.measureText(word).actualBoundingBoxAscent / 2);
}
