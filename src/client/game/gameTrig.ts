// @file Integer trigonometry: a sine table of 4096 steps per turn, built with exact integer math (same in every browser).
//
// Math.sin may differ in the last bit between browsers, so rules never call it. The table is built once from the
// recurrence sin((n+1)x) = 2cos(x)·sin(nx) − sin((n−1)x) in BigInt fixed point; cos(2π/4096) is a written constant.

/** Steps in a full turn. */
export const gameTrig_STEPS = 4096;
/** sin/cos values are scaled by this (1.0 = 16384). */
export const gameTrig_ONE = 16384;

const COS_STEP_2_30 = 1073740561n;
const SIN_STEP_2_30 = 1647099n;
let table: Int16Array | null = null;

function gameTrig_table(): Int16Array {
  if (table) return table;
  const t = new Int16Array(gameTrig_STEPS);
  const quarter = gameTrig_STEPS / 4;
  let previous = 0n; // sin(0) * 2^30
  let current = SIN_STEP_2_30;
  // Only the first quarter is computed (less drift); the rest is its mirror image.
  for (let n = 1; n <= quarter; n++) {
    t[n] = Number((current + (1n << 15n)) >> 16n); // 2^30 -> 2^14, rounded
    const next = ((2n * COS_STEP_2_30 * current) >> 30n) - previous;
    previous = current;
    current = next;
  }
  t[quarter] = gameTrig_ONE;
  for (let n = 1; n < quarter; n++) t[quarter * 2 - n] = t[n];
  for (let n = 1; n < quarter * 2; n++) t[quarter * 2 + n] = -t[n];
  table = t;
  return t;
}

/** sin(angle) * 16384, angle in 1/4096 turns (any integer). */
export function gameTrig_sin(angle: number): number {
  return gameTrig_table()[((angle % gameTrig_STEPS) + gameTrig_STEPS) % gameTrig_STEPS];
}

export function gameTrig_cos(angle: number): number {
  return gameTrig_sin(angle + gameTrig_STEPS / 4);
}

/** Angle (1/4096 turns) after `ticks` for something that turns once every `period` ticks, starting at `phase`. */
export function gameTrig_angleAt(ticks: number, period: number, phase: number): number {
  if (period <= 0) return phase;
  return phase + Math.floor(((ticks % period) * gameTrig_STEPS) / period);
}

/** Fine angles: 1/256 of a table step (1/1048576 turns), for things that must move smoothly (orbits). */
export const gameTrig_FINE = 256;

/** sin(angle) * 16384, angle in fine units (1/1048576 turns): the table, linearly interpolated (exact integers). */
export function gameTrig_sinFine(angle: number): number {
  const turn = gameTrig_STEPS * gameTrig_FINE;
  const a = ((angle % turn) + turn) % turn;
  const step = Math.floor(a / gameTrig_FINE);
  const part = a - step * gameTrig_FINE;
  const from = gameTrig_sin(step);
  return from + Math.floor(((gameTrig_sin(step + 1) - from) * part) / gameTrig_FINE);
}

export function gameTrig_cosFine(angle: number): number {
  return gameTrig_sinFine(angle + (gameTrig_STEPS * gameTrig_FINE) / 4);
}

/** gameTrig_angleAt in fine units (phase still in 1/4096 turns). */
export function gameTrig_angleAtFine(ticks: number, period: number, phase: number): number {
  if (period <= 0) return phase * gameTrig_FINE;
  return phase * gameTrig_FINE + Math.floor(((ticks % period) * gameTrig_STEPS * gameTrig_FINE) / period);
}
