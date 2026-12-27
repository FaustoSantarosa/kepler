// @file A key's letter, drawn so its ink (not the font's box) is centered on a point: it is drawn big on a canvas of its
// own, already turned, its inked pixels measured there, then put in place. Straight and turned letters go the same way,
// so all have the same size and weight.
import type { HudDrawFrame } from './hudDraw';
import { hudDraw_FONT } from './hudDraw';

/** How many times finer than the screen the letter is drawn and measured. */
const FINE = 4;
/** Clear pixels kept round the ink (its soft edges). */
const EDGE = 4;

interface HudGlyphInk {
  canvas: HTMLCanvasElement;
  /** The ink's box on the canvas. */
  x: number;
  y: number;
  w: number;
  h: number;
}

const made = new Map<string, HudGlyphInk>();
/** The font can be drawn with: until then another one stands in and nothing is kept. */
let ready = false;
let asked = false;
/** Goes up when the font's letters may look different: whatever holds text must be painted again. */
let version = 0;

export const hudGlyph_version = (): number => version;

/** Loads the font once. A font can say it is loaded a moment before canvases draw with it: hence the wait for a frame. */
function hudGlyph_load(font: string, text: string): void {
  asked = true;
  const hudGlyph_fresh = (): void => {
    requestAnimationFrame(() => {
      made.clear();
      ready = true;
      version++;
    });
  };
  void document.fonts.load(font, text).then(hudGlyph_fresh);
  // Letters of another alphabet come in a file of their own, later.
  document.fonts.addEventListener('loadingdone', hudGlyph_fresh);
}

/** Draws `text` (weight 800, `size` high, turned by `turn` radians) with the middle of its ink at (x, y). Longer than one letter: narrowed to `room`. */
export function hudGlyph_draw(f: Pick<HudDrawFrame, 'g'>, text: string, x: number, y: number, size: number, turn: number, color: string, room: number): void {
  const scale = f.g.getTransform().a * FINE;
  const ink = hudGlyph_ink(text, size * scale, turn, color);
  if (!ink) return;
  const narrow = text.length > 1 ? Math.min(1, (room * scale) / ink.w) : 1;
  const w = (ink.w + EDGE * 2) / scale * narrow;
  const h = (ink.h + EDGE * 2) / scale;
  const g = f.g;
  g.save();
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(ink.canvas, ink.x - EDGE, ink.y - EDGE, ink.w + EDGE * 2, ink.h + EDGE * 2, x - w / 2, y - h / 2, w, h);
  g.restore();
}

/** The letter drawn big and measured (kept; made again when its size or color changes). */
function hudGlyph_ink(text: string, px: number, turn: number, color: string): HudGlyphInk | null {
  const id = `${text}|${px.toFixed(2)}|${turn.toFixed(3)}|${color}`;
  const known = made.get(id);
  if (known) return known;
  const font = `800 ${px}px ${hudDraw_FONT}`;
  if (!asked) hudGlyph_load(font, text);
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  g.font = font;
  const side = Math.ceil(Math.max(g.measureText(text).width, px) * 1.5 + px + EDGE * 2);
  canvas.width = canvas.height = side;
  g.font = font;
  g.translate(side / 2, side / 2);
  g.rotate(turn);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  // Always drawn white, then tinted: browsers draw dark text a little thinner than light text.
  g.fillStyle = '#ffffff';
  g.fillText(text, 0, 0);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = color;
  g.fillRect(0, 0, side, side);
  const data = g.getImageData(0, 0, side, side).data;
  let [left, right, top, bottom] = [side, -1, side, -1];
  for (let i = 3, at = 0; i < data.length; i += 4, at++) {
    if (data[i] < 128) continue;
    const px0 = at % side;
    const py0 = (at - px0) / side;
    if (px0 < left) left = px0;
    if (px0 > right) right = px0;
    if (py0 < top) top = py0;
    if (py0 > bottom) bottom = py0;
  }
  if (right < 0) return null;
  const ink = { canvas, x: left, y: top, w: right - left + 1, h: bottom - top + 1 };
  if (ready) {
    if (made.size > 60) made.clear();
    made.set(id, ink);
  }
  return ink;
}
