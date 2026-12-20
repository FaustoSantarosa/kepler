// @file How one drawn thing moves between game ticks: steady glides from where it is to each new target, corners rounded.
//
// The game hops things cell to cell a few times a second. Chasing each new cell (an exponential lerp) made the speed
// pulse on every hop; instead each change starts a glide at constant speed that lasts as long as the gap between the
// thing's last two changes (a walking hop's length), so a steady walk draws as steady motion. A critically damped
// spring then follows the glide to round off the hex grid's zig-zag corners without overshooting.
import * as THREE from 'three';

/** Seconds a glide lasts when the thing was still before (one forward hop: 2 ticks of 50 ms). */
const DEFAULT_GLIDE = 0.1;
/** A gap longer than this means the thing had stopped: the next glide uses DEFAULT_GLIDE. Shortest glide: one tick. */
const MAX_GAP = 0.26;
const MIN_GLIDE = 0.05;
/**
 * Corner rounding (per second): higher follows the glide more tightly. At walking speed the drawn thing trails its
 * glide by about 2 × speed / CORNER_RATE (~0.35 units at 5.5 units/s).
 */
export const renderMotion_CORNER_RATE = 30;

export interface RenderMotion {
  /** Position glide: from, to, start time, length (seconds), and when the target last changed. */
  from: THREE.Vector3;
  to: THREE.Vector3;
  start: number;
  length: number;
  changed: number;
  /** Rotation glide, same meaning. */
  turnFrom: THREE.Quaternion;
  turnTo: THREE.Quaternion;
  turnStart: number;
  turnLength: number;
  turned: number;
  /** The spring's drawn position and velocity. */
  drawn: THREE.Vector3;
  velocity: THREE.Vector3;
}

const glide = new THREE.Vector3();
const offset = new THREE.Vector3();
const push = new THREE.Vector3();

export function renderMotion_create(position: THREE.Vector3, quaternion: THREE.Quaternion, now: number): RenderMotion {
  const motion: RenderMotion = {
    from: new THREE.Vector3(), to: new THREE.Vector3(), start: 0, length: 1, changed: 0,
    turnFrom: new THREE.Quaternion(), turnTo: new THREE.Quaternion(), turnStart: 0, turnLength: 1, turned: 0,
    drawn: new THREE.Vector3(), velocity: new THREE.Vector3(),
  };
  renderMotion_snap(motion, position, quaternion, now);
  return motion;
}

/** Jumps straight to a transform (new thing, teleport, respawn): no glide, no spring. */
export function renderMotion_snap(motion: RenderMotion, position: THREE.Vector3, quaternion: THREE.Quaternion, now: number): void {
  motion.from.copy(position);
  motion.to.copy(position);
  motion.drawn.copy(position);
  motion.velocity.set(0, 0, 0);
  motion.turnFrom.copy(quaternion);
  motion.turnTo.copy(quaternion);
  motion.start = motion.turnStart = now;
  motion.changed = motion.turned = now - MAX_GAP * 2;
}

/** How long the next glide lasts: the gap since the last change, or the default after a stop. */
function renderMotion_length(gap: number): number {
  return gap > MAX_GAP ? DEFAULT_GLIDE : Math.max(MIN_GLIDE, gap);
}

/** A new target position: glide there from where the glide is now. */
export function renderMotion_moveTo(motion: RenderMotion, position: THREE.Vector3, now: number): void {
  motion.from.lerpVectors(motion.from, motion.to, renderMotion_progress(now, motion.start, motion.length));
  motion.to.copy(position);
  motion.length = renderMotion_length(now - motion.changed);
  motion.start = motion.changed = now;
}

/** A new target rotation: turn there at a steady rate from the current rotation. */
export function renderMotion_turnTo(motion: RenderMotion, quaternion: THREE.Quaternion, now: number): void {
  motion.turnFrom.slerpQuaternions(motion.turnFrom, motion.turnTo, renderMotion_progress(now, motion.turnStart, motion.turnLength));
  motion.turnTo.copy(quaternion);
  motion.turnLength = renderMotion_length(now - motion.turned);
  motion.turnStart = motion.turned = now;
}

function renderMotion_progress(now: number, start: number, length: number): number {
  return Math.min(1, Math.max(0, (now - start) / length));
}

/**
 * The transform to draw now, written into position / quaternion. With `round`, the position goes through the corner
 * spring (things on the ground); without, it is the glide itself (the flying ship: fast, no corners).
 * Returns false once everything has arrived and settled (nothing to redraw).
 */
export function renderMotion_step(motion: RenderMotion, now: number, dt: number, round: boolean, position: THREE.Vector3, quaternion: THREE.Quaternion): boolean {
  const s = renderMotion_progress(now, motion.start, motion.length);
  const r = renderMotion_progress(now, motion.turnStart, motion.turnLength);
  glide.lerpVectors(motion.from, motion.to, s);
  quaternion.slerpQuaternions(motion.turnFrom, motion.turnTo, r);
  if (!round) {
    motion.drawn.copy(glide);
    motion.velocity.set(0, 0, 0);
    position.copy(glide);
    return s < 1 || r < 1;
  }
  // Critically damped spring toward the glide, solved exactly for this frame (stable at any frame rate).
  const w = renderMotion_CORNER_RATE;
  const decay = Math.exp(-w * dt);
  offset.subVectors(motion.drawn, glide);
  push.copy(offset).multiplyScalar(w).add(motion.velocity).multiplyScalar(dt);
  motion.velocity.addScaledVector(push, -w).multiplyScalar(decay);
  motion.drawn.copy(glide).add(offset.add(push).multiplyScalar(decay));
  const settled = s >= 1 && motion.drawn.distanceToSquared(glide) < 1e-8 && motion.velocity.lengthSq() < 1e-6;
  if (settled) {
    motion.drawn.copy(glide);
    motion.velocity.set(0, 0, 0);
  }
  position.copy(motion.drawn);
  return !settled || r < 1;
}
