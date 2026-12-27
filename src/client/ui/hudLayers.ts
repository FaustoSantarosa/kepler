// @file The HUD's canvases, stacked bottom to top: each piece has its own, no bigger than it needs, painted again only when what it shows changed.
//
// One window-sized canvas painted every frame cost more of the graphics card than the whole 3D view and made the
// browser miss frames in bursts (decision 0053). A canvas left alone costs next to nothing, so a piece says in `key`
// everything its picture depends on, and moving bits (blinking dots, voice waves) keep to small canvases of their own.
import type { HudDrawFrame } from './hudDraw';

/** Bottom to top. */
const NAMES = ['radiation', 'ambient', 'system', 'dots', 'map', 'marks', 'travel', 'comm', 'caps', 'verbs', 'bars', 'alarm', 'levels'] as const;
export type HudLayersName = (typeof NAMES)[number];

/** A canvas's place, in HUD pixels. */
export interface HudLayersBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface HudLayersLayer {
  canvas: HTMLCanvasElement;
  g: CanvasRenderingContext2D | null;
  key: string;
  /** Its canvas's corner (CSS pixels), and how it is turned now. */
  left: number;
  top: number;
  turned: string;
}

const layers = new Map<HudLayersName, HudLayersLayer>();
/** Pieces painted since last asked, one bit each (NAMES' order). */
let painted = 0;

/** Which pieces were painted since the last call: bit 0 = the first of NAMES. */
export function hudLayers_takePainted(): number {
  const bits = painted;
  painted = 0;
  return bits;
}

export function hudLayers_mount(root: HTMLElement): void {
  layers.clear();
  for (const name of NAMES) {
    const canvas = document.createElement('canvas');
    canvas.className = 'hud-canvas';
    canvas.hidden = true;
    root.append(canvas);
    layers.set(name, { canvas, g: canvas.getContext('2d'), key: '', left: 0, top: 0, turned: '' });
  }
}

/** Shows a piece, painting it only if `key` differs from last time. `f`: the frame to draw in (its `g` is replaced by the piece's canvas); `ratio`: canvas pixels per HUD pixel. */
export function hudLayers_paint(name: HudLayersName, key: string, box: HudLayersBox, f: Omit<HudDrawFrame, 'g'>, ratio: number, draw: (f: HudDrawFrame) => void): void {
  const layer = layers.get(name);
  if (!layer?.g) return;
  if (layer.canvas.hidden) layer.canvas.hidden = false;
  if (layer.key === key) return;
  layer.key = key;
  painted |= 1 << NAMES.indexOf(name);
  const { canvas, g } = layer;
  // On whole canvas pixels, so lines are as sharp as on one canvas over the window.
  const left = Math.floor(box.x * ratio);
  const top = Math.floor(box.y * ratio);
  const width = Math.max(1, Math.ceil((box.x + box.w) * ratio) - left);
  const height = Math.max(1, Math.ceil((box.y + box.h) * ratio) - top);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const css = 1 / (window.devicePixelRatio || 1);
  [layer.left, layer.top] = [left * css, top * css];
  Object.assign(canvas.style, { left: `${layer.left}px`, top: `${layer.top}px`, width: `${width * css}px`, height: `${height * css}px` });
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, width, height);
  g.setTransform(ratio, 0, 0, ratio, -left, -top);
  draw({ ...f, g });
}

/** Turns whole pieces round a point (CSS pixels), clockwise radians, without painting them again. */
export function hudLayers_turn(names: readonly HudLayersName[], angle: number, x: number, y: number): void {
  for (const name of names) {
    const layer = layers.get(name);
    if (!layer) continue;
    const turned = angle === 0 ? '' : `${angle.toFixed(5)},${(x - layer.left).toFixed(1)},${(y - layer.top).toFixed(1)}`;
    if (layer.turned === turned) continue;
    layer.turned = turned;
    Object.assign(layer.canvas.style, { transform: angle === 0 ? '' : `rotate(${angle}rad)`, transformOrigin: `${x - layer.left}px ${y - layer.top}px` });
  }
}

export function hudLayers_hide(...names: HudLayersName[]): void {
  for (const name of names) {
    const canvas = layers.get(name)?.canvas;
    if (canvas && !canvas.hidden) canvas.hidden = true;
  }
}
