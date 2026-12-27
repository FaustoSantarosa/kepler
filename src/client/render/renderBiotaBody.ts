// @file Draws a complex biota (intelligence 1 to 3) from its body plan: spines, limbs, sensors and openings as stacked low poly solids, put on the ground, scaled to its size and merged into at most four skinned meshes, one per material, on one skeleton.
//
// The plan (client/game lifeBiotaPlan) says how many of everything and what touches the ground; here is only geometry.
// Local +Y up, +Z facing, the ground at y 0 (roots go below). Design: LIFE.md §18.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { renderBiotaGlow_attribute, renderBiotaGlow_mark, renderBiotaGlow_paint, renderBiotaGlow_spots } from './renderBiotaGlow';
import { renderBiotaLimbs_add } from './renderBiotaLimbs';
import { renderBiotaOpenings_add } from './renderBiotaOpenings';
import { renderBiotaSenses_add, renderBiotaSenses_plant } from './renderBiotaSenses';
import { renderBiotaPose_reset, renderBiotaPose_solve, renderBiotaPose_stretching } from './renderBiotaPose';
import { renderBiotaProps_add } from './renderBiotaProps';
import type { RenderBiotaRig } from './renderBiotaRig';
import { renderBiotaRig_scale, renderBiotaRig_start } from './renderBiotaRig';
import type { RenderBiotaSolid } from './renderBiotaSolid';
import { renderBiotaSolid_GROUPS, renderBiotaSolid_build } from './renderBiotaSolid';
import type { RenderBiotaSpineLine, RenderBiotaSpinePlan } from './renderBiotaSpine';
import { renderBiotaSpine_build } from './renderBiotaSpine';
import { renderGlow_build, renderGlow_CORNERS } from './renderGlow';
import { renderModel_material } from './renderModel';
import { renderSeeThrough_add } from './renderSeeThrough';

/** Most solids one creature is drawn with: past this the rest of its limbs are left out. */
export const renderBiotaBody_MAX_SOLIDS = 900;

export interface RenderBiotaBody {
  object: THREE.Object3D;
  rig: RenderBiotaRig;
  /** What it fills at rest. */
  box: THREE.Box3;
  /** Shows the pose the rig is in (renderBiotaPose_solve). */
  apply: () => void;
}

/** Every solid of a creature, in body lengths (before its size), without its food and tools. */
export function renderBiotaBody_solids(plan: RenderBiotaSpinePlan): RenderBiotaSolid[] {
  return renderBiotaBody_make(plan).solids;
}

/** Its solids and its skeleton, in body lengths (before its size), without its food and tools. */
export function renderBiotaBody_make(plan: RenderBiotaSpinePlan): { solids: RenderBiotaSolid[]; rig: RenderBiotaRig } {
  const v = plan.values;
  const lines = renderBiotaSpine_build(plan);
  renderBiotaBody_ground(plan, lines);
  const rig = renderBiotaRig_start(plan, lines);
  const solids: RenderBiotaSolid[] = [];
  const drawn = new Set<object>();
  for (const line of lines) {
    for (const link of [...line.links, ...line.snout]) {
      if (drawn.has(link)) continue;
      drawn.add(link);
      // Snouts and tails taper toward their tip: cones point away from the body.
      const flip = link.kind === 'snout' || link.kind === 'mouth';
      solids.push({
        from: flip ? link.b : link.a, to: flip ? link.a : link.b, r0: flip ? link.rb : link.ra, r1: flip ? link.ra : link.rb, form: link.form, color: link.color,
        flat: v['spine.tall'] / 100, wide: link.s, sides: 9, bone: rig.links.get(link),
      });
    }
  }
  renderBiotaSenses_add(plan, lines, solids, rig);
  renderBiotaLimbs_add(plan, lines, solids, renderBiotaBody_MAX_SOLIDS, rig);
  renderBiotaSenses_plant(plan, solids, rig);
  renderBiotaOpenings_add(lines, solids, rig);
  renderBiotaGlow_mark(plan, solids, rig);
  return { solids, rig };
}

export function renderBiotaBody_build(plan: RenderBiotaSpinePlan): RenderBiotaBody {
  const v = plan.values;
  const { solids, rig } = renderBiotaBody_make(plan);
  const made = solids.map(renderBiotaSolid_build);
  const box = new THREE.Box3();
  for (const geometry of made) {
    geometry.computeBoundingBox();
    box.union(geometry.boundingBox as THREE.Box3);
  }
  // Its biggest side is its size, whatever it is made of. Rooted life keeps its roots under the ground.
  const size = box.getSize(new THREE.Vector3());
  const rooted = plan.locomotion === 'rooted';
  const scale = plan.size / 100 / Math.max(0.01, size.x, rooted ? box.max.y : size.y, size.z);
  const lift = rooted ? 0 : -box.min.y + (plan.contact === 'nothing' ? v['axis.height'] / 100 : 0);
  // Food and its tools: part of the meshes, but not of its size.
  const all = [...solids, ...renderBiotaProps_add(rig, plan)];
  for (const prop of all.slice(solids.length)) made.push(renderBiotaSolid_build(prop));

  const groups: THREE.BufferGeometry[][] = renderBiotaSolid_GROUPS.map(() => []);
  all.forEach((solid, i) => {
    const count = made[i].getAttribute('position').count;
    const bones = new Uint16Array(count * 4);
    const weights = new Float32Array(count * 4);
    for (let k = 0; k < count; k++) {
      bones[k * 4] = solid.bone ?? 0;
      weights[k * 4] = 1;
    }
    made[i].setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bones, 4));
    made[i].setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
    if (plan.glow) renderBiotaGlow_attribute(made[i], solid);
    groups[solid.color].push(made[i]);
  });
  renderBiotaRig_scale(rig, lift, scale);
  // The bones are not in the scene: their matrices are in the creature's own space (detached), set by `apply`.
  const bones = rig.bones.map(() => new THREE.Bone());
  const skeleton = new THREE.Skeleton(bones, rig.bones.map((bone) => new THREE.Matrix4().makeTranslation(-bone.at.x, -bone.at.y, -bone.at.z)));
  const object = new THREE.Group();
  const colors = renderBiotaBody_colors(v);
  groups.forEach((list, i) => {
    if (!list.length) return;
    const geometry = mergeGeometries(list);
    geometry.translate(0, lift, 0);
    geometry.scale(scale, scale, scale);
    const mesh = new THREE.SkinnedMesh(geometry, plan.glow ? renderBiotaGlow_paint(renderSeeThrough_add(new THREE.MeshStandardMaterial({ color: colors[i], roughness: 0.85 })), plan.glow) : renderModel_material(colors[i]));
    mesh.name = renderBiotaSolid_GROUPS[i];
    mesh.bindMode = THREE.DetachedBindMode;
    mesh.bind(skeleton, new THREE.Matrix4());
    mesh.frustumCulled = false; // its bounds are those at rest
    object.add(mesh);
  });
  const spots = plan.glow ? renderBiotaGlow_spots(solids, plan.glow) : [];
  for (const spot of spots) {
    spot.at.setY(spot.at.y + lift).multiplyScalar(scale);
    spot.radius *= scale;
  }
  const halos = spots.length ? renderGlow_build(spots) : null;
  if (halos) object.add(halos);
  const pull = new THREE.Matrix4();
  const at = new THREE.Vector3();
  const renderBiotaBody_apply = (): void => {
    rig.bones.forEach((bone, i) => {
      bones[i].matrixWorld.compose(bone.pos, bone.quat, bone.grow);
      if (bone.stretch !== 1) bones[i].matrixWorld.multiply(renderBiotaPose_stretching(bone, pull));
    });
    if (!halos) return;
    const middles = halos.geometry.getAttribute('position');
    spots.forEach((spot, i) => {
      at.copy(spot.at).sub(rig.bones[spot.bone].at).applyMatrix4(bones[spot.bone].matrixWorld);
      for (let k = 0; k < renderGlow_CORNERS; k++) middles.setXYZ(i * renderGlow_CORNERS + k, at.x, at.y, at.z);
    });
    middles.needsUpdate = true;
  };
  renderBiotaPose_reset(rig);
  renderBiotaPose_solve(rig);
  renderBiotaBody_apply();
  skeleton.update();
  box.translate(new THREE.Vector3(0, lift, 0));
  box.min.multiplyScalar(scale);
  box.max.multiplyScalar(scale);
  return { object, rig, box, apply: renderBiotaBody_apply };
}

/** Puts the spines at their height: raised bodies by `axis.height` (of their middle), the others lying or standing on the ground. */
function renderBiotaBody_ground(plan: RenderBiotaSpinePlan, lines: RenderBiotaSpineLine[]): void {
  const links = [...new Set(lines.flatMap((line) => [...line.links, ...line.snout]))];
  let shift: number;
  if (plan.contact === 'limbs') {
    const body = links.filter((l) => l.kind === 'body' || l.kind === 'anus');
    shift = plan.values['axis.height'] / 100 - body.reduce((sum, l) => sum + (l.a.y + l.b.y) / 2, 0) / body.length;
  } else {
    const tall = plan.values['spine.tall'] / 100;
    const low = links.map((l) => Math.min(l.a.y - l.ra * tall * Math.abs(l.u.y), l.b.y - l.rb * tall * Math.abs(l.u.y)));
    shift = -Math.min(...low);
  }
  for (const link of links) {
    link.a.y += shift;
    link.b.y += shift;
  }
}

/** Skin, second color, light (eyes) and dark (pupils, openings, claws). */
function renderBiotaBody_colors(v: Record<string, number>): number[] {
  const renderBiotaBody_hsl = (h: number, s: number, l: number): number => new THREE.Color().setHSL((((h % 360) + 360) % 360) / 360, s / 100, l / 100).getHex();
  return [renderBiotaBody_hsl(v['look.hue'], v['look.sat'], v['look.light']), renderBiotaBody_hsl(v['look.hue'] + v['look.hueShift'], v['look.sat2'], v['look.light2']), 0xf4f1e6, 0x1b1a20];
}
