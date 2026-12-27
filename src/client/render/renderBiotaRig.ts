// @file A complex biota's skeleton: one bone per spine link, limb link, sub-limb, foot, sensor and opening, plus the things that come and go (food, tools); which limb does what (leg, wing, tentacle, branch, arm). renderBiotaPose moves it, renderBiotaMotion says how.
//
// At rest no bone is turned: a bone is a point (`at`) its solids turn about, and turns are given in the creature's own
// axes. Spines hang from their middle (what moves) or from the ground (what is rooted), so heads and tails swing freely.
import * as THREE from 'three';
import type { RenderBiotaSpineLine, RenderBiotaSpineLink, RenderBiotaSpinePlan } from './renderBiotaSpine';

export type RenderBiotaRigKind = 'spine' | 'limb' | 'sub' | 'foot' | 'eye' | 'ear' | 'feeler' | 'mouth' | 'vent' | 'food' | 'tool';
export type RenderBiotaRigRole = 'leg' | 'wing' | 'tentacle' | 'branch' | 'arm' | 'feeder';

export interface RenderBiotaRigBone {
  kind: RenderBiotaRigKind;
  /** Before it in the list; -1 = the first one. */
  parent: number;
  at: THREE.Vector3;
  /** Which way is up / down for it: sideways axis of its spine link. */
  s: THREE.Vector3;
  f: THREE.Vector3;
  /** Spine: 0 mouth … 1 anus … 2 tail's end; -1 toward the mouth from the first bone, 1 toward the anus; its share of that side. */
  place: number;
  way: number;
  share: number;
  /** Spine: its link's middle at rest and its half width. */
  middle: THREE.Vector3;
  r: number;
  /** Its limb, -1 = none, and which link of it. */
  limb: number;
  link: number;
  phase: number;
  // The pose, set anew each frame: a turn (axis × radians), a size and a move.
  turn: THREE.Vector3;
  grow: THREE.Vector3;
  shift: THREE.Vector3;
  /** Longer than at rest (1 = as it is) along `along`, its own way at rest: links that reach for something. */
  stretch: number;
  along: THREE.Vector3;
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
}

export interface RenderBiotaRigLimb {
  role: RenderBiotaRigRole;
  /** Its limb set, 0..3; -1 = a feeding root (renderBiotaOpenings). */
  set: number;
  bones: number[];
  /** Joints at rest, tip included. */
  points: THREE.Vector3[];
  length: number;
  /** Level direction it leaves the body in, and 1 right, -1 left, 0 middle. */
  heading: THREE.Vector3;
  side: number;
  /** Place on the spine, and when it steps (0..1). */
  place: number;
  phase: number;
  /** Where its tip should be this frame and how much (0 = where its links take it). */
  goal: THREE.Vector3;
  pull: number;
  /** It may stretch to get there. */
  stretches: boolean;
  /** How high it arches on its way there (share of the way), so a root comes out of the ground. */
  arch: number;
  /** How level its foot stays (0..1), and the way the foot faces. */
  level: number;
  yaw: number;
}

/** An opening: its bone, the thing that goes in (-1 = none), where, which way it faces, how big what goes through is, and the spine links that bend toward its food (none: a limb's tip, or it cannot move). */
export interface RenderBiotaRigOpening {
  bone: number;
  thing: number;
  at: THREE.Vector3;
  out: THREE.Vector3;
  r: number;
  chain: number[];
}

/** A limb it works with, and the thing made for it: its bone, half width, and how far its middle is from the limb's tip. */
export interface RenderBiotaRigHand {
  limb: number;
  bone: number;
  r: number;
  gap: number;
}

export interface RenderBiotaRig {
  plan: RenderBiotaSpinePlan;
  bones: RenderBiotaRigBone[];
  limbs: RenderBiotaRigLimb[];
  mouths: RenderBiotaRigOpening[];
  vents: RenderBiotaRigOpening[];
  hands: RenderBiotaRigHand[];
  /** A mouth going for its food this frame. */
  reach: { chain: number[]; tip: THREE.Vector3; goal: THREE.Vector3; pull: number } | null;
  links: Map<RenderBiotaSpineLink, number>;
  /** Which way the whole creature faces (radians, about up). */
  yaw: number;
}

export function renderBiotaRig_start(plan: RenderBiotaSpinePlan, lines: RenderBiotaSpineLine[]): RenderBiotaRig {
  const rig: RenderBiotaRig = { plan, bones: [], limbs: [], mouths: [], vents: [], hands: [], reach: null, links: new Map(), yaw: 0 };
  const v = plan.values;
  const n = lines.length;
  lines.forEach((line, i) => {
    const last = plan.spines[i] - 1;
    const first = renderBiotaRig_first(plan, last);
    const renderBiotaRig_put = (j: number): void => {
      const link = line.links[j];
      if (rig.links.has(link)) return;
      const way = Math.sign(j - first);
      const at = way ? (way < 0 ? link.b : link.a) : plan.locomotion === 'rooted' ? (v['axis.pitch'] < 0 ? link.a : link.b) : link.a.clone().lerp(link.b, 0.5);
      const bone = renderBiotaRig_bone(rig, 'spine', way ? (rig.links.get(line.links[j - way]) as number) : -1, at, link);
      rig.links.set(link, bone);
      Object.assign(rig.bones[bone], { way, place: j <= last ? j / last : 1 + (j - last) / (line.links.length - 1 - last), share: way ? 1 / (way < 0 ? first : line.links.length - 1 - first) : 0, phase: n > 1 ? i / n : 0, middle: link.a.clone().lerp(link.b, 0.5), r: Math.max(link.ra, link.rb) });
    };
    renderBiotaRig_put(first);
    for (let j = first - 1; j >= 0; j--) renderBiotaRig_put(j);
    for (let j = first + 1; j < line.links.length; j++) renderBiotaRig_put(j);
    for (const link of line.snout) rig.links.set(link, rig.links.get(line.links[0]) as number);
  });
  return rig;
}

/** The link the others hang from: on the ground when rooted, else the middle of the body, among the links all spines share. */
function renderBiotaRig_first(plan: RenderBiotaSpinePlan, last: number): number {
  const one = plan.spines.length === 1;
  const [from, to] = one ? [0, last] : plan.manyMouths ? [last - plan.shared + 1, last] : [0, plan.shared - 1];
  const wanted = plan.locomotion === 'rooted' ? (plan.values['axis.pitch'] < 0 ? 0 : last) : one ? Math.ceil((Math.min(plan.values['neck.links'], last - 1) + 1 + last) / 2) : Math.round((from + to) / 2);
  return Math.max(from, Math.min(to, wanted));
}

export function renderBiotaRig_bone(rig: RenderBiotaRig, kind: RenderBiotaRigKind, parent: number, at: THREE.Vector3, link: { s: THREE.Vector3; f: THREE.Vector3 } | null, limb = -1, order = 0): number {
  rig.bones.push({
    kind, parent, at: at.clone(), s: link ? link.s.clone() : new THREE.Vector3(1, 0, 0), f: link ? link.f.clone() : new THREE.Vector3(0, 0, 1), place: rig.bones[parent]?.place ?? 0, way: 0, share: 0, middle: at.clone(), r: 0, limb, link: order,
    phase: rig.bones[parent]?.phase ?? 0, turn: new THREE.Vector3(), grow: new THREE.Vector3(1, 1, 1), shift: new THREE.Vector3(), stretch: 1, along: new THREE.Vector3(0, 1, 0), pos: at.clone(), quat: new THREE.Quaternion(),
  });
  return rig.bones.length - 1;
}

/** A limb's bones, one per link. `set`: its limb set; `row`, `index`: where it is in it; `count`: how many around the link. */
export function renderBiotaRig_limb(rig: RenderBiotaRig, points: THREE.Vector3[], link: RenderBiotaSpineLink, radial: THREE.Vector3, set: string, row: number, index: number, count: number): number {
  const v = rig.plan.values;
  const id = rig.limbs.length;
  const spine = rig.links.get(link) as number;
  const bones: number[] = [];
  for (let k = 0; k + 1 < points.length; k++) bones.push(renderBiotaRig_bone(rig, 'limb', k ? bones[k - 1] : spine, points[k], link, id, k));
  bones.forEach((bone, k) => rig.bones[bone].along.copy(points[k + 1]).sub(points[k]).normalize());
  const heading = new THREE.Vector3(radial.x, 0, radial.z);
  if (heading.lengthSq() < 0.01) heading.set(0, 0, 1);
  const paired = v[`${set}.symmetry`] === 0;
  const role: RenderBiotaRigRole = v[`${set}.stands`] === 1 && rig.plan.contact === 'limbs' ? 'leg' : rig.plan.locomotion === 'rooted' ? 'branch' : v[`${set}.flat`] <= 40 ? 'wing' : v[`${set}.links`] >= 4 ? 'tentacle' : 'arm';
  let length = 0;
  for (let k = 1; k < points.length; k++) length += points[k].distanceTo(points[k - 1]);
  rig.limbs.push({
    role, set: 'ABCD'.indexOf(set), bones, points: points.map((p) => p.clone()), length, heading: heading.normalize(), side: Math.abs(radial.x) < 0.1 ? 0 : Math.sign(radial.x), place: rig.bones[spine].place,
    // Opposite legs of a pair, and pairs one after the other, step in turns; legs around a body every other one.
    phase: (paired ? (index % 2) * 0.5 + row * 0.5 + Math.floor(index / 2) * 0.25 : count % 2 ? (index * 2) / count : index * 0.5) % 1, goal: new THREE.Vector3(), pull: 0, stretches: false, arch: 0, level: 0, yaw: 0,
  });
  return id;
}

/** After the creature got its size: the skeleton too. */
export function renderBiotaRig_scale(rig: RenderBiotaRig, lift: number, scale: number): void {
  const renderBiotaRig_move = (p: THREE.Vector3): void => {
    p.y += lift;
    p.multiplyScalar(scale);
  };
  for (const bone of rig.bones) {
    renderBiotaRig_move(bone.at);
    renderBiotaRig_move(bone.middle);
    bone.r *= scale;
  }
  for (const limb of rig.limbs) {
    limb.points.forEach(renderBiotaRig_move);
    limb.length *= scale;
  }
  for (const opening of [...rig.mouths, ...rig.vents]) {
    renderBiotaRig_move(opening.at);
    opening.r *= scale;
  }
  for (const hand of rig.hands) {
    hand.r *= scale;
    hand.gap *= scale;
  }
}
