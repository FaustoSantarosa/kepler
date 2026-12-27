// @file What the comm bars share: a box with two round corners, a player's faked voice wave, and what robots need for their next builds.
import type { HudDrawFrame } from './hudDraw';
import { hudCommSlots_text } from './hudCommSlots';
import { hudDraw_CONFIG, hudDraw_FONT } from './hudDraw';
import type { HudViewComm, HudViewNeed } from './hudView';
import { uiText_t } from './uiText';

/** A voice quieter than this draws a flat wave. */
export const hudCommParts_SILENT = 0.02;

/** A box with its two top (or bottom) corners round. */
export function hudCommParts_box(g: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, atTop: boolean): void {
  const r = Math.max(0, Math.min(hudDraw_CONFIG.comm.radius, width / 2, height));
  g.beginPath();
  g.roundRect(x, y, width, height, atTop ? [r, r, 0, 0] : [0, 0, r, r]);
}

/** How long a broken comm's bar is: as much as ERROR takes. */
export function hudCommParts_broken(): number {
  return hudCommSlots_text(uiText_t('error')) + hudDraw_CONFIG.comm.labelPad * 2;
}

/** ERROR in a broken comm's bar, reading upward from its bottom. */
export function hudCommParts_error(g: CanvasRenderingContext2D, mid: number, bottom: number): void {
  const c = hudDraw_CONFIG.comm;
  g.save();
  g.translate(mid, bottom - c.labelPad);
  g.rotate(-Math.PI / 2);
  g.fillStyle = hudDraw_CONFIG.colors.emergency;
  g.font = `700 ${c.font}px ${hudDraw_FONT}`;
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillText(uiText_t('error'), 0, 1);
  g.restore();
}

/** A wave along the bar, about its axis `mid`: its own wavelength, louder = wider, under an envelope that wanders. */
export function hudCommParts_wave(f: HudDrawFrame, entry: HudViewComm, mid: number, top: number, color: string): void {
  const g = f.g;
  const c = hudDraw_CONFIG.comm;
  const length = 9 + entry.wave * 14;
  const amp = entry.level > hudCommParts_SILENT ? (c.width / 2) * c.amplitude * 2 * Math.min(1, entry.level) : 0;
  g.strokeStyle = color;
  g.lineWidth = c.line;
  g.beginPath();
  for (let y = 0; y <= c.wave; y += 2) {
    const envelope = 0.55 + 0.45 * Math.sin(y * 0.031 + f.time * 2.7 + entry.wave * 9);
    const dx = amp * envelope * Math.sin((y / length) * Math.PI * 2 - f.time * 18) * (0.7 + 0.3 * Math.sin(y * 0.4 + f.time * 31));
    if (y === 0) g.moveTo(mid + dx, top + y);
    else g.lineTo(mid + dx, top + y);
  }
  g.stroke();
}

/**
 * What robots need for their next builds, written from the bar's start (x = 0, already turned to read upward), each
 * robot's in its color, joined by "+": what it lacks bright, what it has dim. At most comm.needsShare of `length`; what does not fit
 * is "…". Returns where the rolling text may begin: past a gap it never enters (0: nobody needs anything).
 */
export function hudCommParts_needs(g: CanvasRenderingContext2D, robots: readonly { color: string; needs?: readonly HudViewNeed[] }[], length: number): number {
  const c = hudDraw_CONFIG.comm;
  const most = length * c.needsShare;
  g.save();
  g.font = `700 ${c.font}px ${hudDraw_FONT}`;
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  let x = 0;
  const hudCommParts_write = (text: string, color: string, dim: boolean): void => {
    g.fillStyle = color;
    g.globalAlpha = dim ? c.needsDim : 1;
    g.fillText(text, x, 1);
    x += g.measureText(text).width;
  };
  const list = robots.flatMap(({ color, needs }, r) => (needs ?? []).map((need, i) => ({ ...need, color, before: i > 0 ? '+' : r > 0 ? '  ' : '' })));
  for (const [i, { text, have, color, before }] of list.entries()) {
    if (i === 0) x = c.needsPad;
    const left = list.length - i;
    const room = left > 1 ? g.measureText('+…').width : 0;
    if (i > 0 && x + g.measureText(before + text).width + room > most) {
      hudCommParts_write('+…', color, false);
      break;
    }
    hudCommParts_write(before + text, color, have);
  }
  g.restore();
  return x > 0 ? x + c.needsGap : 0;
}

/** Keeps what is drawn next out of a bar's first `from` pixels (turned as hudCommParts_needs). */
export function hudCommParts_after(g: CanvasRenderingContext2D, from: number, length: number): void {
  const wide = hudDraw_CONFIG.comm.width * 2;
  g.beginPath();
  g.rect(from, -wide, length - from, wide * 2);
  g.clip();
}
