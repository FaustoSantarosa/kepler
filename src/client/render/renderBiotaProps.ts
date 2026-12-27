// @file The things a complex biota handles, built into its own meshes (no draw calls of their own): a bite of food for each mouth, and a cube for each limb it works with (intelligence 3). Each has a bone and is drawn at size 0 until a motion shows it. What it excretes is drawn by renderBiotaWaste.
import * as THREE from 'three';
import type { RenderBiotaRig, RenderBiotaRigOpening } from './renderBiotaRig';
import { renderBiotaRig_bone } from './renderBiotaRig';
import type { RenderBiotaSolid } from './renderBiotaSolid';
import type { RenderBiotaSpinePlan } from './renderBiotaSpine';

/** Indexes in renderBiotaSolid_GROUPS. */
const [SECOND, LIGHT] = [1, 2];

/** Adds their bones to the rig; returns their solids (still in body lengths). */
export function renderBiotaProps_add(rig: RenderBiotaRig, plan: RenderBiotaSpinePlan): RenderBiotaSolid[] {
  const v = plan.values;
  const solids: RenderBiotaSolid[] = [];
  const rooted = plan.locomotion === 'rooted';
  const [sips, breathes] = [v['plan.tips'] === 1 || (rooted && v['mouth.size'] === 0), v['plan.tips'] === 1 || (rooted && v['vent.open'] === 0)];
  const girth = v['spine.girth'] / 200;
  const bite = sips ? Math.max(0.03, girth * 0.35) : Math.max(0.03, girth * (v['head.size'] / 100) * 0.4);
  for (const mouth of rig.mouths) {
    const at = mouth.at.clone().addScaledVector(mouth.out, (mouth.r || bite) * 1.1);
    mouth.r ||= bite;
    mouth.chain = renderBiotaProps_chain(rig, mouth);
    mouth.thing = renderBiotaRig_bone(rig, 'food', mouth.bone, at, null);
    solids.push(renderBiotaProps_ball(at, mouth.r, SECOND, mouth.thing));
  }
  for (const vent of rig.vents) vent.r = breathes ? Math.max(0.03, girth * 0.45) : Math.max(0.025, Math.min(0.12, girth * 0.3));
  if (plan.intelligence < 3) return solids;
  for (const id of renderBiotaProps_operative(rig)) {
    const limb = rig.limbs[id];
    const [before, end] = limb.points.slice(-2);
    const d = end.clone().sub(before).normalize();
    const s = 'ABCD'[limb.set];
    const fingers = v[`${s}.sub.rows`] ? (limb.length * v[`${s}.sub.length`]) / 100 : 0;
    const r = Math.max(0.06, Math.min(0.12, Math.max(limb.length * 0.1, (v[`${s}.girth`] / 200) * 1.5, fingers * 0.45)));
    const gap = Math.max(r * 0.9, fingers * 0.6);
    const at = end.clone().addScaledVector(d, gap);
    const bone = renderBiotaRig_bone(rig, 'tool', limb.bones[limb.bones.length - 1], at, null);
    rig.bones[bone].along.copy(d);
    rig.hands.push({ limb: id, bone, r, gap });
    solids.push({ from: at.clone().addScaledVector(d, -r), to: at.clone().addScaledVector(d, r), r0: r, r1: r, form: 3, color: LIGHT, bone });
  }
  return solids;
}

/** The limbs it works with, `plan.operative` at most: of those that can hold things, the ones nearest its front. */
function renderBiotaProps_operative(rig: RenderBiotaRig): number[] {
  const able = rig.limbs.map((_, id) => id).filter((id) => rig.plan.toolSets.includes(rig.limbs[id].set));
  const renderBiotaProps_front = (id: number): number => rig.limbs[id].heading.z - 2 * rig.limbs[id].place - 4 * rig.plan.toolSets.indexOf(rig.limbs[id].set);
  return able.sort((a, b) => renderBiotaProps_front(b) - renderBiotaProps_front(a) || a - b).slice(0, rig.plan.operative);
}

/** The spine links from the body out to a mouth. */
function renderBiotaProps_chain(rig: RenderBiotaRig, mouth: RenderBiotaRigOpening): number[] {
  const chain: number[] = [];
  for (let id = mouth.bone; id >= 0; id = rig.bones[id].parent) {
    if (rig.bones[id].kind === 'limb') return [];
    if (rig.bones[id].kind === 'spine' && rig.bones[id].way < 0) chain.unshift(id);
  }
  return chain;
}

function renderBiotaProps_ball(at: THREE.Vector3, r: number, color: number, bone: number): RenderBiotaSolid {
  const half = new THREE.Vector3(0, r * 0.86, 0);
  return { from: at.clone().sub(half), to: at.clone().add(half), r0: r, r1: r, form: 1, color, sides: 6, bone };
}
