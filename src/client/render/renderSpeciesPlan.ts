// @file A species of an ecosystem as the game draws it by the hundred: its parametric body (renderBiotaBody) with only its biggest solids and few sides, instanced, each solid moved by its bone on the graphics card (renderBiotaBake, renderBiotaSkin).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { RenderBiotaBake } from './renderBiotaBake';
import { renderBiotaBake_make } from './renderBiotaBake';
import { renderBiotaBody_make } from './renderBiotaBody';
import { renderBiotaGlow_attribute, renderBiotaGlow_spots } from './renderBiotaGlow';
import { renderBiotaPose_reset, renderBiotaPose_solve } from './renderBiotaPose';
import { renderBiotaProps_add } from './renderBiotaProps';
import type { RenderBiotaRig } from './renderBiotaRig';
import { renderBiotaRig_scale } from './renderBiotaRig';
import { renderBiotaSkin_depth, renderBiotaSkin_halo, renderBiotaSkin_material } from './renderBiotaSkin';
import type { RenderBiotaSolid } from './renderBiotaSolid';
import { renderBiotaSolid_GROUPS, renderBiotaSolid_build } from './renderBiotaSolid';
import type { RenderBiotaSpinePlan } from './renderBiotaSpine';
import { renderGlow_build, renderGlow_CORNERS } from './renderGlow';

/** Solids kept, and sides of each: about 1000 triangles at most. */
const MOST_SOLIDS = 22;
const SIDES = 5;
/** Solids kept besides, so that what glows is seen however small it is. */
const GLOW_SOLIDS = 16;

export interface RenderSpeciesPlanBody {
  bake: RenderBiotaBake;
  /** By color (renderBiotaSolid_GROUPS), its size already on; null = none of it. */
  geometries: (THREE.BufferGeometry | null)[];
  /** The halos of its glowing parts (renderGlow); null = none. */
  halo: THREE.BufferGeometry | null;
}

/** By plan: a species' body is worked out once a run (its batches, its size, those carried and each individual's motions all ask). */
const made = new WeakMap<RenderBiotaSpinePlan, RenderSpeciesPlanBody>();

export function renderSpeciesPlan_bake(plan: RenderBiotaSpinePlan, size: number): RenderSpeciesPlanBody {
  let body = made.get(plan);
  if (!body) made.set(plan, (body = renderSpeciesPlan_make(plan, size)));
  return body;
}

/** The `most` biggest solids, each with those that join it to the body: a foot never goes without its leg. */
export function renderSpeciesPlan_biggest(solids: readonly RenderBiotaSolid[], rig: RenderBiotaRig, most = MOST_SOLIDS): RenderBiotaSolid[] {
  const byBone = new Map<number, RenderBiotaSolid[]>();
  for (const solid of solids) byBone.set(solid.bone ?? 0, [...(byBone.get(solid.bone ?? 0) ?? []), solid]);
  const renderSpeciesPlan_much = (solid: RenderBiotaSolid): number => Math.max(solid.r0, solid.r1) * (solid.from.distanceTo(solid.to) + Math.max(solid.r0, solid.r1));
  const kept = new Set<RenderBiotaSolid>();
  for (const solid of [...solids].sort((a, b) => renderSpeciesPlan_much(b) - renderSpeciesPlan_much(a))) {
    // A tip hangs from the same bone as its limb's (or twig's) last link.
    const group = ['limb', 'sub'].includes(rig.bones[solid.bone ?? 0].kind) ? [...(byBone.get(solid.bone ?? 0) ?? [])] : [solid];
    for (let id = rig.bones[solid.bone ?? 0].parent; id >= 0; id = rig.bones[id].parent) group.push(...(byBone.get(id) ?? []));
    const more = group.filter((one) => !kept.has(one));
    if (kept.size + more.length <= most) more.forEach((one) => kept.add(one));
  }
  return kept.size ? [...kept] : solids.slice(0, most);
}

/** The glowing parts left out for their size, each whole and with what joins it to the body. */
function renderSpeciesPlan_glowing(solids: readonly RenderBiotaSolid[], rig: RenderBiotaRig, kept: readonly RenderBiotaSolid[]): RenderBiotaSolid[] {
  const [have, more] = [new Set(kept), [] as RenderBiotaSolid[]];
  for (const solid of solids) {
    // Of whole glowing limbs or bodies, those kept already are enough.
    if (!solid.glow || have.has(solid) || (solid.glow === 'plain' && [...have].some((one) => one.glow))) continue;
    const bones = new Set<number>();
    for (let id = solid.bone ?? 0; id >= 0; id = rig.bones[id].parent) if (rig.bones[id].kind !== 'spine') bones.add(id);
    const group = solids.filter((one) => !have.has(one) && (one === solid || bones.has(one.bone ?? 0)));
    if (more.length + group.length > GLOW_SOLIDS) continue;
    more.push(...group);
    for (const one of group) have.add(one);
  }
  return more;
}

function renderSpeciesPlan_make(plan: RenderBiotaSpinePlan, size: number): RenderSpeciesPlanBody {
  const { solids, rig } = renderBiotaBody_make(plan);
  const kept = renderSpeciesPlan_biggest(solids, rig);
  kept.push(...renderSpeciesPlan_glowing(solids, rig, kept));
  const box = new THREE.Box3();
  const renderSpeciesPlan_solid = (solid: RenderBiotaSolid): { solid: RenderBiotaSolid; geometry: THREE.BufferGeometry } => ({ solid, geometry: renderBiotaSolid_build({ ...solid, sides: SIDES }) });
  const built = kept.map(renderSpeciesPlan_solid);
  for (const { geometry } of built) {
    geometry.computeBoundingBox();
    box.union(geometry.boundingBox as THREE.Box3);
  }
  const span = box.getSize(new THREE.Vector3());
  const rooted = plan.locomotion === 'rooted';
  const scale = size / Math.max(0.01, span.x, rooted ? box.max.y : span.y, span.z);
  // Rooted life keeps its roots under the ground.
  const lift = rooted ? 0 : -box.min.y;
  // Its bites and tools: seen only while it uses them, and not part of its size.
  built.push(...renderBiotaProps_add(rig, plan).map(renderSpeciesPlan_solid));
  renderBiotaRig_scale(rig, lift, scale);
  renderBiotaPose_reset(rig);
  renderBiotaPose_solve(rig);
  const bones = [...new Set(built.map(({ solid }) => solid.bone ?? 0))];
  const geometries = renderBiotaSolid_GROUPS.map((_, tone) => {
    const list = built.filter(({ solid }) => solid.color === tone).map(({ solid, geometry }) => {
      const bone = new Float32Array(geometry.getAttribute('position').count).fill(bones.indexOf(solid.bone ?? 0));
      if (plan.glow) renderBiotaGlow_attribute(geometry, solid);
      return geometry.setAttribute('biotaBone', new THREE.BufferAttribute(bone, 1));
    });
    return list.length ? mergeGeometries(list).translate(0, lift, 0).scale(scale, scale, scale) : null;
  });
  const spots = plan.glow ? renderBiotaGlow_spots(kept, plan.glow) : [];
  let halo: THREE.BufferGeometry | null = null;
  if (spots.length) {
    halo = renderGlow_build(spots.map((spot) => ({ ...spot, at: spot.at.setY(spot.at.y + lift).multiplyScalar(scale), radius: spot.radius * scale }))).geometry;
    halo.setAttribute('biotaBone', new THREE.Float32BufferAttribute(spots.flatMap((spot) => new Array<number>(renderGlow_CORNERS).fill(bones.indexOf(spot.bone))), 1));
  }
  return { bake: renderBiotaBake_make(rig, bones), geometries, halo };
}

/** `hue` 0..359, `size` in world units: as the look says, so that things and drawings agree. */
export function renderSpeciesPlan_build(plan: RenderBiotaSpinePlan, hue: number, size: number): THREE.Object3D {
  const { bake, geometries, halo } = renderSpeciesPlan_bake(plan, size);
  const skin = new THREE.Color().setHSL(hue / 360, 0.6, 0.5);
  const colors = [skin.getHex(), skin.clone().multiplyScalar(0.55).getHex(), 0xf4f1e6, 0x1b1a20];
  const object = new THREE.Group();
  const depth = renderBiotaSkin_depth(bake);
  geometries.forEach((geometry, tone) => {
    if (!geometry) return;
    // Its own copy: each batch keeps its individuals' motions with the shape.
    const mesh = new THREE.Mesh(geometry.clone(), renderBiotaSkin_material(colors[tone], bake, plan.glow));
    mesh.customDepthMaterial = depth;
    mesh.userData.posed = true;
    mesh.name = renderBiotaSolid_GROUPS[tone];
    object.add(mesh);
  });
  if (halo) {
    const mesh = new THREE.Mesh(halo.clone(), renderBiotaSkin_halo(bake));
    mesh.raycast = () => {};
    mesh.frustumCulled = false; // its corners are only spread out in the shader
    Object.assign(mesh.userData, { posed: true, noShadowCast: true, noBounds: true, overlay: true });
    mesh.name = 'glow';
    object.add(mesh);
  }
  return object;
}
