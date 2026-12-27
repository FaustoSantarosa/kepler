// @file A robot part's solid: a prism with its own sides, axis, taper and chamfers, stretched to its size, as flat faces. No 3D.

export type RenderRobotPartVector = [number, number, number];

export interface RenderRobotPartNumbers {
  /** Full sizes: sideways, up, front. */
  x: number;
  y: number;
  z: number;
  sides: number;
  /** Which way the prism points: 0 up, 1 sideways, 2 front. */
  axis: number;
  /** % of one side's angle the outline is turned by. */
  turn: number;
  /** % the far end is narrower. */
  taper: number;
  /** % of the length cut off the rim at the near and the far end. */
  chamferA: number;
  chamferB: number;
}

/** A flat convex face: corners counterclockwise seen from outside, and its outward unit normal. */
export interface RenderRobotPartFace {
  corners: RenderRobotPartVector[];
  normal: RenderRobotPartVector;
}

/** How much a chamfer narrows the end, per part of the length it cuts. */
const CHAMFER_IN = 1.5;

/** The part's faces, centered on 0: its box is exactly x × y × z. */
export function renderRobotPart_faces(n: RenderRobotPartNumbers): RenderRobotPartFace[] {
  const far = 1 - n.taper / 100;
  const [a, b] = [n.chamferA / 100, n.chamferB / 100];
  const levels = [{ at: a, radius: 1 }, { at: 1 - b, radius: far }];
  if (a > 0) levels.unshift({ at: 0, radius: 1 - a * CHAMFER_IN });
  if (b > 0) levels.push({ at: 1, radius: far - b * CHAMFER_IN });
  const rings = levels.map((level) => Array.from({ length: n.sides }, (_, i): RenderRobotPartVector => {
    const angle = ((i + 0.5 + n.turn / 100) * 2 * Math.PI) / n.sides;
    const [u, w] = [Math.sin(angle) * level.radius, Math.cos(angle) * level.radius];
    return n.axis === 1 ? [level.at, w, u] : n.axis === 2 ? [u, w, level.at] : [u, level.at, w];
  }));
  const all = rings.flat();
  const size = [n.x, n.y, n.z];
  const low = size.map((_, k) => Math.min(...all.map((p) => p[k])));
  const high = size.map((_, k) => Math.max(...all.map((p) => p[k])));
  const fit = rings.map((ring) => ring.map((p) => p.map((q, k) => ((q - low[k]) / (high[k] - low[k]) - 0.5) * size[k]) as RenderRobotPartVector));
  const outlines = [fit[0], fit[fit.length - 1]];
  for (let k = 0; k + 1 < fit.length; k++) {
    for (let i = 0; i < n.sides; i++) {
      const j = (i + 1) % n.sides;
      outlines.push([fit[k][i], fit[k][j], fit[k + 1][j], fit[k + 1][i]]);
    }
  }
  return outlines.map(renderRobotPart_face);
}

/** The placeholder of the parts not designed yet. */
export function renderRobotPart_cube(): RenderRobotPartFace[] {
  return renderRobotPart_faces({ x: 1, y: 1, z: 1, sides: 4, axis: 0, turn: 0, taper: 0, chamferA: 0, chamferB: 0 });
}

function renderRobotPart_face(corners: RenderRobotPartVector[]): RenderRobotPartFace {
  // Newell's sum: right for any flat outline.
  const sum: RenderRobotPartVector = [0, 0, 0];
  corners.forEach((p, i) => {
    const q = corners[(i + 1) % corners.length];
    for (let k = 0; k < 3; k++) sum[k] += (p[(k + 1) % 3] - q[(k + 1) % 3]) * (p[(k + 2) % 3] + q[(k + 2) % 3]);
  });
  const length = Math.hypot(...sum);
  const normal = sum.map((q) => q / length) as RenderRobotPartVector;
  // The solid is convex around 0: a normal pointing in means the outline runs the other way.
  if (renderRobotPart_dot(normal, corners[0]) > 0) return { corners, normal };
  return { corners: corners.slice().reverse(), normal: normal.map((q) => -q) as RenderRobotPartVector };
}

export function renderRobotPart_dot(a: readonly number[], b: readonly number[]): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
