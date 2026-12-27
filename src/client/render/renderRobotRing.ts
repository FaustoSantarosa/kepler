// @file How far from its ring's center each type of part of a generated robot stands, so that parts joined in line are as near as their shapes allow. No 3D. Decision 0034.
//
// Every ring turns about one center, and a type is always at the same distance from it: rings of mixed types and angles
// still close, and a big part (storage) stands farther out without making the other joints longer.
import type { RenderRobotOutline } from './renderRobotOutline';
import { renderRobotOutline_clear, renderRobotOutline_needs } from './renderRobotOutline';

/** Two types in line, `angle` degrees apart around the ring. */
export interface RenderRobotRingLine<T extends string> {
  a: T;
  b: T;
  angle: number;
}

/** No part comes nearer to the ring's center than this × how far it reaches back. */
const NEAREST = 0.5;
const STEPS = 48;
const PASSES = 4;

/** Center to center, straight. */
export function renderRobotRing_chord(from: number, to: number, angle: number): number {
  return Math.hypot(...renderRobotRing_way(from, to, angle));
}

/** From a part `from` away from the center to one `to` away, in the first one's own space: x sideways, z out of the ring. */
export function renderRobotRing_way(from: number, to: number, angle: number): [number, number] {
  const turn = (angle * Math.PI) / 180;
  return [to * Math.sin(turn), to * Math.cos(turn) - from];
}

/** Each type's radius. First one for all, the smallest on which every pair is clear; then each type moves to where its own joints are shortest. */
export function renderRobotRing_fit<T extends string>(outlines: Record<T, RenderRobotOutline>, lines: readonly RenderRobotRingLine<T>[], clearance: number, gap: number): Record<T, number> {
  const types = Object.keys(outlines) as T[];
  const pairs = lines.map((l) => {
    // Both ways round: an outline need not be the same on its left and right.
    const ways = [renderRobotOutline_needs(outlines[l.a], outlines[l.b], l.angle, clearance), renderRobotOutline_needs(outlines[l.b], outlines[l.a], l.angle, clearance)];
    return { ...l, renderRobotRing_ok: (a: number, b: number) => renderRobotOutline_clear(ways[0], ...renderRobotRing_way(a, b, l.angle)) && renderRobotOutline_clear(ways[1], ...renderRobotRing_way(b, a, l.angle)) };
  });
  let all = 0;
  for (const pair of pairs) {
    let [low, high] = [0, 1];
    while (!pair.renderRobotRing_ok(high, high)) high *= 2;
    for (let i = 0; i < 24; i++) {
      const half = (low + high) / 2;
      if (pair.renderRobotRing_ok(half, half)) high = half;
      else low = half;
    }
    all = Math.max(all, high);
  }
  const radius = Object.fromEntries(types.map((type) => [type, all])) as Record<T, number>;
  /** All of a type's joints together at radius `r` (Infinity: too near a part). */
  const renderRobotRing_try = (type: T, r: number) => {
    let length = 0;
    for (const p of pairs) {
      if (p.a !== type && p.b !== type) continue;
      const [a, b] = [p.a === type ? r : radius[p.a], p.b === type ? r : radius[p.b]];
      if (!p.renderRobotRing_ok(a, b)) return Infinity;
      length += renderRobotRing_chord(a, b, p.angle);
    }
    return length;
  };
  for (let pass = 0; pass < PASSES; pass++) {
    for (const type of types) {
      const low = Math.min(all, NEAREST * outlines[type][180]);
      let best = renderRobotRing_try(type, radius[type]);
      if (!best) continue; // never in line
      for (let i = 0; i <= STEPS; i++) {
        const r = low + ((all * 1.5 - low) * i) / STEPS;
        const length = renderRobotRing_try(type, r);
        if (length < best - 1e-6) [best, radius[type]] = [length, r];
      }
    }
  }
  for (const type of types) radius[type] += gap;
  return radius;
}
