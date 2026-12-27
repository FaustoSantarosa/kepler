// @file The speed lines' own thread: draws them (speedLinesField) on the canvas it is given, so they keep flying while the page is busy loading. Told only its looks, size and glitches.
import type { SpeedLinesFieldLook } from './speedLinesField';
import { speedLinesField_draw, speedLinesField_make } from './speedLinesField';
import type { SpeedLinesGlitch } from './speedLinesGlitch';
import { speedLinesGlitch_new, speedLinesGlitch_next } from './speedLinesGlitch';

/** What the page sends: the canvas once, then a new look or size, or a glitch. */
export interface SpeedLinesWorkerMessage {
  canvas?: OffscreenCanvas;
  look?: SpeedLinesFieldLook;
  size?: [number, number];
  glitch?: SpeedLinesGlitch;
}

let g: OffscreenCanvasRenderingContext2D | null = null;
let look: SpeedLinesFieldLook | null = null;
let lines: ReturnType<typeof speedLinesField_make> = [];
let last = 0;
const glitches = speedLinesGlitch_new();

function speedLinesWorker_frame(): void {
  const now = performance.now();
  const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
  if (g && look) speedLinesField_draw(g, g.canvas.width, g.canvas.height, look, lines, dt, speedLinesGlitch_next(glitches, dt));
  last = now;
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(speedLinesWorker_frame);
  else setTimeout(speedLinesWorker_frame, 16);
}

addEventListener('message', (event: MessageEvent<SpeedLinesWorkerMessage>) => {
  const { canvas, size, glitch } = event.data;
  if (glitch) glitches.waiting.push(glitch);
  if (event.data.look) {
    look = event.data.look;
    lines = speedLinesField_make(look);
  }
  if (canvas) g = canvas.getContext('2d');
  if (g && size) [g.canvas.width, g.canvas.height] = size;
  if (canvas) speedLinesWorker_frame();
});
