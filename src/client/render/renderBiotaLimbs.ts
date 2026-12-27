// @file A complex biota's limbs and sub-limbs (levels 1 and 2): where each leaves its link (symmetry, one angle for all), how its links bend, curl and fold at the knees, feet that reach the ground, and what sits on the tips.
//
// A limb's bend is an angle toward the ground, so drooping branches and standing legs need no other rule. Roots (limbs of
// the ground-side link of a rooted creature that start downward) go into the ground; every other limb stays over it.
import * as THREE from 'three';
import type { RenderBiotaRig } from './renderBiotaRig';
import { renderBiotaRig_bone, renderBiotaRig_limb } from './renderBiotaRig';
import type { RenderBiotaSolid } from './renderBiotaSolid';
import type { RenderBiotaSpineLine, RenderBiotaSpineLink, RenderBiotaSpinePlan } from './renderBiotaSpine';
import { renderVariation_rand } from './renderVariation';

const RAD = Math.PI / 180;
const GOLDEN = 137.508 * RAD;
const UP = new THREE.Vector3(0, 1, 0);
const SETS = ['A', 'B', 'C', 'D'];

/** Shape of a chain of links: angles in degrees, `length` its whole length. */
interface RenderBiotaLimbsChain {
  links: number;
  length: number;
  bend: number;
  curl: number;
  knee: number;
}

/** Adds every limb's solids. `ground`: the height limbs of a rooted creature stay over (null = no ground). */
export function renderBiotaLimbs_add(plan: RenderBiotaSpinePlan, lines: RenderBiotaSpineLine[], solids: RenderBiotaSolid[], most: number, rig: RenderBiotaRig): void {
  const v = plan.values;
  const rand = renderVariation_rand(v['vary.seed'] * 104729);
  const renderBiotaLimbs_vary = (percent: number): number => 1 + ((rand() * 2 - 1) * percent) / 100;
  plan.sets.forEach((rows, index) => {
    const set = SETS[index];
    const renderBiotaLimbs_g = (key: string): number => v[`${set}.${key}`];
    rows.forEach((row, r) => {
      const link = lines[row.spine].links[row.link];
      if (!link) return;
      const count = renderBiotaLimbs_g('count');
      const seat = renderBiotaLimbs_g('seat') / 100;
      const at = link.a.clone().lerp(link.b, seat);
      const radius = link.ra + (link.rb - link.ra) * seat;
      const grown = 1 + (renderBiotaLimbs_g('grow') * row.part) / 10000;
      const rear = rows.length > 1 && row.part >= 50;
      for (let i = 0; i < count; i++) {
        if (solids.length > most) return;
        const first = solids.length;
        const around = renderBiotaLimbs_around(renderBiotaLimbs_g('symmetry'), count, i, r, renderBiotaLimbs_g('roll'), renderBiotaLimbs_g('step'));
        const radial = link.u.clone().multiplyScalar(-Math.cos(around)).addScaledVector(link.s, Math.sin(around));
        const angle = renderBiotaLimbs_g('angle') * RAD * renderBiotaLimbs_vary(v['vary.limbs'] / 2);
        const d0 = link.f.clone().multiplyScalar(Math.cos(angle)).addScaledVector(radial, Math.sin(angle)).normalize();
        const tall = v['spine.tall'] / 100;
        const from = at.clone().addScaledVector(link.u, -Math.cos(around) * radius * tall * 0.6).addScaledVector(link.s, Math.sin(around) * radius * 0.6);
        const chain: RenderBiotaLimbsChain = {
          links: renderBiotaLimbs_g('links'), length: Math.max(0.02, (renderBiotaLimbs_g('length') / 100) * grown * renderBiotaLimbs_vary(v['vary.limbs'])),
          bend: renderBiotaLimbs_g('bend') * renderBiotaLimbs_vary(v['vary.limbs']), curl: renderBiotaLimbs_g('curl') * renderBiotaLimbs_vary(v['vary.limbs']), knee: renderBiotaLimbs_g('knee') * (rear ? -1 : 1),
        };
        const isRoot = plan.locomotion === 'rooted' && d0.y < -0.05 && from.y < 0.12;
        const floor = plan.locomotion === 'rooted' && !isRoot ? 0.02 : null;
        let points = renderBiotaLimbs_points(from, d0, radial, link.s, chain, floor);
        const stands = renderBiotaLimbs_g('stands') === 1 && plan.contact === 'limbs';
        const tipSize = (renderBiotaLimbs_g('tipSize') / 200) * chain.length;
        if (stands) {
          // The whole limb stretches or shrinks until its foot is on the ground.
          const drop = from.y - points[points.length - 1].y;
          const foot = renderBiotaLimbs_g('tip') === 4 ? tipSize * 0.35 : renderBiotaLimbs_g('tip') === 1 ? tipSize * 0.6 : (renderBiotaLimbs_g('girth') / 200) * (renderBiotaLimbs_g('taper') / 100) * 0.55;
          if (drop > 0.15 * chain.length) {
            chain.length *= Math.min(5, Math.max(0.1, (from.y - foot) / drop));
            points = renderBiotaLimbs_points(from, d0, radial, link.s, chain, null);
          }
        }
        const id = renderBiotaRig_limb(rig, points, link, radial, set, r, i, count);
        const bones = rig.limbs[id].bones;
        // A foot stays level on the ground: a bone of its own at the ankle.
        const ankle = stands ? renderBiotaRig_bone(rig, 'foot', bones[bones.length - 1], points[points.length - 1], link, id) : bones[bones.length - 1];
        renderBiotaLimbs_draw(solids, points, link, renderBiotaLimbs_g, '', (renderBiotaLimbs_g('girth') / 200) * Math.sqrt(Math.max(0.1, grown)), d0);
        for (let k = first; k < solids.length; k++) solids[k].bone = bones[k - first];
        const forward = stands ? new THREE.Vector3(link.f.x, 0, link.f.z) : null;
        const subbed = renderBiotaLimbs_g('sub.rows') > 0;
        if (renderBiotaLimbs_g('tip')) solids.push({ ...renderBiotaLimbs_tip(points, renderBiotaLimbs_g('tip'), tipSize, renderBiotaLimbs_g('tipColor'), link, forward), bone: ankle, part: 'tip' });
        if (subbed) renderBiotaLimbs_subs(solids, points, link, renderBiotaLimbs_g, chain.length, renderBiotaLimbs_vary, v['vary.subs'], floor, most, rig, id, ankle);
        for (let k = first; k < solids.length; k++) solids[k].limb = { set: index, spine: row.spine, row: r, index: i };
      }
    });
  });
}

/** Where limb `i` of a link sits around it: 0 = belly, 90° = right side, 180° = back. */
function renderBiotaLimbs_around(symmetry: number, count: number, i: number, row: number, roll: number, step: number): number {
  if (symmetry === 0) {
    // Mirrored pairs; the odd one out sits on the middle line, on the side its roll is nearest to.
    if (count % 2 === 1 && i === count - 1) return roll > 90 ? Math.PI : 0;
    return (roll + step * Math.floor(i / 2)) * RAD * (i % 2 ? -1 : 1);
  }
  return roll * RAD + (i / count) * Math.PI * 2 + (symmetry === 2 ? row * GOLDEN : 0);
}

/** The joints of a chain: it keeps its heading, and its slope goes from the start's toward the ground (bend > 0) or up, curling at the tip. */
function renderBiotaLimbs_points(from: THREE.Vector3, d0: THREE.Vector3, radial: THREE.Vector3, side: THREE.Vector3, chain: RenderBiotaLimbsChain, floor: number | null): THREE.Vector3[] {
  const heading = new THREE.Vector3(d0.x, 0, d0.z);
  if (heading.lengthSq() < 1e-4) heading.set(radial.x, 0, radial.z);
  if (heading.lengthSq() < 1e-4) heading.set(0, 0, 1);
  heading.normalize();
  const start = Math.asin(Math.max(-1, Math.min(1, d0.y)));
  const points = [from.clone()];
  const step = chain.length / chain.links;
  for (let j = 0; j < chain.links; j++) {
    const t = chain.links > 1 ? j / (chain.links - 1) : 0;
    let slope = start - chain.bend * RAD * t;
    slope = chain.bend > 0 ? Math.max(slope, Math.min(start, -Math.PI / 2)) : Math.min(slope, Math.max(start, Math.PI / 2));
    slope += chain.curl * RAD * t ** 3;
    const d = heading.clone().multiplyScalar(Math.cos(slope)).addScaledVector(UP, Math.sin(slope));
    if (chain.knee && chain.links > 1) d.applyAxisAngle(side, chain.knee * RAD * (j % 2 ? 1 : -1));
    const last = points[points.length - 1];
    const next = last.clone().addScaledVector(d, step);
    if (floor !== null && next.y < floor) next.y = Math.max(next.y, Math.min(last.y, floor));
    points.push(next);
  }
  return points;
}

/** The links of a limb (`head` '') or of a sub-limb (`head` 'sub.'). */
function renderBiotaLimbs_draw(solids: RenderBiotaSolid[], points: THREE.Vector3[], link: RenderBiotaSpineLink, g: (key: string) => number, head: string, radius: number, d0: THREE.Vector3): void {
  const sub = head !== '';
  const taper = g('taper') / 100;
  const flat = g(`${head}flat`) / 100;
  const wide = sub ? renderBiotaLimbs_sideways(d0, link) : g('across') ? new THREE.Vector3().crossVectors(d0, link.f) : link.f;
  if (wide.lengthSq() < 1e-4) wide.copy(link.s);
  const n = points.length - 1;
  for (let j = 0; j < n; j++) {
    const [t0, t1] = [j / n, (j + 1) / n];
    solids.push({
      from: points[j], to: points[j + 1], r0: radius * (1 + (taper - 1) * t0), r1: radius * (1 + (taper - 1) * t1),
      form: g(`${head}form`), color: g(`${head}color`), flat, wide, sides: sub ? 5 : 6, part: j < n - 1 ? undefined : sub ? 'subEnd' : 'end',
    });
  }
}

/** Across a limb and level with the ground (the plane fingers and leaflets spread in). */
function renderBiotaLimbs_sideways(d: THREE.Vector3, link: RenderBiotaSpineLink): THREE.Vector3 {
  const w = new THREE.Vector3().crossVectors(UP, d);
  return w.lengthSq() < 0.02 ? link.s.clone() : w.normalize();
}

/** Sub-limbs: on the last `sub.rows` joints of the limb, all at one angle from it (30° = nearly along it). */
function renderBiotaLimbs_subs(
  solids: RenderBiotaSolid[], points: THREE.Vector3[], link: RenderBiotaSpineLink, g: (key: string) => number, limbLength: number,
  vary: (percent: number) => number, variance: number, floor: number | null, most: number, rig: RenderBiotaRig, id: number, ankle: number,
): void {
  const n = points.length - 1;
  const rows = Math.min(g('sub.rows'), n);
  const count = g('sub.count');
  for (let r = 0; r < rows; r++) {
    const joint = points[n - r];
    const d = joint.clone().sub(points[n - r - 1]).normalize();
    const w = renderBiotaLimbs_sideways(d, link);
    const over = new THREE.Vector3().crossVectors(d, w).normalize();
    for (let i = 0; i < count; i++) {
      if (solids.length > most) return;
      const angle = g('sub.angle') * RAD * vary(variance / 2);
      let away: THREE.Vector3;
      let lean = angle;
      if (g('sub.symmetry') === 0) {
        // Mirrored: a flat fan from one side to the other.
        lean = count > 1 ? angle * ((2 * i) / (count - 1) - 1) : 0;
        away = w;
      } else {
        const around = (i / count) * Math.PI * 2 + (g('sub.symmetry') === 2 ? r * GOLDEN : 0);
        away = w.clone().multiplyScalar(Math.sin(around)).addScaledVector(over, Math.cos(around));
      }
      const d0 = d.clone().multiplyScalar(Math.cos(lean)).addScaledVector(away, Math.sin(lean)).normalize();
      const length = (g('sub.length') / 100) * limbLength * vary(variance);
      const chain = { links: g('sub.links'), length, bend: g('sub.bend'), curl: 0, knee: 0 };
      const twig = renderBiotaLimbs_points(joint, d0, away, w, chain, floor);
      const radius = (g('girth') / 200) * (1 + (g('taper') / 100 - 1) * (1 - r / n)) * (g('sub.girth') / 100);
      const first = solids.length;
      const bone = r === 0 && rig.bones[ankle].kind === 'foot' ? ankle : renderBiotaRig_bone(rig, 'sub', rig.limbs[id].bones[n - r - 1], joint, { s: w, f: d }, id, i);
      renderBiotaLimbs_draw(solids, twig, link, g, 'sub.', radius, d0);
      if (g('sub.tip')) solids.push({ ...renderBiotaLimbs_tip(twig, g('sub.tip'), (g('sub.tipSize') / 200) * length, g('sub.tipColor'), link, null), part: 'subTip' });
      for (let k = first; k < solids.length; k++) solids[k].bone = bone;
    }
  }
}

/** What a limb ends in: ball (paw, crown of leaves), cone (claw, thorn), blade (leaf) or foot. */
function renderBiotaLimbs_tip(points: THREE.Vector3[], tip: number, size: number, color: number, link: RenderBiotaSpineLink, forward: THREE.Vector3 | null): RenderBiotaSolid {
  const end = points[points.length - 1];
  const d = end.clone().sub(points[points.length - 2]).normalize();
  if (tip === 1) return { from: end.clone().addScaledVector(d, -size * 0.7), to: end.clone().addScaledVector(d, size * 1.1), r0: size, r1: size, form: 1, color, sides: 7 };
  if (tip === 2) return { from: end.clone(), to: end.clone().addScaledVector(d, size * 2), r0: size * 0.5, r1: 0, form: 2, color, sides: 5 };
  if (tip === 3) return { from: end.clone(), to: end.clone().addScaledVector(d, size * 2), r0: size * 0.45, r1: size * 0.3, form: 1, color, flat: 0.18, wide: renderBiotaLimbs_sideways(d, link), sides: 5 };
  const ahead = (forward && forward.lengthSq() > 0.01 ? forward : d).clone().normalize();
  return { from: end.clone().addScaledVector(ahead, -size * 0.5), to: end.clone().addScaledVector(ahead, size * 1.2), r0: size * 0.6, r1: size * 0.6, form: 1, color, flat: 0.6, wide: renderBiotaLimbs_sideways(ahead, link), sides: 6 };
}
