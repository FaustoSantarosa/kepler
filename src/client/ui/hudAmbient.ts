// @file The ambient sensor (helmet, drawn under the system map): a circle at the right edge, inside the CB curve and
// tangent to it. Its left arc between two cuts carries the temperature gradient (hudAmbientScale: red top, white over the
// whole habitable range, blue bottom); the radiation arrow inside it is hudRadiation, the heights' lines hudAmbientHeight;
// a band at the current temperature runs right to the current ambient's curve. The gradient and the curve are cut level
// with the band (horizontally) and mitered into it; the curve's joined part has the band's color. The current ambient
// is a ring of its color that slides from place to place (hudAmbientZone), the curve along its middle. Bottom to top: the radiation arrow (a canvas of its own under this one), the heights' lines, the ring, the curve, the shadow inside the circle, the circle with its gradient and the band.
// At a habitable temperature there is no gradient: the band's left end follows the circle's outer edge; in oxygen too it
// is thick and says so. Broken, or with no battery: a bare circle in emergency red with ERROR inside, at its left.
import type { HudDrawFrame } from './hudDraw';
import { hudAmbientHeight_draw, hudAmbientHeight_key } from './hudAmbientHeight';
import { hudAmbientScale_of } from './hudAmbientScale';
import { hudAmbientZone_curve, hudAmbientZone_draw, hudAmbientZone_key, hudAmbientZone_now, hudAmbientZone_reach } from './hudAmbientZone';
import { hudDraw_CONFIG, hudDraw_error, hudDraw_wordFont } from './hudDraw';
import type { HudViewAmbient } from './hudView';
import { uiText_t } from './uiText';

export interface HudAmbientPlace {
  x: number;
  y: number;
  r: number;
}

/** Where the sensor sits: centerRight from the right edge, inside the CB curve and touching it. */
export function hudAmbient_place(f: Omit<HudDrawFrame, 'g'>): HudAmbientPlace {
  const a = hudDraw_CONFIG.ambient;
  const c = f.curves;
  const x = f.w - a.centerRight;
  const reach = Math.max(0, c.r - a.radius);
  const dx = x - c.cx;
  const y = c.cy - Math.sqrt(Math.max(0, reach * reach - dx * dx));
  return { x, y, r: a.radius };
}

/** Where the sensor and its ring can be: from the circle's left edge to the screen's right. */
export function hudAmbient_box(f: Omit<HudDrawFrame, 'g'>): { x: number; y: number; w: number; h: number } {
  const at = hudAmbient_place(f);
  const [pad, x] = [hudDraw_CONFIG.lines.main, Math.max(0, at.x - at.r - hudDraw_CONFIG.lines.main)];
  const reach = Math.max(at.r, hudAmbientZone_reach(f, at));
  const y = Math.max(0, at.y - reach - pad);
  return { x, y, w: f.w - x, h: Math.min(f.full, at.y + reach + pad) - y };
}

/** Everything the sensor's picture depends on, as text: the temperature to what moves its band one canvas pixel (`ratio` per HUD pixel). Call once a frame: the ring slides by itself. */
export function hudAmbient_key(ambient: HudViewAmbient, ratio: number, time: number): string {
  const a = hudDraw_CONFIG.ambient;
  const [low, high] = ambient.habitable;
  const step = ((high - low) / 2 + a.temperatureOffset) / Math.max(1, a.radius * ratio);
  return `${ambient.broken}|${ambient.ambient}|${hudAmbientZone_key(hudAmbientZone_now(ambient, time))}|${Math.round(ambient.temperature / step)}|${ambient.temperature >= low && ambient.temperature <= high}|${ambient.habitable}|${hudAmbientHeight_key(ambient.heights)}`;
}

/** `dim`: the cold or the heat is costing health (the battery is empty then, so the sensor is broken): the dark half of its blink. */
export function hudAmbient_draw(f: HudDrawFrame, ambient: HudViewAmbient, at: HudAmbientPlace, dim = false): void {
  const g = f.g;
  const a = hudDraw_CONFIG.ambient;
  const lines = hudDraw_CONFIG.lines;
  const cut = (a.cutDegrees * Math.PI) / 180;
  const start = (3 * Math.PI) / 2 - cut; // the top cut, counter-clockwise from the top
  const end = Math.PI / 2 + cut; // its mirror below
  g.lineWidth = lines.main;
  if (ambient.broken) {
    g.strokeStyle = dim ? f.ink : hudDraw_CONFIG.colors.emergency;
    g.beginPath();
    g.arc(at.x, at.y, at.r, 0, Math.PI * 2);
    g.stroke();
    if (!dim) hudDraw_error(g, at.x - at.r + lines.main / 2 + a.errorPad, at.y, 'left');
    return;
  }
  const zone = hudAmbientZone_now(ambient, f.time);
  hudAmbientHeight_draw(f, ambient.heights, at); // under everything else of the sensor
  hudAmbientZone_draw(f, at, zone);

  // The temperature: a height on the left arc and a band from there rightward.
  const w = lines.main;
  const { y: ly, top, bottom, habitable, stops, color: lineColor } = hudAmbientScale_of(f, ambient, at);
  // Hot: the line is above the middle, and the arc and the curve go on downward from it (sign +1); cold: upward.
  const sign = ly <= at.y ? 1 : -1;
  const near = ly - (sign * w) / 2; // the band's edge away from the kept arc
  const far = ly + (sign * w) / 2;
  const gradient = g.createLinearGradient(0, top, 0, bottom);
  for (const [place, color] of stops) gradient.addColorStop(place, color);
  // The miter's corners on the arc: its outer edge at the band's near side, its inner edge at the far side.
  const outer = { x: hudAmbient_edgeX(at.x, at.y, at.r + w / 2, near, -1), y: near };
  const inner = { x: hudAmbient_edgeX(at.x, at.y, at.r - w / 2, far, -1), y: far };

  // On top of the ring: the current ambient's curve, then the shadow inside the circle over both.
  const curve = hudAmbientZone_curve(f, at, zone);
  if (curve) {
    // Cut level with the band. The part on the band's outer side is joined to it (the corner included) and takes its
    // color; the other one is broken off by curveGap. Hot: the upper part is the joined one; cold: the lower one.
    g.lineWidth = w;
    for (const [from, to, color] of [[far, -sign * 1e5, lineColor], [far + sign * a.curveGap, sign * 1e5, f.paper]] as const) {
      g.save();
      g.beginPath();
      g.rect(-10, Math.min(from, to), f.w + 20, Math.abs(to - from));
      g.clip();
      g.strokeStyle = color;
      g.globalAlpha = zone.shown;
      g.beginPath();
      g.arc(curve.x, curve.y, curve.r, 0, Math.PI * 2);
      g.stroke();
      g.restore();
    }
  }
  hudAmbient_shadow(f, at);
  if (habitable) {
    hudAmbient_habitable(f, ambient, at, ly, curve);
    return;
  }

  // The circle, except where the gradient arc goes: from its far end round the right side to the band.
  g.strokeStyle = f.ink;
  g.lineWidth = w;
  g.beginPath();
  g.arc(at.x, at.y, at.r, sign > 0 ? end : start, (-sign * Math.PI) / 2, sign > 0);
  g.stroke();
  g.save();
  g.beginPath();
  g.rect(-10, Math.min(near, -sign * 1e5), f.w + 20, Math.abs(near + sign * 1e5));
  g.clip();
  g.beginPath();
  g.arc(at.x, at.y, at.r, (-sign * Math.PI) / 2 + sign * 0.01, Math.PI, sign > 0);
  g.stroke();
  g.restore();

  // The gradient arc, the part holding 20 °C: cut at the band, mitered into it.
  g.save();
  g.beginPath();
  g.moveTo(-10, outer.y);
  g.lineTo(outer.x, outer.y);
  g.lineTo(inner.x, inner.y);
  g.lineTo(f.w + 10, inner.y);
  g.lineTo(f.w + 10, sign * 1e5);
  g.lineTo(-10, sign * 1e5);
  g.closePath();
  g.clip();
  g.strokeStyle = gradient;
  g.lineWidth = w;
  g.beginPath();
  // Drawn a little past the band's end (the clip cuts it there), so the corner is whole.
  g.arc(at.x, at.y, at.r, start + (sign > 0 ? 0.2 : 0), end - (sign > 0 ? 0 : 0.2), true);
  g.stroke();
  g.restore();

  const hudAmbient_endX = (y: number) => hudAmbient_bandEnd(f, curve, y);
  g.fillStyle = lineColor;
  g.beginPath();
  g.moveTo(outer.x, outer.y);
  g.lineTo(hudAmbient_endX(near), near);
  g.lineTo(hudAmbient_endX(far), far);
  g.lineTo(inner.x, inner.y);
  g.closePath();
  g.fill();
}

/** The x of a circle's left (side -1) or right (1) edge at height y. */
function hudAmbient_edgeX(cx: number, cy: number, r: number, y: number, side: number): number {
  return cx + side * Math.sqrt(Math.max(0, r * r - (y - cy) ** 2));
}

/** How thick the band is: a line, or in oxygen at a habitable temperature enough for its word. */
function hudAmbient_bandHeight(ambient: HudViewAmbient, habitable: boolean, curve: HudAmbientPlace | null): number {
  const oxygen = !curve && ambient.ambient === hudDraw_CONFIG.ambient.order.at(-1); // once the ring is gone
  return habitable && oxygen ? Math.max(hudDraw_CONFIG.lines.main, hudDraw_CONFIG.ambient.habitableHeight) : hudDraw_CONFIG.lines.main;
}

/** The band runs into the current ambient's curve, or to the screen's edge. */
function hudAmbient_bandEnd(f: HudDrawFrame, curve: HudAmbientPlace | null, y: number): number {
  return curve ? hudAmbient_edgeX(curve.x, curve.y, curve.r, y, -1) : f.w + 10;
}

/**
 * A habitable temperature: the whole circle, and the band over it with its left end along the circle's outer edge. In
 * oxygen (no curve) it is ambient.habitableHeight thick and holds the word, habitablePad from its edges, ending at the margin.
 */
function hudAmbient_habitable(f: HudDrawFrame, ambient: HudViewAmbient, at: HudAmbientPlace, ly: number, curve: HudAmbientPlace | null): void {
  const g = f.g;
  const a = hudDraw_CONFIG.ambient;
  const w = hudDraw_CONFIG.lines.main;
  const height = hudAmbient_bandHeight(ambient, true, curve);
  const [top, bottom] = [ly - height / 2, ly + height / 2];
  const outer = at.r + w / 2;
  g.strokeStyle = f.ink;
  g.lineWidth = w;
  g.beginPath();
  g.arc(at.x, at.y, at.r, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = f.paper;
  g.beginPath();
  g.moveTo(hudAmbient_bandEnd(f, curve, top), top);
  g.arc(at.x, at.y, outer, Math.PI - Math.asin((top - at.y) / outer), Math.PI - Math.asin((bottom - at.y) / outer), true);
  g.lineTo(hudAmbient_bandEnd(f, curve, bottom), bottom);
  g.closePath();
  g.fill();
  if (curve) return;
  // The word: from its baseline to the top of its tall letters it fills the band but for the pad.
  const tall = height - a.habitablePad * 2;
  if (tall <= 0) return;
  const word = uiText_t('habitable');
  g.font = hudDraw_wordFont(g, tall);
  g.textAlign = 'right';
  g.textBaseline = 'alphabetic';
  g.fillStyle = f.ink;
  // Its ink (not the font's box) ends at the margin.
  g.fillText(word, f.w - hudDraw_CONFIG.layout.margin - g.measureText(word).actualBoundingBoxRight, bottom - a.habitablePad);
}

/** The shadow inside the circle: a ring from its line inward, ambient.shadowWidth wide. */
function hudAmbient_shadow(f: HudDrawFrame, at: HudAmbientPlace): void {
  const a = hudDraw_CONFIG.ambient;
  const outer = at.r - hudDraw_CONFIG.lines.main / 2;
  const width = Math.min(outer, a.shadowWidth);
  if (width <= 0) return;
  const g = f.g;
  g.save();
  g.globalAlpha = f.night ? a.shadowOpacityNight : a.shadowOpacity;
  g.strokeStyle = f.ink;
  g.lineWidth = width;
  g.beginPath();
  g.arc(at.x, at.y, outer - width / 2, 0, Math.PI * 2);
  g.stroke();
  g.restore();
}
