// @file The working limbs of a complex biota that uses tools: they carry, strike by turns, reach for a thing on the floor (stretching if it lies farther than they are long) and throw.
import * as THREE from 'three';
import type { RenderBiotaMotionClockFrame } from './renderBiotaMotionClock';
import { renderBiotaMotionClock_blow, renderBiotaMotionClock_ease, renderBiotaMotionClock_grab, renderBiotaMotionClock_throw } from './renderBiotaMotionClock';
import type { RenderBiotaRig, RenderBiotaRigLimb } from './renderBiotaRig';

const UP = new THREE.Vector3(0, 1, 0);
const [spot, away] = [new THREE.Vector3(), new THREE.Vector3()];

/** Where the tip of working limb `index` goes this frame, from its shoulder `root`. */
export function renderBiotaMotionHands_aim(rig: RenderBiotaRig, m: RenderBiotaMotionClockFrame, index: number, limb: RenderBiotaRigLimb, root: THREE.Vector3, tip: THREE.Vector3): void {
  const thing = m.things[index];
  const hand = rig.hands[index];
  const t = m.since['use tool'];
  const works = m.weight['use tool'] * renderBiotaMotionClock_ease(t, 0, 0.4) * (1 - renderBiotaMotionClock_ease(t, 4.2, 4.6));
  const grab = renderBiotaMotionClock_grab(m.since.grab, index).out * m.weight.grab;
  const fling = renderBiotaMotionClock_throw(m.since.throw, index);
  const [back, ahead] = [fling.back * m.weight.throw, fling.ahead * m.weight.throw];
  limb.pull = Math.max(thing.carry, works, grab, back, ahead);
  if (limb.pull === 0) return;
  limb.stretches = grab > 0;
  // In front of it, a little to the hand's own side; what is rooted works where its arm points.
  const rooted = rig.plan.locomotion === 'rooted';
  // The fatter the body for its arm, the more to the side: the work must not end up inside it.
  const beside = 0.35 + (0.6 * (rig.plan.values['spine.girth'] / 100)) / Math.max(0.05, rig.plan.values[`${'ABCD'[limb.set]}.length`] / 100);
  const front = (rooted ? limb.heading.clone() : new THREE.Vector3((limb.side || 1) * beside, 0, 1).normalize()).applyAxisAngle(UP, rooted ? m.yaw : rig.yaw);
  const blow = renderBiotaMotionClock_blow(t, index, rig.hands.length) * works;
  let [far, high] = blow < 0 ? [0.72 + 0.25 * blow, -0.08 - 0.75 * blow] : [0.72 + 0.06 * blow, -0.08 - 0.45 * blow];
  // A throw: up and back over the shoulder, then all the way out in front.
  far += (-0.3 - far) * back + (0.94 - far) * ahead;
  high += (0.78 - high) * back + (0.3 - high) * ahead;
  limb.goal.copy(root).addScaledVector(front, far * limb.length).addScaledVector(UP, high * limb.length);
  // Out of the body, whichever link is in the way.
  for (const bone of rig.bones) {
    if (bone.kind !== 'spine') continue;
    away.copy(limb.goal).sub(spot.copy(bone.middle).sub(bone.at).applyQuaternion(bone.quat).add(bone.pos));
    const missing = bone.r + hand.r - away.length();
    if (missing > 0) limb.goal.addScaledVector(away.normalize(), missing);
  }
  limb.goal.y = Math.max(Math.min(hand.r * 1.2, tip.y), limb.goal.y);
  if (grab === 0) return;
  // The thing's middle is a little past the tip: the tip stops short, coming from above.
  away.copy(root).sub(thing.from).setY(0);
  away.setLength(Math.min(1, away.length())).multiplyScalar(0.7).add(UP).normalize();
  limb.goal.lerp(spot.copy(thing.from).addScaledVector(away, hand.gap), grab);
}

/** The body's part: it looks at what it does, leans into a throw, and each blow shakes it. */
export function renderBiotaMotionHands_body(rig: RenderBiotaRig, m: RenderBiotaMotionClockFrame): void {
  if (!rig.hands.length) return;
  const root = rig.bones[0];
  const moves = rig.plan.locomotion !== 'rooted';
  let [turn, nod, lean] = [0, 0, 0];
  m.things.forEach((thing, i) => {
    const { side } = rig.limbs[rig.hands[i].limb];
    const blow = renderBiotaMotionClock_blow(m.since['use tool'], i, m.things.length) * m.weight['use tool'];
    const grab = renderBiotaMotionClock_grab(m.since.grab, i).out * m.weight.grab;
    const fling = renderBiotaMotionClock_throw(m.since.throw, i);
    const where = Math.atan2(thing.from.x - root.at.x, thing.from.z - root.at.z) - rig.yaw;
    turn += Math.abs(blow) * side * 0.2 + grab * THREE.MathUtils.clamp(where, -0.7, 0.7);
    nod += Math.abs(blow) * 0.2 + grab * 0.35;
    lean += Math.max(0, blow) * 0.05 + grab * 0.1 + (fling.ahead * 0.14 - fling.back * 0.12) * m.weight.throw;
  });
  for (const bone of rig.bones) if (bone.way < 0) bone.turn.addScaledVector(bone.s, Math.min(0.5, nod) * bone.share).addScaledVector(UP, THREE.MathUtils.clamp(turn, -0.8, 0.8) * bone.share);
  if (moves) root.turn.addScaledVector(root.s, lean);
}
