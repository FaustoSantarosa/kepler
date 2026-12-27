// @file A built robot's half joints, no 3D: each part's own, from its center to where it meets its neighbour's half, or a growth half joint of fixed length on a free end, where a part may join. In the part's own space, so they go with it. Decision 0039.
import type { RenderRobotPartFace, RenderRobotPartVector } from './renderRobotPart';
import type { RenderRobotPlanJoint } from './renderRobotPlan';

/** Which end of a part a half joint leaves from: right is the part's own +x. */
export type RenderRobotBuildHalfEnd = 'top' | 'bottom' | 'left' | 'right';

export interface RenderRobotBuildHalf {
  end: RenderRobotBuildHalfEnd;
  /** Where it ends, from the part's center, in the part's own space (turned with it). */
  tip: RenderRobotPartVector;
  /** Its cross-section's up, in the part's own space. */
  front: RenderRobotPartVector;
  /** The part (id) whose half it meets; null: free, a part may join there. */
  joined: number | null;
  /**
   * 1: its cross-section as seen from the part; -1: mirrored. A joint's two halves look out opposite ways, so one of them
   * is mirrored to meet the other: the first robot's `to` halves, and growth halves down or to the left.
   */
  hand: 1 | -1;
}

/** Where a part stands. `hull`: its closed outside, where a joint shows from (body parts); `hidden`: how far a joint runs inside it from its center (wheels, helices). */
export interface RenderRobotBuildHalfPose {
  x: number;
  y: number;
  z: number;
  turn: number;
  hull?: readonly RenderRobotPartFace[];
  hidden?: number;
}

/** A world direction in the part's own space (turned back by `turn` degrees about the vertical). */
export function renderRobotBuildHalf_own(turn: number, [x, y, z]: RenderRobotPartVector): RenderRobotPartVector {
  const t = (turn * Math.PI) / 180;
  return [x * Math.cos(t) - z * Math.sin(t), y, x * Math.sin(t) + z * Math.cos(t)];
}

/** A direction of the part's own space in the world. */
export function renderRobotBuildHalf_world(turn: number, [x, y, z]: RenderRobotPartVector): RenderRobotPartVector {
  const t = (turn * Math.PI) / 180;
  return [x * Math.cos(t) + z * Math.sin(t), y, -x * Math.sin(t) + z * Math.cos(t)];
}

export function renderRobotBuildHalf_length([x, y, z]: RenderRobotPartVector): number {
  return Math.hypot(x, y, z);
}

/** From where to where along the line out of `point` (both in the solid's space) it is inside the solid. */
export function renderRobotBuildHalf_inside(faces: readonly RenderRobotPartFace[], point: RenderRobotPartVector, along: RenderRobotPartVector): [number, number] | null {
  const renderRobotBuildHalf_dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  let [enter, leave] = [-Infinity, Infinity];
  for (const { corners, normal } of faces) {
    const [toward, room] = [renderRobotBuildHalf_dot(normal, along), renderRobotBuildHalf_dot(normal, corners[0]) - renderRobotBuildHalf_dot(normal, point)];
    if (Math.abs(toward) < 1e-9) {
      if (room < 0) return null;
    } else if (toward > 0) leave = Math.min(leave, room / toward);
    else enter = Math.max(enter, room / toward);
  }
  return enter < leave ? [enter, leave] : null;
}

/** From a solid's center to its outside, along a direction. */
export function renderRobotBuildHalf_surface(faces: readonly RenderRobotPartFace[], [x, y, z]: RenderRobotPartVector): number {
  return Math.min(...faces.map(({ corners, normal }) => {
    const toward = normal[0] * x + normal[1] * y + normal[2] * z;
    return toward > 1e-9 ? (normal[0] * corners[0][0] + normal[1] * corners[0][1] + normal[2] * corners[0][2]) / toward : Infinity;
  }));
}

/**
 * A joint from `a` to `b` as its two halves (tip and front in each one's own space), meeting in the middle of what shows of
 * it. Its cross-section looks one way up: a line's to the sky, a stack's to `a`'s front.
 */
export function renderRobotBuildHalf_pair(a: RenderRobotBuildHalfPose, b: RenderRobotBuildHalfPose, line: boolean): { a: Pick<RenderRobotBuildHalf, 'tip' | 'front'>; b: Pick<RenderRobotBuildHalf, 'tip' | 'front'> } {
  const along: RenderRobotPartVector = [b.x - a.x, b.y - a.y, b.z - a.z];
  const length = renderRobotBuildHalf_length(along);
  const y = along.map((k) => k / length) as RenderRobotPartVector;
  const out = a.hull ? renderRobotBuildHalf_inside(a.hull, [0, 0, 0], renderRobotBuildHalf_own(a.turn, y))?.[1] ?? 0 : a.hidden ?? 0;
  const into = b.hull ? renderRobotBuildHalf_inside(b.hull, renderRobotBuildHalf_own(b.turn, [a.x - b.x, a.y - b.y, a.z - b.z]), renderRobotBuildHalf_own(b.turn, y))?.[0] ?? length : length - (b.hidden ?? 0);
  const middle = Math.min(length, Math.max(0, (out + into) / 2));
  const turn = (a.turn * Math.PI) / 180;
  const front: RenderRobotPartVector = line ? [0, 1, 0] : [Math.sin(turn), 0, Math.cos(turn)];
  return {
    a: { tip: renderRobotBuildHalf_own(a.turn, y.map((k) => k * middle) as RenderRobotPartVector), front: renderRobotBuildHalf_own(a.turn, front) },
    b: { tip: renderRobotBuildHalf_own(b.turn, y.map((k) => k * (middle - length)) as RenderRobotPartVector), front: renderRobotBuildHalf_own(b.turn, front) },
  };
}

/** Which end a half leaves from, by its way: up, down, or to a side (right first if `x` says so, else whichever is free). */
export function renderRobotBuildHalf_end(tip: RenderRobotPartVector, taken: readonly RenderRobotBuildHalf[]): RenderRobotBuildHalfEnd {
  if (Math.abs(tip[1]) > Math.hypot(tip[0], tip[2])) return tip[1] > 0 ? 'top' : 'bottom';
  const [first, second]: RenderRobotBuildHalfEnd[] = tip[0] >= 0 ? ['right', 'left'] : ['left', 'right'];
  return taken.some((h) => h.end === first) ? second : first;
}

/**
 * The growth half joints of a part that may carry others, on every end no half leaves from: up (not out of a storage, open
 * at the top), down, and each free side at `sideAngle` from its front, away from a side already taken. Each `length` out of
 * its outside.
 */
export function renderRobotBuildHalf_growth(faces: readonly RenderRobotPartFace[], taken: readonly RenderRobotBuildHalf[], storage: boolean, length: number, sideAngle: number): RenderRobotBuildHalf[] {
  const renderRobotBuildHalf_free = (end: RenderRobotBuildHalfEnd) => !taken.some((h) => h.end === end);
  const ways: [RenderRobotBuildHalfEnd, RenderRobotPartVector][] = [];
  if (!storage && renderRobotBuildHalf_free('top')) ways.push(['top', [0, 1, 0]]);
  if (renderRobotBuildHalf_free('bottom')) ways.push(['bottom', [0, -1, 0]]);
  const angle = (sideAngle * Math.PI) / 180;
  const [right, left]: RenderRobotPartVector[] = [[Math.sin(angle), 0, Math.cos(angle)], [-Math.sin(angle), 0, Math.cos(angle)]];
  const side = taken.find((h) => h.end === 'right' || h.end === 'left');
  if (!side) ways.push(['left', left], ['right', right]);
  else if (renderRobotBuildHalf_free('left') || renderRobotBuildHalf_free('right')) {
    // The way farther from the side taken.
    const renderRobotBuildHalf_near = (w: RenderRobotPartVector) => w[0] * side.tip[0] + w[2] * side.tip[2];
    ways.push([renderRobotBuildHalf_free('left') ? 'left' : 'right', renderRobotBuildHalf_near(left) < renderRobotBuildHalf_near(right) ? left : right]);
  }
  return ways.map(([end, way]) => {
    const far = renderRobotBuildHalf_surface(faces, way) + length;
    return { end, tip: way.map((k) => k * far) as RenderRobotPartVector, front: way[1] ? [0, 0, 1] : [0, 1, 0], joined: null, hand: end === 'top' || end === 'right' ? 1 : -1 };
  });
}

/**
 * The corners of a half's end as drawn (its prisms' sides, renderShipStack), from its tip, in the world: `turn` is its
 * part's. Two halves meet as one joint when these are the same points.
 */
export function renderRobotBuildHalf_footprint(joint: RenderRobotPlanJoint, turn: number, half: RenderRobotBuildHalf): RenderRobotPartVector[] {
  const way = renderRobotBuildHalf_world(turn, half.tip);
  const long = renderRobotBuildHalf_length(way) || 1;
  const y = way.map((k) => k / long);
  const f = renderRobotBuildHalf_world(turn, half.front);
  const plain: RenderRobotPartVector = [y[1] * f[2] - y[2] * f[1], y[2] * f[0] - y[0] * f[2], y[0] * f[1] - y[1] * f[0]];
  const wide = renderRobotBuildHalf_length(plain) || 1;
  const side = plain.map((k) => (k / wide) * half.hand);
  const up = [plain[1] * y[2] - plain[2] * y[1], plain[2] * y[0] - plain[0] * y[2], plain[0] * y[1] - plain[1] * y[0]].map((k) => k / wide);
  return joint.prisms.flatMap((p) => Array.from({ length: p.segments }, (_, i) => {
    const a = ((i - 0.5) * 2 * Math.PI) / p.segments; // side 0 faces +z, as renderShipStack
    const [u, w] = [p.x + Math.sin(a) * joint.radius, p.z + Math.cos(a) * joint.radius];
    return [0, 1, 2].map((k) => u * side[k] + w * up[k]) as RenderRobotPartVector;
  }));
}
