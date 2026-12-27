// @file Speed lines over black: the loading screen's travel (no origin, no destination, nothing of the game's own warp), with its glitches: the space-time anomaly. Numbers: speedLines.config.json (dialog lab). Drawn by a worker where the browser can, so loading does not stop them.
import config from './speedLines.config.json';
import { speedLinesField_draw, speedLinesField_make } from './speedLinesField';
import type { SpeedLinesGlitch } from './speedLinesGlitch';
import { speedLinesGlitch_jolt, speedLinesGlitch_new, speedLinesGlitch_next } from './speedLinesGlitch';
import type { SpeedLinesWorkerMessage } from './speedLinesWorker';

/** The live config: the dialog lab edits it in place. */
export const speedLines_CONFIG = config;
export type SpeedLinesGlitchName = 'first' | 'second';

export interface SpeedLinesView {
  canvas: HTMLCanvasElement;
  /** For a moment: red, aside, larger or smaller. `front`: what stands over the lines and jumps with them; `word`: seen only meanwhile. */
  glitch: (name: SpeedLinesGlitchName, front: HTMLElement, word: HTMLElement) => void;
  stop: () => void;
}

/** Sharper than this is not seen on moving lines. */
const MOST_RATIO = 1.5;
/** Each one shown: reads its look again. */
const shown = new Set<() => void>();

/** A canvas filling the window (style.css .speed-lines), to be put in the page by the caller; `stop` when it leaves. */
export function speedLines_start(): SpeedLinesView {
  const canvas = document.createElement('canvas');
  canvas.className = 'speed-lines';
  const run = speedLines_inWorker(canvas) ?? speedLines_here(canvas);
  window.addEventListener('resize', run.fit);
  shown.add(run.look);
  let free = 0; // when the last glitch asked for, and its pause, are over
  return {
    canvas,
    glitch: (name, front, word) => {
      const { color, back, seconds, apart, jolts } = config.glitch;
      const glitch = { color, back, seconds, apart, jolts, ...config.glitch[name] };
      run.glitch(glitch);
      const now = performance.now();
      const start = Math.max(now, free);
      free = start + (seconds + apart) * 1000;
      speedLines_jump(glitch, start - now, front, word);
    },
    stop: () => {
      window.removeEventListener('resize', run.fit);
      shown.delete(run.look);
      run.stop();
      canvas.remove();
    },
  };
}

/** After a change in the config (the lab). */
export function speedLines_restyle(): void {
  for (const look of shown) look();
}

/** The page's own things in the same glitch. Animations of place and opacity only: the browser goes on with them while the page is busy loading. */
function speedLines_jump(glitch: SpeedLinesGlitch, delay: number, front: HTMLElement, word: HTMLElement): void {
  const half = Math.hypot(window.innerWidth, window.innerHeight) / 2;
  const timing = { duration: glitch.seconds * 1000, delay };
  const places = glitch.jolts.map((_, i) => {
    const { x, y, scale } = speedLinesGlitch_jolt(glitch, i);
    return { offset: i / glitch.jolts.length, transform: `translate(${x * half}px, ${y * half}px) scale(${scale})`, easing: 'step-end' };
  });
  front.animate([...places, { offset: 1, transform: places[places.length - 1]?.transform ?? 'none' }], timing);
  word.animate({ opacity: [1, 1] }, timing);
}

interface SpeedLinesRun {
  fit: () => void;
  look: () => void;
  glitch: (glitch: SpeedLinesGlitch) => void;
  stop: () => void;
}

function speedLines_size(): [number, number] {
  const ratio = Math.min(MOST_RATIO, window.devicePixelRatio || 1);
  return [Math.max(1, Math.round(window.innerWidth * ratio)), Math.max(1, Math.round(window.innerHeight * ratio))];
}

function speedLines_inWorker(canvas: HTMLCanvasElement): SpeedLinesRun | null {
  if (typeof Worker !== 'function' || typeof canvas.transferControlToOffscreen !== 'function') return null;
  let worker: Worker;
  try {
    worker = new Worker(new URL('./speedLinesWorker.ts', import.meta.url), { type: 'module' });
  } catch {
    return null;
  }
  const speedLines_tell = (message: SpeedLinesWorkerMessage, moved: Transferable[] = []): void => worker.postMessage(message, moved);
  const off = canvas.transferControlToOffscreen();
  speedLines_tell({ canvas: off, look: config.loading, size: speedLines_size() }, [off]);
  return { fit: () => speedLines_tell({ size: speedLines_size() }), look: () => speedLines_tell({ look: config.loading }), glitch: (glitch) => speedLines_tell({ glitch }), stop: () => worker.terminate() };
}

function speedLines_here(canvas: HTMLCanvasElement): SpeedLinesRun {
  const g = canvas.getContext('2d');
  let lines = speedLinesField_make(config.loading);
  let frame = 0;
  let last = performance.now();
  const glitches = speedLinesGlitch_new();
  const speedLines_fit = (): void => {
    [canvas.width, canvas.height] = speedLines_size();
  };
  const speedLines_frame = (now: number): void => {
    frame = requestAnimationFrame(speedLines_frame);
    const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
    if (g) speedLinesField_draw(g, canvas.width, canvas.height, config.loading, lines, dt, speedLinesGlitch_next(glitches, dt));
    last = now;
  };
  speedLines_fit();
  frame = requestAnimationFrame(speedLines_frame);
  return { fit: speedLines_fit, look: () => (lines = speedLinesField_make(config.loading)), glitch: (glitch) => glitches.waiting.push(glitch), stop: () => cancelAnimationFrame(frame) };
}
