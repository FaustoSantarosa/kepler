// @file Makes sure every complex biota can eat and excrete (LIFE.md §18): a mouth that could not reach its food (on the link that stands on the ground, or none at all) goes on the tip of a feeding root, a small limb of its link's own material that stretches; an anus at the foot of a stem becomes a short stub to the side, just over the ground.
import * as THREE from 'three';
import type { RenderBiotaRig, RenderBiotaRigOpening } from './renderBiotaRig';
import { renderBiotaRig_bone } from './renderBiotaRig';
import type { RenderBiotaSolid } from './renderBiotaSolid';
import type { RenderBiotaSpineLine, RenderBiotaSpineLink } from './renderBiotaSpine';

/** Index in renderBiotaSolid_GROUPS. */
const DARK = 3;
/** Under this share of its size an opening is at the foot of the stem. */
const LOW = 0.12;
/** A feeding root at rest: [how far out (share of its length), how far down from its base to its lowest (0..1)], joint by joint; its tip looks up a little. */
const ROOT: readonly (readonly [number, number])[] = [[0, 0], [0.27, 0.12], [0.54, 0.6], [0.78, 1], [1, 0.8]];
const AROUND = 12;

/** After the limbs, before the creature gets its size. */
export function renderBiotaOpenings_add(lines: RenderBiotaSpineLine[], solids: RenderBiotaSolid[], rig: RenderBiotaRig): void {
  const rooted = rig.plan.locomotion === 'rooted';
  const links = new Map([...rig.links].map(([link, bone]) => [bone, link]).reverse() as [number, RenderBiotaSpineLink][]);
  const tall = Math.max(0.01, ...solids.map((s) => Math.max(s.from.y, s.to.y)));
  const size = Math.max(tall, ...solids.map((s) => 2 * Math.max(Math.abs(s.to.x), Math.abs(s.to.z))));
  // What already grows low round the stem: new parts keep clear of it.
  const taken = rig.limbs.filter((limb) => limb.points[0].y < 0.25 * tall).map((limb) => limb.heading);
  if (!rig.mouths.length) {
    const mouth = lines[0].links[0];
    rig.mouths.push({ bone: rig.links.get(mouth) as number, thing: -1, at: mouth.a.clone(), out: mouth.f.clone(), r: 0, chain: [] });
  }
  const renderBiotaOpenings_low = (opening: RenderBiotaRigOpening): boolean => rooted && opening.at.y < LOW * size;
  for (const mouth of rig.mouths) {
    const spine = renderBiotaOpenings_spine(rig, mouth.bone);
    if (spine < 0 || (rig.bones[spine].way < 0 && !renderBiotaOpenings_low(mouth))) continue;
    renderBiotaOpenings_root(rig, solids, mouth, spine, links.get(spine) as RenderBiotaSpineLink, rooted, tall, taken);
  }
  for (const vent of rig.vents) {
    const spine = renderBiotaOpenings_spine(rig, vent.bone);
    if (spine < 0 || !renderBiotaOpenings_low(vent)) continue;
    renderBiotaOpenings_stub(rig, solids, vent, spine, links.get(spine) as RenderBiotaSpineLink, taken);
  }
}

/** The spine link an opening is on; -1 = it is on a limb. */
function renderBiotaOpenings_spine(rig: RenderBiotaRig, bone: number): number {
  let id = bone;
  while (id >= 0 && rig.bones[id].kind !== 'spine') {
    if (rig.bones[id].kind === 'limb') return -1;
    id = rig.bones[id].parent;
  }
  return id;
}

/** A level way out of the stem: away from its other stems, else the freest one, the front first. */
function renderBiotaOpenings_way(rig: RenderBiotaRig, link: RenderBiotaSpineLink, taken: THREE.Vector3[]): THREE.Vector3 {
  const middle = link.a.clone().lerp(link.b, 0.5);
  const center = rig.bones.filter((b) => b.kind === 'spine').reduce((sum, b, _i, all) => sum.addScaledVector(b.middle, 1 / all.length), new THREE.Vector3());
  const apart = middle.sub(center).setY(0);
  const free = apart.length() > Math.max(link.ra, link.rb) ? apart.normalize() : null;
  let [best, most] = [new THREE.Vector3(0, 0, 1), -Infinity];
  for (let i = 0; i < AROUND; i++) {
    const angle = 0.5 + (i / AROUND) * Math.PI * 2;
    const way = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
    const room = Math.min(1.5, ...taken.map((other) => other.angleTo(way))) + (free ? 1.5 * free.dot(way) : 0.1 * way.z);
    if (room > most) [best, most] = [way, room];
  }
  taken.push(best);
  return best;
}

/** On the side of a stem's lowest link, near the ground but clear of it by `clear`. */
function renderBiotaOpenings_side(link: RenderBiotaSpineLink, way: THREE.Vector3, clear: number): THREE.Vector3 {
  const up = link.a.y <= link.b.y;
  const [low, high, wide, narrow] = up ? [link.a, link.b, link.ra, link.rb] : [link.b, link.a, link.rb, link.ra];
  const rise = Math.max(1e-4, high.y - low.y);
  const t = THREE.MathUtils.clamp((Math.max(clear, low.y + Math.min(0.35 * rise, 2 * clear)) - low.y) / rise, 0, 0.9);
  const at = low.clone().lerp(high, t).addScaledVector(way, 0.8 * THREE.MathUtils.lerp(wide, narrow, t));
  return at.setY(Math.max(clear, at.y));
}

function renderBiotaOpenings_root(rig: RenderBiotaRig, solids: RenderBiotaSolid[], mouth: RenderBiotaRigOpening, spine: number, link: RenderBiotaSpineLink, rooted: boolean, tall: number, taken: THREE.Vector3[]): void {
  const wide = Math.max(link.ra, link.rb);
  const length = Math.max(2.2 * wide, 0.2 * tall);
  const r = Math.min(0.5 * wide, Math.max(0.26 * wide, 0.085 * length));
  let way = new THREE.Vector3(mouth.out.x, 0, mouth.out.z);
  if (rooted || way.lengthSq() < 0.05) way = renderBiotaOpenings_way(rig, link, taken);
  way.normalize();
  const base = rooted ? renderBiotaOpenings_side(link, way, 1.6 * r) : mouth.at.clone();
  if (rooted && rig.bones[mouth.bone].kind === 'mouth') renderBiotaOpenings_hide(solids, mouth.bone);
  const drop = Math.max(0, Math.min(base.y - 1.05 * r, 0.5 * length));
  const points = ROOT.map(([out, down]) => base.clone().addScaledVector(way, out * length).setY(base.y - down * drop));
  const id = rig.limbs.length;
  const bones: number[] = [];
  for (let k = 0; k + 1 < points.length; k++) {
    const bone = renderBiotaRig_bone(rig, 'limb', k ? bones[k - 1] : spine, points[k], link, id, k);
    rig.bones[bone].along.copy(points[k + 1]).sub(points[k]).normalize();
    bones.push(bone);
    const [r0, r1] = [k, k + 1].map((j) => r * (1.15 - 0.13 * j));
    solids.push({ from: points[k], to: points[k + 1], r0, r1, form: 0, color: link.color, sides: 7, bone });
  }
  const long = points.slice(1).reduce((sum, p, k) => sum + p.distanceTo(points[k]), 0);
  rig.limbs.push({ role: 'feeder', set: -1, bones, points, length: long, heading: way.clone(), side: 0, place: rig.bones[spine].place, phase: (id * 0.37) % 1, goal: new THREE.Vector3(), pull: 0, stretches: false, arch: 0, level: 0, yaw: 0 });
  renderBiotaOpenings_lips(rig, solids, mouth, id, 0.95 * r);
}

/** A mouth on the tip of limb `id`: dark lips a little wider than the tip, open where the tip points. */
export function renderBiotaOpenings_lips(rig: RenderBiotaRig, solids: RenderBiotaSolid[], mouth: RenderBiotaRigOpening, id: number, r: number): void {
  const { bones, points } = rig.limbs[id];
  const tip = points[points.length - 1];
  const last = bones[bones.length - 1];
  const out = rig.bones[last].along.clone();
  mouth.bone = renderBiotaRig_bone(rig, 'mouth', last, tip, null, id);
  mouth.at = tip.clone();
  mouth.out = out;
  mouth.r = 1.1 * r;
  solids.push({ from: tip.clone().addScaledVector(out, -0.4 * r), to: tip.clone().addScaledVector(out, 0.9 * r), r0: 1.25 * r, r1: 1.25 * r, form: 1, color: DARK, sides: 7, bone: mouth.bone });
}

function renderBiotaOpenings_stub(rig: RenderBiotaRig, solids: RenderBiotaSolid[], vent: RenderBiotaRigOpening, spine: number, link: RenderBiotaSpineLink, taken: THREE.Vector3[]): void {
  const wide = Math.max(link.ra, link.rb);
  const r = 0.3 * wide;
  const way = renderBiotaOpenings_way(rig, link, taken);
  const from = renderBiotaOpenings_side(link, way, 1.5 * r);
  const out = way.clone().setY(0.2).normalize();
  const to = from.clone().addScaledVector(out, 0.2 * wide + 1.6 * r);
  if (rig.bones[vent.bone].kind === 'vent') renderBiotaOpenings_hide(solids, vent.bone);
  vent.bone = renderBiotaRig_bone(rig, 'vent', spine, from, link);
  vent.at = to.clone().addScaledVector(out, 0.3 * r);
  vent.out = out;
  solids.push({ from, to, r0: 1.2 * r, r1: 0.85 * r, form: 0, color: link.color, sides: 7, bone: vent.bone });
  solids.push({ from: to.clone().addScaledVector(out, -0.4 * r), to: to.clone().addScaledVector(out, 0.35 * r), r0: 0.7 * r, r1: 0.7 * r, form: 1, color: DARK, sides: 7, bone: vent.bone });
}

/** The old opening under the ground is not drawn. */
function renderBiotaOpenings_hide(solids: RenderBiotaSolid[], bone: number): void {
  for (let k = solids.length - 1; k >= 0; k--) if (solids[k].bone === bone) solids.splice(k, 1);
}
