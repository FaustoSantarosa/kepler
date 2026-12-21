// @file Integer quaternions for the flying ship's 3D turn: exact integer math, the same in every browser.
//
// A turn is [w, x, y, z] scaled by gameTrig_ONE (16384 = 1.0); vectors are scaled the same way. Products are
// rounded the same way everywhere (Math.floor of exact integers), and every turn is normalized again after a change,
// so rounding never lets it grow or shrink. The ship's own axes: +X nose, +Y top, +Z right (right = nose × top).
import { gameTrig_ONE, gameTrig_cos, gameTrig_sin } from './gameTrig';

/** [w, x, y, z] × ONE. */
export type GameQuat = [number, number, number, number];
/** [x, y, z] × ONE (a direction) or plain integers. */
export type GameQuatVec = [number, number, number];

const ONE = gameTrig_ONE;
const HALF = ONE / 2;

export function gameQuat_identity(): GameQuat {
  return [ONE, 0, 0, 0];
}

/** a × b (scaled), rounded. */
function gameQuat_mul(a: number, b: number): number {
  return Math.floor((a * b + HALF) / ONE);
}

/** p · q: multiply(turn, local) turns about the ship's own axes, multiply(world, turn) about the world's. */
export function gameQuat_multiply(p: GameQuat, q: GameQuat): GameQuat {
  const [aw, ax, ay, az] = p;
  const [bw, bx, by, bz] = q;
  return gameQuat_normalize([
    Math.floor((aw * bw - ax * bx - ay * by - az * bz + HALF) / ONE),
    Math.floor((aw * bx + ax * bw + ay * bz - az * by + HALF) / ONE),
    Math.floor((aw * by - ax * bz + ay * bw + az * bx + HALF) / ONE),
    Math.floor((aw * bz + ax * by - ay * bx + az * bw + HALF) / ONE),
  ]);
}

/** Back to length ONE (an all-zero turn, e.g. an old save, becomes no turn). */
export function gameQuat_normalize(q: GameQuat): GameQuat {
  const n = Math.floor(Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]));
  if (n === 0) return gameQuat_identity();
  return [Math.trunc((q[0] * ONE) / n), Math.trunc((q[1] * ONE) / n), Math.trunc((q[2] * ONE) / n), Math.trunc((q[3] * ONE) / n)];
}

/** A turn of `half` × 2 table steps (1/4096 turns) about a unit axis (× ONE). */
export function gameQuat_axisAngle(axis: GameQuatVec, half: number): GameQuat {
  const s = gameTrig_sin(half);
  return gameQuat_normalize([gameTrig_cos(half), gameQuat_mul(axis[0], s), gameQuat_mul(axis[1], s), gameQuat_mul(axis[2], s)]);
}

/** v turned by q (v in any integer scale; the result keeps it). */
export function gameQuat_rotate(q: GameQuat, v: GameQuatVec): GameQuatVec {
  const [w, x, y, z] = q;
  // t = 2 (q.xyz × v); v' = v + w t + q.xyz × t
  const tx = Math.floor((2 * (y * v[2] - z * v[1]) + HALF) / ONE);
  const ty = Math.floor((2 * (z * v[0] - x * v[2]) + HALF) / ONE);
  const tz = Math.floor((2 * (x * v[1] - y * v[0]) + HALF) / ONE);
  return [
    v[0] + gameQuat_mul(w, tx) + Math.floor((y * tz - z * ty + HALF) / ONE),
    v[1] + gameQuat_mul(w, ty) + Math.floor((z * tx - x * tz + HALF) / ONE),
    v[2] + gameQuat_mul(w, tz) + Math.floor((x * ty - y * tx + HALF) / ONE),
  ];
}

/** The ship's nose (+X) in the world, × ONE. */
export function gameQuat_nose(q: GameQuat): GameQuatVec {
  return gameQuat_rotate(q, [ONE, 0, 0]);
}

/** The shortest turn taking unit vector `from` to unit vector `to` (both × ONE); `spare` is the axis when they are opposite. */
export function gameQuat_between(from: GameQuatVec, to: GameQuatVec, spare: GameQuatVec): GameQuat {
  const dot = gameQuat_dot(from, to);
  if (dot < -ONE + 8) return gameQuat_normalize([0, spare[0], spare[1], spare[2]]);
  const c = gameQuat_cross(from, to);
  return gameQuat_normalize([ONE + dot, c[0], c[1], c[2]]);
}

/** a · b / ONE. */
export function gameQuat_dot(a: GameQuatVec, b: GameQuatVec): number {
  return Math.floor((a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + HALF) / ONE);
}

/** a × b / ONE. */
export function gameQuat_cross(a: GameQuatVec, b: GameQuatVec): GameQuatVec {
  return [
    Math.floor((a[1] * b[2] - a[2] * b[1] + HALF) / ONE),
    Math.floor((a[2] * b[0] - a[0] * b[2] + HALF) / ONE),
    Math.floor((a[0] * b[1] - a[1] * b[0] + HALF) / ONE),
  ];
}

/** A vector of integers scaled to length ONE (zero stays zero). */
export function gameQuat_unit(v: GameQuatVec): GameQuatVec {
  const n = Math.floor(Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]));
  if (n === 0) return [0, 0, 0];
  return [Math.trunc((v[0] * ONE) / n), Math.trunc((v[1] * ONE) / n), Math.trunc((v[2] * ONE) / n)];
}
