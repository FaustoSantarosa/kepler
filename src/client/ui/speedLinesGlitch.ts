// @file When the speed lines glitch: each one asked for lasts its moment, in jolts, one after the other with a pause between, however late the busy page asked for them. Only maths: runs in a worker or on the page (speedLines).
import type { SpeedLinesFieldGlitch } from './speedLinesField';

export interface SpeedLinesGlitch extends SpeedLinesFieldGlitch {
  seconds: number;
  /** One after the other, for equal parts of its seconds: `x`, `y` and how far `scale` is from 1, times this. */
  jolts: number[];
  /** Seconds of normal lines after it, at least. */
  apart: number;
}

export interface SpeedLinesGlitchQueue {
  waiting: SpeedLinesGlitch[];
  /** Seconds since the first one began. */
  since: number;
}

export function speedLinesGlitch_new(): SpeedLinesGlitchQueue {
  return { waiting: [], since: 0 };
}

/** Where jolt `index` puts everything. */
export function speedLinesGlitch_jolt(glitch: SpeedLinesGlitch, index: number): Pick<SpeedLinesFieldGlitch, 'x' | 'y' | 'scale'> {
  const by = glitch.jolts[index] ?? 1;
  return { x: glitch.x * by, y: glitch.y * by, scale: Math.max(0.05, 1 + (glitch.scale - 1) * by) };
}

/** The one to draw now (null: none), then `dt` seconds pass: even a slow browser draws each at least once. */
export function speedLinesGlitch_next(queue: SpeedLinesGlitchQueue, dt: number): SpeedLinesFieldGlitch | null {
  const [first] = queue.waiting;
  if (!first) return null;
  const now = queue.since < first.seconds ? { ...first, ...speedLinesGlitch_jolt(first, Math.floor((queue.since / first.seconds) * first.jolts.length)) } : null;
  queue.since += dt;
  if (queue.since >= first.seconds + first.apart) {
    queue.waiting.shift();
    queue.since = 0;
  }
  return now;
}
