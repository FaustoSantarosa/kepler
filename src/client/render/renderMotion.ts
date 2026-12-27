// @file How one drawn thing moves between game ticks: steady glides from where it is to each new target, corners rounded.
//
// The game hops things cell to cell a few times a second. Chasing each new cell (an exponential lerp) made the speed
// pulse on every hop; instead each hop starts a glide at constant speed that lasts as long as the hop (`pace`, given
// by the game; without one, the gap between the thing's last two changes), so a steady walk draws as steady motion.
// On a planet the direction from its center (which cell) and the height glide apart: jumping changes the height every
// tick, a hop the direction every few. A critically damped spring then follows the glide to round off the hex grid's
// zig-zag corners without overshooting.
import * as THREE from 'three';

/** Seconds a glide lasts when the thing was still before and its pace is not known. */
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
  /** Position glide: from, to, start time, length (seconds), and when the target last changed. Unit directions on a planet, whole positions when `plain`. */
  from: THREE.Vector3;
  to: THREE.Vector3;
  start: number;
  length: number;
  changed: number;
  /** Not on a planet's ground (the flying ship): positions glide straight. */
  plain: boolean;
  /** Height glide (distance to the planet's center), same meaning. */
  heightFrom: number;
  heightTo: number;
  heightStart: number;
  heightLength: number;
  heightChanged: number;
  /** The whole target position. */
  target: THREE.Vector3;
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
/** Directions closer than this (squared, unit vectors) are the same cell. */
const SAME_CELL = 1e-10;

export function renderMotion_create(position: THREE.Vector3, quaternion: THREE.Quaternion, now: number, plain = false): RenderMotion {
  const motion: RenderMotion = {
    from: new THREE.Vector3(), to: new THREE.Vector3(), start: 0, length: 1, changed: 0, plain: false,
    heightFrom: 0, heightTo: 0, heightStart: 0, heightLength: 1, heightChanged: 0, target: new THREE.Vector3(),
    turnFrom: new THREE.Quaternion(), turnTo: new THREE.Quaternion(), turnStart: 0, turnLength: 1, turned: 0,
    drawn: new THREE.Vector3(), velocity: new THREE.Vector3(),
  };
  renderMotion_snap(motion, position, quaternion, now, plain);
  return motion;
}

/** Jumps straight to a transform (new thing, teleport, respawn): no glide, no spring. `plain`: positions off the ground (flying). */
export function renderMotion_snap(motion: RenderMotion, position: THREE.Vector3, quaternion: THREE.Quaternion, now: number, plain = false): void {
  motion.plain = plain;
  motion.target.copy(position);
  motion.to.copy(position);
  if (!plain) motion.to.normalize();
  motion.from.copy(motion.to);
  motion.heightFrom = motion.heightTo = position.length();
  motion.drawn.copy(position);
  motion.velocity.set(0, 0, 0);
  motion.turnFrom.copy(quaternion);
  motion.turnTo.copy(quaternion);
  motion.start = motion.turnStart = motion.heightStart = now;
  motion.changed = motion.turned = motion.heightChanged = now - MAX_GAP * 2;
}

/** How long the next glide lasts: the gap since the last change, or the default after a stop. */
function renderMotion_length(gap: number): number {
  return gap > MAX_GAP ? DEFAULT_GLIDE : Math.max(MIN_GLIDE, gap);
}

/** A new target position: glide there from where the glide is now. `pace`: seconds this hop lasts (0 = not known); `steady`: so does going up or down without a hop (flyers that land). */
export function renderMotion_moveTo(motion: RenderMotion, position: THREE.Vector3, now: number, pace = 0, steady = false): void {
  motion.target.copy(position);
  if (motion.plain) push.copy(position);
  else push.copy(position).normalize();
  const hops = motion.to.distanceToSquared(push) > SAME_CELL;
  if (hops) {
    motion.from.lerpVectors(motion.from, motion.to, renderMotion_progress(now, motion.start, motion.length));
    motion.to.copy(push);
    motion.length = pace > 0 ? Math.max(MIN_GLIDE, pace) : renderMotion_length(now - motion.changed);
    motion.start = motion.changed = now;
  }
  const height = position.length();
  if (motion.plain || Math.abs(height - motion.heightTo) < 1e-6) return;
  motion.heightFrom = THREE.MathUtils.lerp(motion.heightFrom, motion.heightTo, renderMotion_progress(now, motion.heightStart, motion.heightLength));
  motion.heightTo = height;
  // Up or down a slope as long as the hop; in the air every tick brings a new height.
  motion.heightLength = hops ? motion.length : steady && pace > 0 ? pace : renderMotion_length(now - motion.heightChanged);
  motion.heightStart = motion.heightChanged = now;
}

/** A new target rotation: turn there at a steady rate from the current rotation. `pace`: seconds it lasts (0 = not known). */
export function renderMotion_turnTo(motion: RenderMotion, quaternion: THREE.Quaternion, now: number, pace = 0): void {
  motion.turnFrom.slerpQuaternions(motion.turnFrom, motion.turnTo, renderMotion_progress(now, motion.turnStart, motion.turnLength));
  motion.turnTo.copy(quaternion);
  motion.turnLength = motion.changed === now ? motion.length : pace > 0 ? Math.max(MIN_GLIDE, pace) : renderMotion_length(now - motion.turned); // a hop also tilts it: as long as the hop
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
  const h = motion.plain ? 1 : renderMotion_progress(now, motion.heightStart, motion.heightLength);
  glide.lerpVectors(motion.from, motion.to, s);
  if (!motion.plain) glide.setLength(THREE.MathUtils.lerp(motion.heightFrom, motion.heightTo, h));
  quaternion.slerpQuaternions(motion.turnFrom, motion.turnTo, r);
  if (!round) {
    motion.drawn.copy(glide);
    motion.velocity.set(0, 0, 0);
    position.copy(glide);
    return s < 1 || h < 1 || r < 1;
  }
  // Critically damped spring toward the glide, solved exactly for this frame (stable at any frame rate).
  const w = renderMotion_CORNER_RATE;
  const decay = Math.exp(-w * dt);
  offset.subVectors(motion.drawn, glide);
  push.copy(offset).multiplyScalar(w).add(motion.velocity).multiplyScalar(dt);
  motion.velocity.addScaledVector(push, -w).multiplyScalar(decay);
  motion.drawn.copy(glide).add(offset.add(push).multiplyScalar(decay));
  const settled = s >= 1 && h >= 1 && motion.drawn.distanceToSquared(glide) < 1e-8 && motion.velocity.lengthSq() < 1e-6;
  if (settled) {
    motion.drawn.copy(glide);
    motion.velocity.set(0, 0, 0);
  }
  position.copy(motion.drawn);
  return !settled || r < 1;
}
