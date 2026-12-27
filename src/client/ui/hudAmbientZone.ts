// @file The ambient sensor's zones: one ring (a circular crown) in the current ambient's color, always the same size, that slides to its ambient's place (no air first, oxygen last: nothing, all air to breathe). Its places start at the circle's left edge and go in equal steps to the screen's right one; the ring is one step wide, so its outer radius is ambient.zoneRadius and the inner one a step less. Faint arcs of that same radius mark the places. The ambient's arc (hudAmbient) runs along the ring's middle.
import type { HudAmbientPlace } from './hudAmbient';
import type { HudDrawFrame } from './hudDraw';
import { hudDraw_CONFIG } from './hudDraw';
import type { HudViewAmbient } from './hudView';

/** Where the ring is: its place in ambient.order (between two while it slides), its color, how much of it shows (0 = none: oxygen). */
export interface HudAmbientZone {
  place: number;
  color: string;
  shown: number;
}

/** Out of sight this long (seconds), it does not slide from where it was. */
const FORGET_SECONDS = 0.5;

let going = { from: -1, to: -1, fromColor: '#000000', toColor: '#000000', start: 0 };
let seen = -Infinity;

/** The ring now; it slides by itself, so call it while the sensor is seen. */
export function hudAmbientZone_now(ambient: HudViewAmbient, time: number): HudAmbientZone {
  const { order, regionColors, slideSeconds } = hudDraw_CONFIG.ambient;
  const to = order.indexOf(ambient.ambient);
  const last = order.length - 1;
  const here = hudAmbientZone_at(time, slideSeconds);
  const snap = to < 0 || going.to < 0 || time < seen || time - seen > FORGET_SECONDS;
  seen = time;
  if (snap || to !== going.to) {
    // Oxygen has no color: the ring keeps the other one's on its way there or back.
    const toColor = regionColors[to] ?? here.color;
    const from = snap ? to : here.place;
    going = { from, to, fromColor: snap || here.place >= last ? toColor : here.color, toColor, start: time };
  }
  const now = hudAmbientZone_at(time, slideSeconds);
  return { ...now, shown: now.place < 0 ? 0 : Math.max(0, Math.min(1, last - now.place)) };
}

function hudAmbientZone_at(time: number, seconds: number): { place: number; color: string } {
  const t = Math.max(0, Math.min(1, (time - going.start) / Math.max(0.01, seconds)));
  const eased = t * t * (3 - 2 * t);
  return { place: going.from + (going.to - going.from) * eased, color: hudAmbientZone_mix(going.fromColor, going.toColor, eased) };
}

function hudAmbientZone_mix(a: string, b: string, t: number): string {
  if (t <= 0 || a === b) return a;
  if (t >= 1) return b;
  const hudAmbientZone_channel = (k: number): string => {
    const [from, to] = [a, b].map((c) => parseInt(c.slice(1 + k * 2, 3 + k * 2), 16));
    return Math.round(from + (to - from) * t).toString(16).padStart(2, '0');
  };
  return `#${hudAmbientZone_channel(0)}${hudAmbientZone_channel(1)}${hudAmbientZone_channel(2)}`;
}

export function hudAmbientZone_key(zone: HudAmbientZone): string {
  return `${zone.place.toFixed(3)}|${zone.color}`;
}

/** From one place to the next. */
function hudAmbientZone_step(f: Omit<HudDrawFrame, 'g'>, at: HudAmbientPlace): number {
  return (f.w - (at.x - at.r)) / hudDraw_CONFIG.ambient.order.length;
}

/** The ring's outer circle at a place. */
function hudAmbientZone_circle(f: Omit<HudDrawFrame, 'g'>, at: HudAmbientPlace, place: number): HudAmbientPlace {
  const r = hudDraw_CONFIG.ambient.zoneRadius;
  return { x: at.x - at.r + place * hudAmbientZone_step(f, at) + r, y: at.y, r };
}

/** How far over and under the sensor's middle the ring can be seen. */
export function hudAmbientZone_reach(f: Omit<HudDrawFrame, 'g'>, at: HudAmbientPlace): number {
  const { x, r } = hudAmbientZone_circle(f, at, 0);
  return x <= f.w ? r : Math.sqrt(Math.max(0, r * r - (x - f.w) ** 2));
}

/** The circle along the middle of the ring; null for oxygen or an unknown ambient. */
export function hudAmbientZone_curve(f: HudDrawFrame, at: HudAmbientPlace, zone: HudAmbientZone): HudAmbientPlace | null {
  if (zone.shown <= 0) return null;
  const c = hudAmbientZone_circle(f, at, zone.place);
  return { ...c, r: c.r - hudAmbientZone_step(f, at) / 2 };
}

export function hudAmbientZone_draw(f: HudDrawFrame, at: HudAmbientPlace, zone: HudAmbientZone): void {
  const g = f.g;
  const { ambient, lines } = hudDraw_CONFIG;
  g.save();
  const ring = hudAmbientZone_curve(f, at, zone);
  if (ring) {
    g.globalAlpha = ambient.current * zone.shown;
    g.strokeStyle = zone.color;
    g.lineWidth = hudAmbientZone_step(f, at);
    hudAmbientZone_stroke(g, ring);
  }
  if (lines.divisions > 0) {
    g.globalAlpha = lines.divisionOpacity;
    g.strokeStyle = f.paper;
    g.lineWidth = lines.divisions;
    for (let i = 0; i < ambient.order.length; i++) hudAmbientZone_stroke(g, hudAmbientZone_circle(f, at, i));
  }
  g.restore();
}

function hudAmbientZone_stroke(g: CanvasRenderingContext2D, c: HudAmbientPlace): void {
  g.beginPath();
  g.arc(c.x, c.y, c.r, 0, Math.PI * 2);
  g.stroke();
}
