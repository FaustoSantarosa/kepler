// @file How a complex biota's limbs move, each by what it is: legs step (their feet stay where they stand while the body goes on), wings beat, tentacles pulse, branches sway in the wind, arms swing. Limbs that hold things are renderBiotaMotionHands'.
import * as THREE from 'three';
import type { RenderBiotaMotionClockFrame } from './renderBiotaMotionClock';
import { renderBiotaMotionClock_ease, renderBiotaMotionClock_FLAPS, renderBiotaMotionClock_STEPS } from './renderBiotaMotionClock';
import { renderBiotaMotionEat_aim } from './renderBiotaMotionEat';
import { renderBiotaMotionHands_aim } from './renderBiotaMotionHands';
import type { RenderBiotaRig, RenderBiotaRigLimb } from './renderBiotaRig';

const UP = new THREE.Vector3(0, 1, 0);
const TAU = Math.PI * 2;
/** Share of a step its foot is on the ground; length and height of a step, in leg heights; how far a foot turns a step (radians). */
const STEP = { ground: 0.6, length: 0.6, height: 0.24, turn: 0.45 };
const axis = new THREE.Vector3();

/** Turns of the links of every limb that is not led by its tip. */
export function renderBiotaMotionLimbs_turns(rig: RenderBiotaRig, m: RenderBiotaMotionClockFrame): void {
  const t = m.clock;
  const { idle, move } = m.weight;
  const swims = rig.plan.contact === 'nothing' && rig.plan.values['tail.links'] > 1;
  for (const limb of rig.limbs) {
    // Turning about it takes the limb up.
    axis.crossVectors(limb.heading, UP).normalize();
    const own = limb.phase * TAU;
    limb.bones.forEach((id, k) => {
      const { turn } = rig.bones[id];
      const n = limb.bones.length;
      if (limb.role === 'branch') {
        turn.addScaledVector(axis, (Math.sin(t * 1.3 + own + limb.place * 3 - k * 0.6) * 0.1 * idle) / Math.sqrt(n));
        turn.y += (Math.sin(t * 0.9 + own * 2 - k * 0.5) * 0.07 * idle) / Math.sqrt(n);
      } else if (limb.role === 'feeder') {
        // It feels about over the ground.
        turn.y += (Math.sin(t * 1.2 + own - k * 0.7) * 0.5 * idle) / n;
        if (k === n - 1) turn.addScaledVector(axis, Math.max(0, Math.sin(t * 1.7 + own)) * 0.35 * idle);
      } else if (limb.role === 'wing') {
        const beat = t * TAU * renderBiotaMotionClock_FLAPS;
        const reach = limb.side === 0 || limb.place > 1 ? 0 : swims ? 0.18 : 0.62;
        turn.addScaledVector(axis, (Math.sin(t * 1.6) * 0.05 * idle) / n + Math.sin(beat - k * 0.8) * (k ? 0.4 : 1) * reach * move);
        // Fins in the middle steer.
        if (limb.side === 0) turn.y += (Math.sin(t * 2 - k) * 0.1 * Math.max(idle * 0.5, move)) / n;
      } else if (limb.role === 'tentacle') {
        turn.addScaledVector(axis, (Math.sin(t * 1.5 + own - k * 0.8) * 0.45 * idle * (1 - 0.6 * move)) / n);
        turn.y += (Math.sin(t * 1.1 + own * 1.7 - k * 0.6) * 0.3 * idle) / n;
        // All together: open wide, then shut behind.
        turn.addScaledVector(axis, ((Math.sin(t * TAU * 0.6 - k * 0.5) * 1.3) / n) * move);
      } else if (limb.role === 'arm') {
        turn.addScaledVector(axis, (Math.sin(t * 1.7 + own) * 0.07 * idle) / n);
        turn.x += (Math.sin((t * renderBiotaMotionClock_STEPS + limb.phase) * TAU) * 0.5 * move) / n;
      } else {
        // Legs off the ground: tucked back.
        if (k === 0) turn.x += 0.75 * m.rise;
        else if (m.rise) turn.x += 0.35 * m.rise;
      }
    });
  }
  // Fingers close on what they hold; the rest open and close a little.
  for (const bone of rig.bones) {
    if (bone.kind !== 'sub') continue;
    const limb = rig.limbs[bone.limb];
    const sway = limb.role === 'branch' ? 0.1 : 0.06;
    bone.turn.addScaledVector(bone.f, Math.sin(m.clock * 1.8 + bone.link + limb.phase * TAU) * sway * idle);
    if (m.things.some((thing) => thing.held && rig.hands[thing.hand].limb === bone.limb)) continue;
    bone.turn.addScaledVector(bone.s, Math.sin(m.clock * 1.4 + bone.link * 1.3 + limb.phase * TAU) * sway * idle);
  }
}

/** Where the tips of legs, of working limbs and of roots that eat go; asked once their shoulder is in place. */
export function renderBiotaMotionLimbs_aim(rig: RenderBiotaRig, m: RenderBiotaMotionClockFrame): (limb: RenderBiotaRigLimb, root: THREE.Vector3, tip: THREE.Vector3) => void {
  return (limb, root, tip) => {
    if (limb.role === 'leg') renderBiotaMotionLimbs_step(rig, m, limb);
    const hand = rig.hands.findIndex((h) => rig.limbs[h.limb] === limb);
    if (hand >= 0) renderBiotaMotionHands_aim(rig, m, hand, limb, root, tip);
    renderBiotaMotionEat_aim(rig, m, limb);
  };
}

function renderBiotaMotionLimbs_step(rig: RenderBiotaRig, m: RenderBiotaMotionClockFrame, limb: RenderBiotaRigLimb): void {
  const rest = limb.points[limb.points.length - 1];
  const high = Math.max(0.05 * limb.length, limb.points[0].y - rest.y);
  const u = (((m.clock * renderBiotaMotionClock_STEPS + limb.phase) % 1) + 1) % 1;
  const back = u < STEP.ground;
  const swing = back ? 0 : (u - STEP.ground) / (1 - STEP.ground);
  /** 0.5 = as far ahead as it steps … -0.5 = as far behind. */
  const along = back ? 0.5 - u / STEP.ground : renderBiotaMotionClock_ease(swing, 0, 1) - 0.5;
  const walk = rig.plan.locomotion === 'terrestrial' ? m.weight.move : 0;
  const spin = Math.min(1, Math.abs(m.spin) * 1.6);
  const pivot = rig.bones[0].at;
  limb.yaw = rig.yaw + along * STEP.turn * Math.sign(m.spin) * spin;
  limb.goal.copy(rest).sub(pivot);
  limb.goal.z += along * STEP.length * high * walk;
  limb.goal.applyAxisAngle(UP, limb.yaw).add(pivot);
  limb.goal.y = rest.y + Math.sin(swing * Math.PI) * STEP.height * high * Math.max(walk, spin);
  limb.pull = limb.level = 1 - m.rise;
}
