// @file Poses a complex biota's skeleton (renderBiotaRig): each bone follows its parent, then its own turn; limbs with a goal bend until their tip is there (feet stay on the ground, a hand goes to what it grabs, a neck takes its mouth to the food), stretching when that is allowed and needed.
import * as THREE from 'three';
import type { RenderBiotaRig, RenderBiotaRigBone, RenderBiotaRigLimb } from './renderBiotaRig';

const UP = new THREE.Vector3(0, 1, 0);
/** Passes of the solver: chains start near their goal, a few are enough. */
const PASSES = 8;
/** A chain reaches this share of its length before it stretches (a single link cannot bend: all of it); the longer it gets the thinner, but not under this. */
const REACH = 0.96;
const THIN = 0.5;
const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const [q, facing] = [new THREE.Quaternion(), new THREE.Quaternion()];

/** Back to rest, before a frame's motions are added. */
export function renderBiotaPose_reset(rig: RenderBiotaRig): void {
  rig.yaw = 0;
  rig.reach = null;
  for (const bone of rig.bones) {
    bone.turn.set(0, 0, 0);
    bone.shift.set(0, 0, 0);
    bone.grow.set(1, 1, 1);
    bone.stretch = 1;
    if (bone.kind === 'food' || bone.kind === 'tool') bone.grow.set(0, 0, 0);
  }
  for (const limb of rig.limbs) {
    limb.pull = limb.level = limb.yaw = limb.arch = 0;
    limb.stretches = false;
  }
}

/** Where every bone is, from the turns, moves and goals set on the rig. `aim` is asked for a limb's goal once its body is in place (it knows the shoulder then). */
export function renderBiotaPose_solve(rig: RenderBiotaRig, aim: (limb: RenderBiotaRigLimb, root: THREE.Vector3, tip: THREE.Vector3) => void = () => {}): void {
  const solved = new Map<number, THREE.Quaternion>();
  rig.bones.forEach((bone, i) => {
    const parent = rig.bones[bone.parent];
    if (parent) renderBiotaPose_longer(parent, bone.pos.copy(bone.at).sub(parent.at)).applyQuaternion(parent.quat).add(parent.pos).add(bone.shift);
    else bone.pos.copy(bone.at).add(bone.shift);
    const limb = rig.limbs[bone.limb];
    if (limb && bone.kind === 'limb' && bone.link === 0) renderBiotaPose_limb(rig, limb, bone.pos, parent.quat, aim, solved);
    if (rig.reach && rig.reach.chain[0] === i) renderBiotaPose_neck(rig, bone.pos, parent.quat, solved);
    const own = solved.get(i);
    if (own) return void bone.quat.copy(own);
    renderBiotaPose_turn(bone.turn, bone.quat);
    if (parent) bone.quat.premultiply(parent.quat);
    else bone.quat.premultiply(q.setFromAxisAngle(UP, rig.yaw));
    if (bone.kind === 'foot' && limb.level > 0) bone.quat.slerp(facing.setFromAxisAngle(UP, limb.yaw), limb.level);
  });
}

function renderBiotaPose_turn(turn: THREE.Vector3, out: THREE.Quaternion): void {
  const angle = turn.length();
  if (angle < 1e-6) out.identity();
  else out.setFromAxisAngle(a.copy(turn).divideScalar(angle), angle);
}

/** What stretching does to a point of a bone (from its joint, at rest): longer along it, thinner across. */
function renderBiotaPose_longer(bone: RenderBiotaRigBone, v: THREE.Vector3): THREE.Vector3 {
  if (bone.stretch === 1) return v;
  const thin = renderBiotaPose_thin(bone.stretch);
  return v.multiplyScalar(thin).addScaledVector(bone.along, (v.dot(bone.along) / thin) * (bone.stretch - thin));
}

function renderBiotaPose_thin(stretch: number): number {
  return Math.max(THIN, 1 / Math.sqrt(stretch));
}

/** The same as a matrix, for what is drawn on the bone. */
export function renderBiotaPose_stretching(bone: RenderBiotaRigBone, out: THREE.Matrix4): THREE.Matrix4 {
  const thin = renderBiotaPose_thin(bone.stretch);
  const { x, y, z } = bone.along;
  const k = bone.stretch - thin;
  return out.set(thin + k * x * x, k * x * y, k * x * z, 0, k * x * y, thin + k * y * y, k * y * z, 0, k * x * z, k * y * z, thin + k * z * z, 0, 0, 0, 0, 1);
}

/** A chain of links from `root`: first as their own turns take them; `ask` then says where its tip should be, how much, and whether it may stretch. */
function renderBiotaPose_chain(rig: RenderBiotaRig, bones: number[], rest: THREE.Vector3[], root: THREE.Vector3, body: THREE.Quaternion, solved: Map<number, THREE.Quaternion>, ask: (tip: THREE.Vector3) => { goal: THREE.Vector3; pull: number; stretches: boolean; arch: number }): void {
  const n = bones.length;
  const points = [root.clone()];
  const quats: THREE.Quaternion[] = [];
  const lengths: number[] = [];
  for (let k = 0; k < n; k++) {
    const quat = new THREE.Quaternion();
    renderBiotaPose_turn(rig.bones[bones[k]].turn, quat);
    quats.push(quat.premultiply(k ? quats[k - 1] : body));
    b.copy(rest[k + 1]).sub(rest[k]);
    lengths.push(Math.max(1e-6, b.length()));
    points.push(points[k].clone().add(b.applyQuaternion(quat)));
  }
  const { goal: wanted, pull, stretches, arch } = ask(points[n]);
  if (pull > 0) {
    const goal = c.copy(points[n]).lerp(wanted, Math.min(1, pull)).clone();
    const longer = stretches ? Math.max(1, goal.distanceTo(root) / ((n > 1 ? REACH : 1) * lengths.reduce((sum, l) => sum + l, 0))) : 1;
    if (longer > 1) {
      for (let k = 0; k < n; k++) {
        lengths[k] *= longer;
        rig.bones[bones[k]].stretch = longer;
      }
      for (let k = 1; k <= n; k++) points[k].sub(root).multiplyScalar(longer).add(root);
    }
    if (arch > 0) {
      for (let k = 1; k < n; k++) {
        const over = THREE.MathUtils.lerp(root.y, goal.y, k / n) + arch * goal.distanceTo(root) * Math.sin((Math.PI * k) / n);
        points[k].y += Math.max(0, over - points[k].y) * Math.min(1, pull);
      }
    }
    for (let pass = 0; pass < PASSES; pass++) {
      points[n].copy(goal);
      for (let k = n - 1; k > 0; k--) points[k].copy(b.copy(points[k]).sub(points[k + 1]).setLength(lengths[k]).add(points[k + 1]));
      for (let k = 1; k <= n; k++) points[k].copy(b.copy(points[k]).sub(points[k - 1]).setLength(lengths[k - 1]).add(points[k - 1]));
      if (points[n].distanceToSquared(goal) < 1e-8) break;
    }
    // Each link turns the least it can from where its own turn had it.
    for (let k = 0; k < n; k++) {
      b.copy(rest[k + 1]).sub(rest[k]).normalize().applyQuaternion(quats[k]);
      quats[k].premultiply(q.setFromUnitVectors(b, c.copy(points[k + 1]).sub(points[k]).normalize()));
    }
  }
  bones.forEach((bone, k) => solved.set(bone, quats[k]));
}

function renderBiotaPose_limb(rig: RenderBiotaRig, limb: RenderBiotaRigLimb, root: THREE.Vector3, body: THREE.Quaternion, aim: (limb: RenderBiotaRigLimb, root: THREE.Vector3, tip: THREE.Vector3) => void, solved: Map<number, THREE.Quaternion>): void {
  renderBiotaPose_chain(rig, limb.bones, limb.points, root, body, solved, (tip) => {
    aim(limb, root, tip);
    return limb;
  });
}

/** The spine links between the body and a mouth that goes for its food. */
function renderBiotaPose_neck(rig: RenderBiotaRig, root: THREE.Vector3, body: THREE.Quaternion, solved: Map<number, THREE.Quaternion>): void {
  const { chain, tip, goal, pull } = rig.reach as NonNullable<RenderBiotaRig['reach']>;
  const rest = [...chain.map((id) => rig.bones[id].at), tip];
  chain.forEach((id, k) => rig.bones[id].along.copy(rest[k + 1]).sub(rest[k]).normalize());
  renderBiotaPose_chain(rig, chain, rest, root, body, solved, () => ({ goal, pull, stretches: true, arch: 0 }));
}
