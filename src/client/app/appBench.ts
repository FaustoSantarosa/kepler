// @file The &bench test flag: window.kepler_bench() draws frames back to back and returns their cost (dev/docs/PERFORMANCE.md).
import { renderWorld_scale } from '../render/renderWorld';
import { appHud_frame } from './appHud';
import { appView_frame } from './appView';

export interface AppBenchResult {
  /** One whole frame: JavaScript work plus waiting for the GPU to finish it (ms). */
  frameMs: number;
  /** The JavaScript work of one frame only (ms). */
  cpuMs: number;
  /** Drawing size in pixels, "width x height". */
  size: string;
  /** The renderer's resolution scale (1 = full). */
  scale: number;
}

/** Puts kepler_bench on window, for javascript in the page (the browser pane or the console). */
export function appBench_expose(): void {
  (window as unknown as { kepler_bench: typeof appBench_run }).kepler_bench = appBench_run;
}

/**
 * Runs the game's own frame `count` times back to back at a steady 1/60 s step, calling gl.finish after
 * each, so it works in a hidden tab (whose frame loop is paused) and GPU commands never pile up.
 * Returns averages with the slowest 10% left out (the browser clock has 0.1 ms steps, so an average is
 * finer than a median). 30 extra frames first, not counted, warm it up.
 */
export function appBench_run(count = 300): AppBenchResult {
  const canvas = document.querySelector('canvas') as HTMLCanvasElement;
  const gl = (canvas.getContext('webgl2') ?? canvas.getContext('webgl')) as WebGLRenderingContext;
  const cpu: number[] = [];
  const frame: number[] = [];
  let time = performance.now();
  gl.finish();
  for (let i = 0; i < count + 30; i++) {
    time += 1000 / 60;
    const start = performance.now();
    appView_frame(1 / 60);
    appHud_frame(time, { canAbort: true, canLeave: false });
    const submitted = performance.now();
    gl.finish();
    if (i < 30) continue;
    cpu.push(submitted - start);
    frame.push(performance.now() - start);
  }
  return { frameMs: +appBench_average(frame).toFixed(3), cpuMs: +appBench_average(cpu).toFixed(3), size: `${canvas.width}x${canvas.height}`, scale: renderWorld_scale() };
}

function appBench_average(list: number[]): number {
  const kept = list.sort((a, b) => a - b).slice(0, Math.ceil(list.length * 0.9));
  return kept.reduce((sum, value) => sum + value, 0) / kept.length;
}
