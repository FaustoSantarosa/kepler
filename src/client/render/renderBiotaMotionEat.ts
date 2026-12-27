// @file How a complex biota eats: it goes for one bite somewhere in its sensor range. The body moves toward it as far as it can, the neck bends and stretches the rest of the way until the mouth has it; then it comes back, chews, and the food goes down as a bulge.
//
// Several mouths take turns. Plants that take in by their limb tips reach with the limb; a mouth that cannot move at all
// (the foot of a stem) gets its food right beside it.
import * as THREE from 'three';
import type { RenderBiotaMotionClockFrame } from './renderBiotaMotionClock';
import { renderBiotaMotionClock_ease, renderBiotaMotionClock_SECONDS } from './renderBiotaMotionClock';
import type { RenderBiotaRig, RenderBiotaRigLimb, RenderBiotaRigOpening } from './renderBiotaRig';

const UP = new THREE.Vector3(0, 1, 0);
/** When it has the bite, when it chews, and chews a second. */
const [PICKS, CHEWS, CHEWED, BITE] = [1.25, 2, 4.1, 12];
/** How far out in the range (0 = beside the mouth) and to which side (radians) the bites of the rounds lie. */
const PLACES = [[0.45, 0.3], [0.9, -0.35], [0.2, 0], [0.7, 0.5], [1, 0], [0.35, -0.5]];
let round = 0;

/** A round starts: the next mouth, a new bite. */
export function renderBiotaMotionEat_start(rig: RenderBiotaRig, m: RenderBiotaMotionClockFrame): void {
  round++;
  m.food.mouth = round % rig.mouths.length;
  const mouth = rig.mouths[m.food.mouth];
  const [far, side] = PLACES[round % PLACES.length];
  const root = rig.bones[0].at;
  const way = new THREE.Vector3(mouth.out.x, 0, mouth.out.z);
  if (way.lengthSq() < 0.05) way.set(mouth.at.x - root.x, 0, mouth.at.z - root.z);
  if (way.lengthSq() < 1e-4) way.set(0, 0, 1);
  way.normalize().applyAxisAngle(UP, side);
  // From just past its lips to the edge of what it senses.
  const range = rig.plan.range / 100;
  const room = range - Math.hypot(mouth.at.x - root.x, mouth.at.z - root.z);
  const near = mouth.r * THREE.MathUtils.clamp(room / mouth.r, 1.2, 2.5);
  let most = near;
  while (Math.hypot(mouth.at.x + way.x * most - root.x, mouth.at.z + way.z * most - root.z) < range) most += range * 0.03;
  const moves = mouth.chain.length > 0 || rig.bones[mouth.bone].limb >= 0;
  m.food.at.copy(mouth.at).addScaledVector(way, moves ? near + (most - near) * far : near);
  // What floats eats what floats, a mouth that cannot move what comes to it; all others from the ground.
  m.food.at.y = !moves ? Math.max(mouth.r, mouth.at.y) : rig.plan.contact === 'nothing' ? Math.max(mouth.r, mouth.at.y * (0.55 + 0.6 * far)) : mouth.r;
}

/** How far its mouth is on the way to the bite (0..1). */
function renderBiotaMotionEat_out(m: RenderBiotaMotionClockFrame): number {
  const t = m.since.eat;
  return renderBiotaMotionClock_ease(t, 0.15, 1.1) * (1 - renderBiotaMotionClock_ease(t, 1.45, 2.1)) * m.weight.eat;
}

/** `bow`: how far it can lower its head (radians); `legs`: how high its shortest leg is. */
export function renderBiotaMotionEat_body(rig: RenderBiotaRig, m: RenderBiotaMotionClockFrame, bow: number, legs: number): void {
  const t = m.since.eat;
  const w = m.weight.eat;
  const long = renderBiotaMotionClock_SECONDS.eat;
  const mouth = rig.mouths[m.food.mouth];
  if (w === 0 || !mouth || t > long + 1) return;
  const out = renderBiotaMotionEat_out(m);
  const root = rig.bones[0];
  const gap = m.food.at.clone().sub(mouth.at);
  if (rig.plan.contact === 'limbs') {
    // Its feet stay: it leans over them.
    const level = Math.hypot(gap.x, gap.z);
    const lean = Math.min(0.35 * legs, level * 0.5) / Math.max(1e-6, level);
    root.shift.add(new THREE.Vector3(gap.x * lean, -0.2 * legs, gap.z * lean).multiplyScalar(out));
    root.turn.addScaledVector(root.s, 0.12 * out);
  } else if (rig.plan.locomotion !== 'rooted') root.shift.addScaledVector(rig.plan.contact === 'nothing' ? gap : gap.setY(0), 0.55 * out);
  const chew = t > CHEWS && t < CHEWED ? Math.max(0, Math.sin((t - CHEWS) * BITE)) * w : 0;
  // Its lips open for the bite, then chew.
  const open = 0.7 * renderBiotaMotionClock_ease(t, 0.7, 1.1) * (1 - renderBiotaMotionClock_ease(t, PICKS, PICKS + 0.15)) * w + 0.55 * chew;
  for (const id of mouth.chain) {
    const bone = rig.bones[id];
    bone.turn.addScaledVector(bone.s, bow * bone.share * out * (gap.y < 0 ? 1 : 0));
    if (bone.place === 0) bone.turn.addScaledVector(bone.s, -0.12 * chew);
  }
  if (rig.bones[mouth.bone].kind === 'mouth') rig.bones[mouth.bone].grow.multiplyScalar(1 + open);
  if (mouth.chain.length) rig.reach = { chain: mouth.chain, tip: renderBiotaMotionEat_tip(rig, mouth), goal: m.food.at, pull: out };
  // Down a feeding root: from its tip to the stem.
  const feeder = rig.limbs[rig.bones[mouth.bone].limb];
  if (feeder && t > CHEWS) feeder.bones.forEach((id, k) => rig.bones[id].grow.multiplyScalar(1 + 0.3 * w * Math.exp(-(((feeder.bones.length - k - (t - CHEWS) * 4) / 0.8) ** 2))));
  if (t > CHEWS + 0.4) renderBiotaMotionEat_bulge(rig, ((t - CHEWS - 0.4) / (long - CHEWS - 0.8)) * 0.7, 0.3 * w * (1 - renderBiotaMotionClock_ease(t, long - 0.5, long - 0.1)));
}

/** The point of its last link that goes to the bite: the mouth, or the link's end where the mouth sits close to its joint (a link must not stretch many times over to move that a little). */
export function renderBiotaMotionEat_tip(rig: RenderBiotaRig, mouth: RenderBiotaRigOpening): THREE.Vector3 {
  const last = rig.bones[mouth.chain[mouth.chain.length - 1]];
  const lips = rig.bones[mouth.thing].at;
  const end = last.middle.clone().multiplyScalar(2).sub(last.at);
  return lips.distanceTo(last.at) < 0.8 * end.distanceTo(last.at) ? end : lips;
}

/** A plant's root or branch goes for it. */
export function renderBiotaMotionEat_aim(rig: RenderBiotaRig, m: RenderBiotaMotionClockFrame, limb: RenderBiotaRigLimb): void {
  const mouth: RenderBiotaRigOpening | undefined = rig.mouths[m.food.mouth];
  if (m.weight.eat === 0 || !mouth || rig.limbs[rig.bones[mouth.bone].limb] !== limb) return;
  limb.goal.copy(m.food.at);
  limb.pull = renderBiotaMotionEat_out(m);
  limb.stretches = true;
  limb.arch = 0.14;
}

/** After the pose: the bite lies there until the mouth has it, then goes along, smaller with every bite. */
export function renderBiotaMotionEat_place(rig: RenderBiotaRig, m: RenderBiotaMotionClockFrame): void {
  const t = m.since.eat;
  const mouth = rig.mouths[m.food.mouth];
  // A mouth on a plain root or branch shows only while it eats.
  for (const other of rig.mouths) if (rig.limbs[rig.bones[other.bone].limb]?.role === 'branch') rig.bones[other.bone].grow.multiplyScalar(other === mouth ? Math.min(1, 5 * renderBiotaMotionEat_out(m)) : 0);
  if (m.weight.eat === 0 || !mouth) return;
  const food = rig.bones[mouth.thing];
  food.pos.lerpVectors(m.food.at, food.pos, renderBiotaMotionClock_ease(t, PICKS, PICKS + 0.15));
  const left = t < CHEWS ? renderBiotaMotionClock_ease(t, 0, 0.25) : Math.max(0, 1 - Math.ceil(((t - CHEWS) * BITE) / (Math.PI * 2)) / 4);
  food.grow.setScalar(left * Math.min(1, m.weight.eat * 3));
}

/** A bulge at one place of the spine (0 mouth … 1 anus). */
export function renderBiotaMotionEat_bulge(rig: RenderBiotaRig, place: number, much: number): void {
  for (const bone of rig.bones) if (bone.kind === 'spine' && bone.place <= 1) bone.grow.multiplyScalar(1 + much * Math.exp(-(((bone.place - place) / 0.16) ** 2)));
}
