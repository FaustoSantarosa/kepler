// @file The change between the HUD on foot and the HUD inside a ship or dome: three steps, one after the other, each easing out (lengths: `shift` in hudScreen.config.json), played backwards on the way out.
//
// Every step goes from 0 (on foot) to 1 (inside). Turned round halfway, it goes back from where it is.
import { hudDraw_CONFIG } from './hudDraw';

/** In order. leave: surface map, dots and ambient sensor turn out while the hexagon goes to its body. lines: the line to the CB curve and both curves go. spread: the bodies go to their orbits, the walking keys to their places. */
const STEPS = ['leave', 'lines', 'spread'] as const;
export type HudShiftStep = (typeof STEPS)[number];
/** Not drawn for this long (seconds): what changed meanwhile is not played. */
const STALE = 1;

interface HudShiftMove {
  from: number;
  start: number;
}

let inside = false;
let last = -Infinity;
const moves = new Map<HudShiftStep, HudShiftMove>();

export function hudShift_easeOut(t: number): number {
  return 1 - (1 - Math.max(0, Math.min(1, t))) ** 3;
}

function hudShift_length(step: HudShiftStep): number {
  return Math.max(0.01, hudDraw_CONFIG.shift[`${step}For`]);
}

/** Once a frame: whether the player is inside now. */
export function hudShift_set(next: boolean, time: number): void {
  const fresh = time - last > STALE || time < last;
  last = time;
  if (fresh) moves.clear();
  if (next === inside) return;
  if (!fresh) {
    // Steps already where they go take no time: turned round halfway, it goes back at once.
    let start = time;
    for (const step of next ? STEPS : [...STEPS].reverse()) {
      const from = hudShift_of(step, time);
      moves.set(step, { from, start });
      if (from !== (next ? 1 : 0)) start += hudShift_length(step);
    }
  }
  inside = next;
}

/** How far a step has gone: 0 on foot … 1 inside. */
export function hudShift_of(step: HudShiftStep, time: number): number {
  const to = inside ? 1 : 0;
  const move = moves.get(step);
  if (!move) return to;
  return move.from + (to - move.from) * hudShift_easeOut((time - move.start) / hudShift_length(step));
}
