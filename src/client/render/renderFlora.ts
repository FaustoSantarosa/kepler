// @file A CB's trees and small things (fruit, berries, roots, wood, eggs, dust) from their numbers (gameFlora): a tree is a complex biota's body (renderBiotaBody) with its biggest solids, a small thing a bunch of chained solids with pieces on their sides. At rest, instanced by the hundred.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { renderBiotaBody_make } from './renderBiotaBody';
import type { RenderBiotaSolid } from './renderBiotaSolid';
import { renderBiotaSolid_GROUPS, renderBiotaSolid_build } from './renderBiotaSolid';
import type { RenderBiotaSpinePlan } from './renderBiotaSpine';
import { renderModel_material } from './renderModel';
import { renderSpeciesPlan_biggest } from './renderSpeciesPlan';
import { renderVariation_rand } from './renderVariation';

/** One kind, as the game gives it (gameFlora_kinds). Lengths in hundredths of a unit; colors: hue, saturation, light. */
export interface RenderFloraKind {
  role: string;
  material: string;
  archetype: string;
  height: number;
  maxWidth: number;
  first: number[];
  second: number[];
  plan: RenderBiotaSpinePlan | null;
  shape: Record<string, number> | null;
}

/** Solids a tree keeps, and sides of each solid of a tree and of a small thing. */
const TREE_SOLIDS = 80;
const TREE_SIDES = 5;
/** Thinnest a tree's solids get, against its size. */
const TWIG = 0.007;
const SMALL_SIDES = 7;

/** Origin at its feet (a tree's roots go below), +Y up; what lies, lies along X. */
export function renderFlora_build(kind: RenderFloraKind): THREE.Group {
  const solids = kind.plan ? renderFlora_tree(kind.plan) : renderFlora_small(kind.shape ?? {});
  const made = solids.map((solid) => ({ color: solid.color, geometry: renderBiotaSolid_build(solid) }));
  const box = new THREE.Box3();
  for (const { geometry } of made) {
    geometry.computeBoundingBox();
    box.union(geometry.boundingBox as THREE.Box3);
  }
  const group = new THREE.Group();
  if (box.isEmpty()) return group;
  const floor = kind.plan ? 0 : box.min.y;
  const wide = Math.max(box.max.x - box.min.x, box.max.z - box.min.z, 1e-4);
  const scale = Math.min(kind.height / 100 / Math.max(1e-4, box.max.y - floor), kind.maxWidth / 100 / wide);
  const colors = [renderFlora_color(kind.first), renderFlora_color(kind.second), 0xf4f1e6, 0x1b1a20];
  renderBiotaSolid_GROUPS.forEach((name, tone) => {
    const list = made.filter((one) => one.color === tone).map((one) => one.geometry);
    if (!list.length) return;
    const mesh = new THREE.Mesh(mergeGeometries(list).translate(0, -floor, 0).scale(scale, scale, scale), renderModel_material(colors[tone]));
    mesh.name = `${kind.role} (${kind.archetype}): ${name}`;
    group.add(mesh);
  });
  return group;
}

const renderFlora_color = ([hue, sat, light]: number[]): number => new THREE.Color().setHSL(hue / 360, sat / 100, light / 100).getHex();

/** Bark and leaves only: the eyes and dark openings of a biota's body are not for a tree. */
function renderFlora_tree(plan: RenderBiotaSpinePlan): RenderBiotaSolid[] {
  const { solids, rig } = renderBiotaBody_make(plan);
  const kept = renderSpeciesPlan_biggest(solids, rig, TREE_SOLIDS).filter((solid) => solid.color < 2);
  // A twig thinner than this is not seen, and its leaves would float.
  const thin = TWIG * Math.max(0, ...kept.map((solid) => Math.max(solid.from.length(), solid.to.length())));
  return kept.map((solid) => ({ ...solid, r0: Math.max(solid.r0, thin), r1: Math.max(solid.r1, thin / 2), sides: TREE_SIDES }));
}

/** Its solids, one body's thickness (`girth` %) and length (`length` %) against 1. */
function renderFlora_small(s: Record<string, number>): RenderBiotaSolid[] {
  const solids: RenderBiotaSolid[] = [];
  const rand = renderVariation_rand(s.seed ?? 1);
  const renderFlora_about = (): number => 0.85 + rand() * 0.3;
  const girth = (s.girth ?? 50) / 100;
  const bodies = Math.max(1, s.bodies ?? 1);
  for (let b = 0; b < bodies; b++) {
    const turn = ((b + rand() * 0.4) / bodies) * Math.PI * 2;
    const out = new THREE.Vector3(Math.cos(turn), 0, Math.sin(turn));
    const size = b === 0 ? 1 : renderFlora_about();
    // Several stand round the middle, leaning a little outward.
    const at = bodies > 1 ? out.clone().multiplyScalar(girth * (s.spread ?? 100) / 100) : new THREE.Vector3();
    const way = s.lies ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0).addScaledVector(out, bodies > 1 ? 0.25 : 0).normalize();
    const across = s.lies ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3().crossVectors(way, out).normalize();
    const links = Math.max(1, s.links ?? 1);
    const long = (((s.length ?? 100) / 100) * girth * size) / links;
    const path: { from: THREE.Vector3; to: THREE.Vector3; way: THREE.Vector3; r0: number; r1: number }[] = [];
    const renderFlora_radius = (t: number): number => (girth / 2) * size * (1 + ((s.taper ?? 100) / 100 - 1) * t);
    // Roots grow down: their thick end is up.
    for (let k = 0; k < links; k++) {
      if (k > 0) way.applyAxisAngle(across, THREE.MathUtils.degToRad((s.bend ?? 0) * (rand() < 0.5 && s.lies ? -1 : 1)));
      const to = at.clone().addScaledVector(way, long);
      path.push({ from: at.clone(), to, way: way.clone(), r0: renderFlora_radius(k / links), r1: renderFlora_radius((k + 1) / links) });
      at.copy(to);
    }
    for (const { from, to, r0, r1 } of path) solids.push({ from, to, r0, r1, form: s.form ?? 0, color: 0, sides: SMALL_SIDES });
    const sides = s.sides ?? 0;
    for (let k = 0; k < sides; k++) {
      const share = Math.min(0.999, Math.max(0, (s.sideAt ?? 50) / 100 + (s.sideAt < 95 && s.sideAt > 5 ? (rand() - 0.5) * 0.4 : 0))) * links;
      const link = path[Math.floor(share)];
      const from = link.from.clone().lerp(link.to, share % 1);
      const aside = new THREE.Vector3().crossVectors(link.way, Math.abs(link.way.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize().applyAxisAngle(link.way, ((k + rand() * 0.3) / sides) * Math.PI * 2);
      const wide = new THREE.Vector3().crossVectors(link.way, aside);
      const angle = THREE.MathUtils.degToRad(s.sideAngle ?? 60);
      const dir = link.way.clone().multiplyScalar(Math.cos(angle)).addScaledVector(aside, Math.sin(angle));
      const r = ((s.sideGirth ?? 15) / 100) * girth * size;
      solids.push({ from, to: from.clone().addScaledVector(dir, ((s.sideLength ?? 50) / 100) * girth * size * renderFlora_about()), r0: r, r1: r * 0.6, form: s.sideForm ?? 0, color: 1, flat: (s.sideFlat ?? 100) / 100, wide, sides: 5 });
    }
  }
  return solids;
}
