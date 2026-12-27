// @file A complex biota's sensors and openings: eyes (on stalks or not), ears, feelers and nose on the link that senses, the mouth under the last link of the head and the anus at the end of its link.
import * as THREE from 'three';
import { renderBiotaOpenings_lips } from './renderBiotaOpenings';
import type { RenderBiotaRig, RenderBiotaRigOpening } from './renderBiotaRig';
import { renderBiotaRig_bone } from './renderBiotaRig';
import type { RenderBiotaSolid } from './renderBiotaSolid';
import type { RenderBiotaSpineLine, RenderBiotaSpineLink, RenderBiotaSpinePlan } from './renderBiotaSpine';

const RAD = Math.PI / 180;
/** Indexes in renderBiotaSolid_GROUPS. */
const LIGHT = 2;
const DARK = 3;
/** Most limb tips that show food or waste. */
const TIPS = 6;

export function renderBiotaSenses_add(plan: RenderBiotaSpinePlan, lines: RenderBiotaSpineLine[], solids: RenderBiotaSolid[], rig: RenderBiotaRig): void {
  const v = plan.values;
  // All sensors are bigger than the genome says: more of a cartoon.
  const scale = plan.sensorScale / 100;
  const seen = new Set<RenderBiotaSpineLink>();
  for (const line of lines) {
    const anus = line.links.findIndex((l) => l.kind === 'anus');
    const link = line.links[Math.round((v['sense.at'] / 100) * anus)];
    if (seen.has(link)) continue;
    seen.add(link);
    // Past the middle the creature looks out of the other end (a plant with its eyes on top).
    const head = rig.links.get(link) as number;
    renderBiotaSenses_link(v, link, v['sense.at'] >= 50, solids, scale, rig, head);
    if (v['nose.size'] > 0 && v['sense.at'] < 50) {
      const tip = line.snout.at(-1) ?? line.links[0];
      const r = (line.links[0].ra * v['nose.size'] * scale) / 100;
      renderBiotaSenses_ball(solids, tip.a.clone().addScaledVector(tip.u, tip.ra * 0.45).addScaledVector(tip.f, line.snout.length ? tip.ra * 0.25 : 0), r, DARK, head, 'nose');
    }
  }
  const rooted = plan.locomotion === 'rooted';
  if (v['plan.tips']) return;
  // The way in and the way out.
  const open = new Set<RenderBiotaSpineLink>();
  for (const line of lines) {
    const renderBiotaSenses_open = (list: RenderBiotaRigOpening[], kind: 'mouth' | 'vent', link: RenderBiotaSpineLink, at: THREE.Vector3, out: THREE.Vector3): number => {
      const bone = renderBiotaRig_bone(rig, kind, rig.links.get(link) as number, at, link);
      list.push({ bone, thing: -1, at: at.clone(), out: out.clone(), r: 0, chain: [] });
      return bone;
    };
    const mouth = line.links[0];
    if (!open.has(mouth) && v['mouth.size'] > 0) {
      open.add(mouth);
      const front = line.snout.at(-1);
      const beak = front && front.form === 2;
      const face = front && !beak ? front : mouth;
      const r = (face.ra * v['mouth.size']) / 100;
      const tall = v['spine.tall'] / 100;
      const at = face.a.clone().addScaledVector(face.u, -face.ra * 0.42 * tall).addScaledVector(face.f, front && !beak ? face.ra * 0.2 : -face.a.distanceTo(face.b) * 0.05);
      solids.push({ from: at.clone().addScaledVector(face.f, -r * 0.5), to: at.clone().addScaledVector(face.f, r * 0.35), r0: r, r1: r, form: 1, color: DARK, flat: 0.45, wide: face.s, sides: 7, bone: renderBiotaSenses_open(rig.mouths, 'mouth', mouth, at, face.f) });
    }
    const anus = line.links.find((l) => l.kind === 'anus')!;
    // Not drawn, but it is there: whatever moves gives off at its end.
    if (!open.has(anus) && v['vent.open'] === 0 && !rooted) {
      open.add(anus);
      renderBiotaSenses_open(rig.vents, 'vent', anus, anus.b.clone().addScaledVector(anus.f, -anus.rb * 0.4), anus.f.clone().negate());
    }
    if (!open.has(anus) && v['vent.open'] > 0) {
      open.add(anus);
      const r = (anus.rb * v['vent.open']) / 100;
      const tailed = v['tail.links'] > 0;
      const reach = anus.form === 0 ? anus.rb * 0.42 : anus.form === 1 ? anus.a.distanceTo(anus.b) * 0.05 : r * 0.6;
      const at = anus.b.clone().addScaledVector(anus.f, -reach).addScaledVector(anus.u, tailed ? -anus.rb * 0.5 : 0);
      renderBiotaSenses_ball(solids, at, r, DARK, renderBiotaSenses_open(rig.vents, 'vent', anus, at, anus.f.clone().negate()));
    }
  }
}

/** After the limbs: a plant whose openings are not drawn takes in and gives off by its limb tips too. */
export function renderBiotaSenses_plant(plan: RenderBiotaSpinePlan, solids: RenderBiotaSolid[], rig: RenderBiotaRig): void {
  const v = plan.values;
  const rooted = plan.locomotion === 'rooted';
  if (v['plan.tips'] || (rooted && v['mouth.size'] === 0)) {
    renderBiotaSenses_tips(rig, rig.mouths, true);
    // The mouths are on the very tips of the roots.
    for (const mouth of rig.mouths) {
      const { limb } = rig.bones[mouth.bone];
      if (limb >= 0) renderBiotaOpenings_lips(rig, solids, mouth, limb, Math.max(0.02, Math.min(v['spine.girth'] * 0.5, v[`${'ABCD'[rig.limbs[limb].set]}.girth`] * 0.6) / 200));
    }
  }
  if (!v['plan.tips'] && !(rooted && v['vent.open'] === 0)) return;
  renderBiotaSenses_tips(rig, rig.vents, false);
  const low = 0.07 * Math.max(...solids.map((solid) => Math.max(solid.to.y, 2 * Math.abs(solid.to.x), 2 * Math.abs(solid.to.z))));
  // What it gives off starts outside its leaves.
  for (const vent of rig.vents) {
    let past = 0;
    for (const solid of solids) {
      const bone = solid.bone ?? 0;
      if (rig.bones[vent.bone].kind === 'limb' && (bone === vent.bone || rig.bones[bone].parent === vent.bone)) past = Math.max(past, solid.to.clone().sub(vent.at).dot(vent.out));
    }
    vent.at.addScaledVector(vent.out, past);
    // Hanging twigs may end in the ground: over it, and to the side.
    if (vent.at.y > low) continue;
    vent.at.y = low;
    if (vent.out.y < 0.2) vent.out.setY(0.2).normalize();
  }
}

/** Openings on the limb tips (a tree): a few low tips take in, a few high ones give off; without such limbs, the end of the stem. */
function renderBiotaSenses_tips(rig: RenderBiotaRig, list: RenderBiotaRigOpening[], takes: boolean): void {
  const low = rig.plan.values['axis.pitch'] < 0;
  // The highest leaves: seen from everywhere.
  const limbs = takes ? [...rig.limbs] : [...rig.limbs].sort((a, b) => b.points[b.points.length - 1].y - a.points[a.points.length - 1].y);
  for (const limb of limbs) {
    const roots = low ? limb.place < 0.3 : limb.place > 0.7;
    if (roots !== takes || list.length >= TIPS) continue;
    const [before, at] = limb.points.slice(-2);
    list.push({ bone: limb.bones[limb.bones.length - 1], thing: -1, at: at.clone(), out: at.clone().sub(before).normalize(), r: 0, chain: [] });
  }
  // A crown that starts low on its stem: still its highest twigs.
  if (!takes && !list.length) for (const limb of limbs.slice(0, TIPS)) {
    const [before, at] = limb.points.slice(-2);
    if (at.y > 0.1) list.push({ bone: limb.bones[limb.bones.length - 1], thing: -1, at: at.clone(), out: at.clone().sub(before).normalize(), r: 0, chain: [] });
  }
  if (list.length) return;
  const stem = rig.bones.filter((b) => b.kind === 'spine' && b.place <= 1);
  const end = stem.reduce((best, b) => ((takes ? b.at.y < best.at.y : b.at.y > best.at.y) ? b : best));
  list.push({ bone: rig.bones.indexOf(end), thing: -1, at: takes ? end.at.clone().add(new THREE.Vector3(0.7, 0, 0.7).multiplyScalar(end.r)) : end.at.clone(), out: new THREE.Vector3(0.7, takes ? 0 : 0.7, takes ? 0.7 : 0), r: 0, chain: [] });
}

function renderBiotaSenses_link(v: Record<string, number>, link: RenderBiotaSpineLink, behind: boolean, solids: RenderBiotaSolid[], scale: number, rig: RenderBiotaRig, head: number): void {
  const f = link.f.clone().multiplyScalar(behind ? -1 : 1);
  const u = link.u;
  const s = link.s;
  const radius = Math.max(link.ra, link.rb);
  const half = Math.max(0.01, link.a.distanceTo(link.b) / 2);
  const middle = link.a.clone().lerp(link.b, 0.5);
  const tall = (v['spine.tall'] / 100) * radius;
  /** A point on the head's skin: `turn` from straight ahead, `apart` from its top, on one side. */
  const renderBiotaSenses_place = (turn: number, apart: number): { at: THREE.Vector3; out: THREE.Vector3 } => {
    const out = f.clone().multiplyScalar(Math.cos(turn)).addScaledVector(u, Math.sin(turn) * Math.cos(apart)).addScaledVector(s, Math.sin(turn) * Math.sin(apart));
    const at = middle.clone().addScaledVector(f, Math.cos(turn) * half * (link.form === 1 ? 1.05 : 1.15)).addScaledVector(u, Math.sin(turn) * Math.cos(apart) * tall).addScaledVector(s, Math.sin(turn) * Math.sin(apart) * radius);
    return { at, out };
  };
  /** The sides of `count` sensors: mirrored pairs, each pair farther apart; an odd one on the middle line. */
  const renderBiotaSenses_sides = (count: number, apart: number): number[] =>
    Array.from({ length: count }, (_, i) => (count % 2 && i === count - 1 ? 0 : (apart + 32 * Math.floor(i / 2)) * RAD * (i % 2 ? -1 : 1)));

  const eye = (radius * v['eyes.size'] * scale) / 100;
  for (const apart of renderBiotaSenses_sides(v['eyes.count'], v['eyes.apart'])) {
    const { at, out } = renderBiotaSenses_place(v['eyes.turn'] * RAD, apart);
    let center = at.clone().addScaledVector(out, -eye * 0.25);
    const first = solids.length;
    if (v['eyes.stalk'] > 0) {
      // Stalks rise, eyes on top look ahead.
      center = at.clone().addScaledVector(out.clone().add(u).normalize(), (radius * v['eyes.stalk']) / 100);
      solids.push({ from: at, to: center, r0: eye * 0.45, r1: eye * 0.35, form: 0, color: 0, sides: 5, bone: head });
      out.copy(f).addScaledVector(s, Math.sign(apart) * 0.35).normalize();
    }
    renderBiotaSenses_ball(solids, center, eye, v['eyes.white'] ? LIGHT : DARK, head, 'eye');
    if (v['eyes.white']) {
      // The pupils look a little more forward than the eyes stick out.
      const look = out.clone().addScaledVector(f, 0.6).normalize();
      renderBiotaSenses_ball(solids, center.clone().addScaledVector(look, eye * 0.55), eye * 0.58, DARK, head);
    }
    const lid = renderBiotaRig_bone(rig, 'eye', head, center, link);
    for (let k = first + (v['eyes.stalk'] > 0 ? 1 : 0); k < solids.length; k++) solids[k].bone = lid;
  }
  for (const apart of renderBiotaSenses_sides(v['ears.count'], v['ears.apart'])) {
    const { at, out } = renderBiotaSenses_place(105 * RAD, apart);
    const length = (radius * v['ears.length'] * scale) / 100;
    const base = at.clone().addScaledVector(out, -radius * 0.15);
    solids.push({ from: base, to: base.clone().addScaledVector(out, length + radius * 0.15), r0: (radius * v['ears.width'] * scale) / 200, r1: 0, form: v['ears.width'] > 80 ? 1 : 2, color: 0, flat: 0.45, wide: new THREE.Vector3().crossVectors(out, f), sides: 6, bone: renderBiotaRig_bone(rig, 'ear', head, base, link) });
  }
  const bend = v['feelers.bend'] * RAD;
  for (const apart of renderBiotaSenses_sides(v['feelers.count'], 28)) {
    const { at, out } = renderBiotaSenses_place(38 * RAD, apart);
    const step = (radius * v['feelers.length'] * scale) / 300;
    let from = at;
    let bone = head;
    const turn = new THREE.Vector3().crossVectors(out, new THREE.Vector3(0, -1, 0)).normalize();
    for (let k = 0; k < 3; k++) {
      const to = from.clone().addScaledVector(out.clone().applyAxisAngle(turn, (bend * k) / 2), step);
      bone = renderBiotaRig_bone(rig, 'feeler', bone, from, link, -1, k);
      solids.push({ from, to, r0: radius * 0.06 * scale, r1: radius * 0.04 * scale, form: 0, color: DARK, sides: 4, bone, part: k === 2 ? 'feeler' : undefined });
      from = to;
    }
  }
}

function renderBiotaSenses_ball(solids: RenderBiotaSolid[], at: THREE.Vector3, r: number, color: number, bone: number, part?: RenderBiotaSolid['part']): void {
  const half = new THREE.Vector3(0, r * 0.86, 0);
  solids.push({ from: at.clone().sub(half), to: at.clone().add(half), r0: r, r1: r, form: 1, color, sides: 7, bone, part });
}
