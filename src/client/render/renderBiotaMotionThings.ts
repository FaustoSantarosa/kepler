// @file The cubes of a complex biota that uses tools, one per working limb: in the hand, or on their own. There is no motion for dropping: what is not held falls to the floor. Grabbing and throwing are timed by renderBiotaMotionClock, the arms are renderBiotaMotionHands'.
import * as THREE from 'three';
import { renderBiotaFall_new, renderBiotaFall_step, renderBiotaFall_throw } from './renderBiotaFall';
import type { RenderBiotaMotionClockFrame, RenderBiotaMotionClockName, RenderBiotaMotionClockThing } from './renderBiotaMotionClock';
import { renderBiotaMotionClock_grab, renderBiotaMotionClock_throw } from './renderBiotaMotionClock';
import type { RenderBiotaRig, RenderBiotaRigHand } from './renderBiotaRig';

const UP = new THREE.Vector3(0, 1, 0);
/** How far out in its sensor range each thing lies: some within the arm's reach, some so far that the arm must stretch. */
const FAR = [0.7, 0.5, 0.9, 0.6];
/** Seconds for a thing to appear, to settle in the hand, and for the arm to take its weight. */
const [APPEARS, SETTLES, CARRIES] = [0.25, 0.18, 0.35];

export function renderBiotaMotionThings_create(rig: RenderBiotaRig): RenderBiotaMotionClockThing[] {
  const sides: Record<string, number> = {};
  return rig.hands.map((hand, i) => {
    const { side } = rig.limbs[hand.limb];
    const spot = renderBiotaMotionThings_spot(rig, hand, i, (sides[side] = (sides[side] ?? -1) + 1));
    const fall = renderBiotaFall_new(spot, new THREE.Quaternion().setFromUnitVectors(rig.bones[hand.bone].along, UP));
    return { hand: i, held: false, done: false, grip: 0, carry: 0, shown: 1, fall, from: spot.clone(), spot };
  });
}

/** A place on the floor in its sensor range, on the hand's own side and clear of its body. */
function renderBiotaMotionThings_spot(rig: RenderBiotaRig, hand: RenderBiotaRigHand, i: number, nth: number): THREE.Vector3 {
  const limb = rig.limbs[hand.limb];
  const angle = limb.side ? limb.side * (0.4 + 0.5 * nth) : 0.45 * (nth % 2 ? 1 : -1) * Math.ceil(nth / 2);
  const way = rig.plan.locomotion === 'rooted' ? limb.heading.clone().applyAxisAngle(UP, 0.15 * nth) : new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
  const range = rig.plan.range / 100;
  const middle = rig.bones[0].at.clone().setY(hand.r);
  for (let far = FAR[i % FAR.length]; ; far += 0.04) {
    const spot = middle.clone().addScaledVector(way, far * range);
    if (far >= 1 || !rig.bones.some((b) => b.kind === 'spine' && Math.hypot(b.middle.x - spot.x, b.middle.z - spot.z) < b.r + 2 * hand.r)) return spot;
  }
}

function renderBiotaMotionThings_take(thing: RenderBiotaMotionClockThing): void {
  if (thing.held) return;
  Object.assign(thing, { held: true, grip: 1, shown: 0 });
}

function renderBiotaMotionThings_put(thing: RenderBiotaMotionClockThing): void {
  Object.assign(thing, { held: false, shown: 0 });
  thing.fall.at.copy(thing.spot);
  thing.fall.quat.copy(thing.fall.flat);
  thing.fall.velocity.set(0, 0, 0);
}

/** A round of a motion starts, or it is told to hold its things or not (`holds`): what works with things has them, what grabs finds them on the floor, else it holds them or lets go. */
export function renderBiotaMotionThings_start(rig: RenderBiotaRig, m: RenderBiotaMotionClockFrame, name: RenderBiotaMotionClockName | '', holds: boolean): void {
  const middle = rig.bones[0].at;
  for (const thing of m.things) {
    thing.done = false;
    if (name === 'grab') {
      const { at } = thing.fall;
      if (thing.held || Math.hypot(at.x - middle.x, at.z - middle.z) > rig.plan.range / 100) renderBiotaMotionThings_put(thing);
    } else if (holds || name === 'use tool' || name === 'throw') renderBiotaMotionThings_take(thing);
    else thing.held = false;
  }
}

/** Before the pose: hands that have reached theirs hold it, hands that have flung theirs let go. */
export function renderBiotaMotionThings_act(m: RenderBiotaMotionClockFrame, name: string, dt: number): void {
  for (const thing of m.things) {
    if (!thing.done && !thing.held) thing.from.copy(thing.fall.at);
    if (name === 'grab' && !thing.done && renderBiotaMotionClock_grab(m.since.grab, thing.hand).has) Object.assign(thing, { held: true, done: true, grip: 0 });
    if (name === 'throw' && !thing.done && renderBiotaMotionClock_throw(m.since.throw, thing.hand).gone) {
      Object.assign(thing, { held: false, done: true });
      renderBiotaFall_throw(thing.fall, thing.spot, 0.45 + 0.12 * thing.spot.distanceTo(thing.fall.at));
      thing.fall.spin.set(5, 2, 3);
    }
    thing.grip = thing.held ? Math.min(1, thing.grip + dt / SETTLES) : 0;
    thing.carry += THREE.MathUtils.clamp((thing.held ? 1 : 0) - thing.carry, -dt / CARRIES, dt / CARRIES);
    thing.shown = Math.min(1, thing.shown + dt / APPEARS);
  }
}

/** After the pose: each thing is in its hand, or goes on falling. */
export function renderBiotaMotionThings_place(rig: RenderBiotaRig, m: RenderBiotaMotionClockFrame, dt: number): void {
  for (const thing of m.things) {
    const hand = rig.hands[thing.hand];
    const bone = rig.bones[hand.bone];
    const { fall } = thing;
    if (thing.held) {
      // From where it lay into the hand; let go, it starts from there.
      const grip = thing.grip < 1 ? thing.grip : 1;
      bone.pos.lerpVectors(fall.at, bone.pos, grip);
      bone.quat.copy(fall.quat.clone().slerp(bone.quat, grip));
      if (grip === 1) {
        fall.at.copy(bone.pos);
        fall.quat.copy(bone.quat);
        fall.velocity.set(0, -0.001, 0);
        fall.spin.set(0, 0, 0);
      }
    } else {
      renderBiotaFall_step(fall, dt, hand.r);
      bone.pos.copy(fall.at);
      bone.quat.copy(fall.quat);
    }
    bone.grow.setScalar(thing.shown);
  }
}
