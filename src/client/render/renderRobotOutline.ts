// @file The outline of a generated robot's parts seen from above, as how far they reach in each direction: whether two turned parts are clear of each other, and how near they may be. No 3D. Decision 0034.
//
// One number per degree. Parts only turn by whole degrees (the base angle divides 360), so a turned outline is the same list, shifted.
import type { RenderRobotPartFace } from './renderRobotPart';

/** Reach from the part's center toward each degree: 0 = its front (+z), 90 = +x. */
export type RenderRobotOutline = readonly number[];

/** Directions tried when looking for a gap between two parts, degrees apart. */
const STEP = 5;

const SIN = Array.from({ length: 360 }, (_, degrees) => Math.sin((degrees * Math.PI) / 180));
const COS = Array.from({ length: 360 }, (_, degrees) => Math.cos((degrees * Math.PI) / 180));

/** Along the direction (x, z), the second part's center is past the first one's by at least `need`. */
export interface RenderRobotOutlineNeed {
  x: number;
  z: number;
  need: number;
}

function renderRobotOutline_index(degrees: number): number {
  return ((Math.round(degrees) % 360) + 360) % 360;
}

/** The smallest outline around all these solids. */
export function renderRobotOutline_make(solids: readonly (readonly RenderRobotPartFace[])[]): RenderRobotOutline {
  // Solids share most corners between faces: each one once.
  const points = [...new Map(solids.flatMap((faces) => faces.flatMap((face) => face.corners)).map((p) => [`${p[0].toFixed(5)} ${p[2].toFixed(5)}`, p])).values()];
  return SIN.map((x, i) => {
    let most = 0;
    for (const p of points) most = Math.max(most, p[0] * x + p[2] * COS[i]);
    return most;
  });
}

export function renderRobotOutline_reach(outline: RenderRobotOutline, degrees: number): number {
  return outline[renderRobotOutline_index(degrees)];
}

/** Every direction along which `b`, turned by `turn`, could be past `a`, and how far apart their centers must then be. */
export function renderRobotOutline_needs(a: RenderRobotOutline, b: RenderRobotOutline, turn: number, clearance: number): RenderRobotOutlineNeed[] {
  const needs: RenderRobotOutlineNeed[] = [];
  for (let i = 0; i < 360; i += STEP) {
    // The sides of a box, straight and turned, are always among them.
    for (const degrees of Math.round(turn) % STEP ? [i, i + turn] : [i]) {
      const at = renderRobotOutline_index(degrees);
      needs.push({ x: SIN[at], z: COS[at], need: a[at] + renderRobotOutline_reach(b, at + 180 - turn) + clearance });
    }
  }
  return needs;
}

/** Whether `b`, at (x, z) from `a` in `a`'s own space, is clear of it. */
export function renderRobotOutline_clear(needs: readonly RenderRobotOutlineNeed[], x: number, z: number): boolean {
  for (const n of needs) if (x * n.x + z * n.z >= n.need - 1e-9) return true;
  return false;
}
