// @file The flying ship's glide between game ticks: its last poses are kept by tick and read by one steady clock a little behind the newest, so uneven tick arrivals never speed up, slow down or stop the drawn ship.
//
// renderMotion starts each glide when a tick is first seen and guesses its length from the last gap. Frames see ticks
// up to a frame late, so those lengths alternate (33, 50, 67 ms for a steady 50): fine for a walk, but a fast or
// turning ship visibly jerks with it. Here arrival times only steer the clock, softly.
import * as THREE from 'three';

/** How far behind the newest tick the ship is drawn (ticks): one to have a next pose, the rest for late frames. */
const DELAY = 1.5;
/** Ticks per second until measured (`&speed` changes it). */
const TICK_HZ = 20;
/** How strongly the clock is steered to where it should be (per second). */
const STEER = 2;
/** Ticks seen without a break that the tick rate is measured over; poses kept to read from. */
const RATE_SAMPLES = 40;
/** Fewer than this: the usual rate. */
const RATE_MIN_SAMPLES = 10;
/** Farther behind than this (ticks: the tab was hidden), the clock jumps to where it should be. */
const LOST = 6;
/** A longer silence (seconds: pause, hidden tab) starts the measuring again. */
const BREAK = 0.4;

interface RenderShipGlidePose {
  tick: number;
  seen: number;
  position: THREE.Vector3;
  turn: THREE.Quaternion;
}

export interface RenderShipGlide {
  /** Oldest first. */
  poses: RenderShipGlidePose[];
  /** First pose since the last break (the rate is measured from it). */
  steadyFrom: number;
  /** The tick drawn now (fraction). */
  at: number;
}

/** A new flight: the ship stands at this pose. */
export function renderShipGlide_create(tick: number, position: THREE.Vector3, turn: THREE.Quaternion, now: number): RenderShipGlide {
  return { poses: [{ tick, seen: now, position: position.clone(), turn: turn.clone() }], steadyFrom: tick, at: tick - DELAY };
}

/** The ship's pose at a game tick just seen. */
export function renderShipGlide_push(glide: RenderShipGlide, tick: number, position: THREE.Vector3, turn: THREE.Quaternion, now: number): void {
  const last = glide.poses[glide.poses.length - 1];
  if (tick === last.tick) return;
  if (tick < last.tick) { // another state (a loaded game, a new host's copy): start again there
    Object.assign(glide, renderShipGlide_create(tick, position, turn, now));
    return;
  }
  if (now - last.seen > BREAK) glide.steadyFrom = tick;
  glide.poses.push({ tick, seen: now, position: position.clone(), turn: turn.clone() });
  if (glide.poses.length > RATE_SAMPLES) glide.poses.shift();
}

/** Ticks per second lately. */
function renderShipGlide_rate({ poses, steadyFrom }: RenderShipGlide): number {
  const last = poses[poses.length - 1];
  const first = poses.find((pose) => pose.tick >= steadyFrom) ?? last;
  if (poses.length - poses.indexOf(first) < RATE_MIN_SAMPLES || last.seen <= first.seen) return TICK_HZ;
  return (last.tick - first.tick) / (last.seen - first.seen);
}

/** Moves the clock one frame on and writes the pose to draw. */
export function renderShipGlide_step(glide: RenderShipGlide, now: number, dt: number, position: THREE.Vector3, turn: THREE.Quaternion): void {
  const { poses } = glide;
  const last = poses[poses.length - 1];
  const rate = renderShipGlide_rate(glide);
  const wanted = last.tick + Math.min(now - last.seen, BREAK) * rate - DELAY * Math.max(1, rate / TICK_HZ);
  // Never back in time, never past the newest pose; before the oldest one the ship waits there.
  if (wanted - glide.at > (LOST * Math.max(rate, TICK_HZ)) / TICK_HZ) glide.at = wanted;
  glide.at = Math.min(last.tick, glide.at + Math.max(0, dt * (rate + STEER * (wanted - glide.at))));
  let i = poses.length - 1;
  while (i > 0 && poses[i - 1].tick >= glide.at) i--;
  const to = poses[i];
  const from = poses[Math.max(0, i - 1)];
  const share = to.tick === from.tick ? 1 : (glide.at - from.tick) / (to.tick - from.tick);
  position.lerpVectors(from.position, to.position, share);
  turn.slerpQuaternions(from.turn, to.turn, share);
}
