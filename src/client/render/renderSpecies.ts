// @file Generated species' models from their look numbers: one body plus as many solids as their level allows, merged into three materials.
//
// Placeholder designs until species are designed in the labs. Tied life: a trunk with leaves, bulbs or petals. Free
// life by where it lives: walker (legs), flyer (wings), swimmer (fins). `shape` picks the body, `seed` the arrangement,
// `parts` how many solids (LIFE.md §13: level 1 1–3, level 2 3–8, level 3 8–16). Local +Y up, +Z facing, feet at 0.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { RenderBiotaSpinePlan } from './renderBiotaSpine';
import { renderModel_material, renderModel_smooth } from './renderModel';
import { renderSpeciesPlan_build } from './renderSpeciesPlan';

export type RenderSpeciesKind = 'tied' | 'walker' | 'flyer' | 'swimmer';

/** How a generated species looks (numbers from its genome). */
export interface RenderSpeciesLook {
  /** Body: 0 blob, 1 spiky, 2 tall, 3 flat, 4 long. */
  shape: number;
  /** 0..359 */
  hue: number;
  /** World units. */
  size: number;
  /** How many solids (default 1), and the seed of their arrangement. */
  parts?: number;
  seed?: number;
  kind?: RenderSpeciesKind;
  /** Its parametric body, for those of an ecosystem: then only hue and size of the rest count. */
  plan?: RenderBiotaSpinePlan;
}

/** Material groups: skin, a second color, eyes. The labs show these names on hover. */
type RenderSpeciesGroup = 'body' | 'accent' | 'eyes';

interface RenderSpeciesBuild {
  groups: Record<RenderSpeciesGroup, THREE.BufferGeometry[]>;
  count: number;
}

export function renderSpecies_build(look: RenderSpeciesLook): THREE.Object3D {
  if (look.plan) return renderSpeciesPlan_build(look.plan, look.hue, look.size);
  const kind = look.kind ?? 'walker';
  const parts = Math.max(1, look.parts ?? 1);
  const rand = renderSpecies_random(look.seed ?? 1);
  const build: RenderSpeciesBuild = { groups: { body: [], accent: [], eyes: [] }, count: 0 };
  // Every solid is made in the order it matters; those past `parts` are left out.
  const renderSpecies_add = (group: RenderSpeciesGroup, geometry: THREE.BufferGeometry, x: number, y: number, z: number, turn: [number, number, number] = [0, 0, 0], stretch: [number, number, number] = [1, 1, 1]): void => {
    if (build.count++ >= parts) return;
    geometry.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...stretch)));
    build.groups[group].push(renderModel_smooth(geometry));
  };
  if (kind === 'tied') renderSpecies_tied(look, rand, renderSpecies_add);
  else renderSpecies_free(look, kind, parts, rand, renderSpecies_add);

  const colors: Record<RenderSpeciesGroup, number> = {
    body: new THREE.Color().setHSL(look.hue / 360, 0.6, 0.5).getHex(),
    accent: new THREE.Color().setHSL(((look.hue + 40 + rand() * 120) % 360) / 360, 0.55, 0.42).getHex(),
    eyes: 0x15151c,
  };
  const object = new THREE.Group();
  for (const group of ['body', 'accent', 'eyes'] as const) {
    if (build.groups[group].length === 0) continue;
    const mesh = new THREE.Mesh(mergeGeometries(build.groups[group]), renderModel_material(colors[group]));
    mesh.name = group;
    object.add(mesh);
  }
  return object;
}

type RenderSpeciesAdd = (group: RenderSpeciesGroup, geometry: THREE.BufferGeometry, x: number, y: number, z: number, turn?: [number, number, number], stretch?: [number, number, number]) => void;

/** A trunk (or a low bulb), then leaves, bulbs or petals going up around it. */
function renderSpecies_tied(look: RenderSpeciesLook, rand: () => number, add: RenderSpeciesAdd): void {
  const s = look.size;
  const flat = look.shape === 3;
  const height = flat ? s * 0.14 : look.shape === 2 ? s * 1.6 : s;
  if (flat) add('body', new THREE.CylinderGeometry(s * 0.6, s * 0.5, height, 7), 0, height / 2, 0);
  else if (look.shape === 1) add('body', new THREE.OctahedronGeometry(s * 0.5, 0), 0, s * 0.5, 0);
  else if (look.shape === 2) add('body', new THREE.ConeGeometry(s * 0.25, height, 5), 0, height / 2, 0);
  else add('body', new THREE.IcosahedronGeometry(s * 0.45, 1), 0, s * 0.45, 0);
  const bulbs = rand() < 0.5;
  const turn = rand() * 6.28;
  for (let i = 0; i < 15; i++) {
    const angle = turn + i * 2.4; // the golden angle: leaves never line up
    const up = height * (0.25 + 0.7 * ((i * 0.37 + rand() * 0.2) % 1));
    const out = s * (flat ? 0.45 : 0.3);
    const r = s * (0.1 + rand() * 0.1);
    if (bulbs) add('accent', new THREE.IcosahedronGeometry(r, 1), Math.sin(angle) * out, up, Math.cos(angle) * out);
    else add('accent', new THREE.ConeGeometry(r * 0.7, s * 0.45, 4), Math.sin(angle) * out, up + s * 0.1, Math.cos(angle) * out, [0.9 * Math.cos(angle), 0, -0.9 * Math.sin(angle)], [1, 1, 0.5]);
  }
}

/** Body, then what its kind needs to move, head and eyes, and ornaments with what is left. */
function renderSpecies_free(look: RenderSpeciesLook, kind: RenderSpeciesKind, parts: number, rand: () => number, add: RenderSpeciesAdd): void {
  const s = look.size;
  const stretch: [number, number, number] = look.shape === 2 ? [0.7, 1.3, 0.7] : look.shape === 3 ? [1.2, 0.5, 1.2] : look.shape === 4 || kind === 'swimmer' ? [0.7, 0.7, 1.4] : [1, 1, 1];
  const r = s * 0.32;
  const legs = kind === 'walker' && parts >= 3 ? (parts >= 8 ? (rand() < 0.5 ? 2 : 6) : parts >= 5 ? 4 : 2) : 0;
  const lift = legs ? s * 0.32 : 0;
  const y = lift + r * stretch[1];
  add('body', look.shape === 1 ? new THREE.OctahedronGeometry(r * 1.15, 0) : new THREE.IcosahedronGeometry(r, 1), 0, y, 0, [0, 0, 0], stretch);
  const width = r * stretch[0];
  const length = r * stretch[2];
  for (let i = 0; i < legs; i++) {
    const side = i % 2 ? 1 : -1;
    const row = legs === 2 ? 0 : (Math.floor(i / 2) / (legs / 2 - 1)) * 2 - 1;
    add('body', new THREE.CylinderGeometry(s * 0.05, s * 0.06, y, 5), side * width * 0.65, y / 2, row * length * 0.6);
  }
  if (kind !== 'walker') {
    // Wings or fins: flat, one each side.
    const span = s * (kind === 'flyer' ? 0.55 : 0.28);
    for (const side of [-1, 1]) add('accent', new THREE.ConeGeometry(s * 0.2, span, 4), side * (width + span * 0.4), y, 0, [0, 0, -side * 1.45], [1, 1, 0.25]);
    if (kind === 'swimmer') add('accent', new THREE.ConeGeometry(s * 0.18, s * 0.35, 4), 0, y, -length - s * 0.1, [-Math.PI / 2, 0, 0], [0.25, 1, 1]);
  }
  const headed = parts >= 6;
  const headY = y + (headed ? r * stretch[1] * 0.8 : 0);
  const headZ = headed ? length * 0.8 : 0;
  const headR = headed ? s * 0.18 : r * 0.9;
  if (headed) add('body', new THREE.IcosahedronGeometry(headR, 1), 0, headY, headZ);
  for (const side of [-1, 1]) add('eyes', new THREE.IcosahedronGeometry(s * 0.04, 1), side * headR * 0.5, headY + headR * 0.3, headZ + (headed ? headR * 0.8 : length * 0.8));
  if (parts >= 8) {
    // Level 3: arms, to hold tools.
    for (const side of [-1, 1]) add('body', new THREE.CylinderGeometry(s * 0.035, s * 0.045, s * 0.4, 5), side * width, y, length * 0.4, [0.9, 0, side * 0.3]);
  }
  add('body', new THREE.ConeGeometry(s * 0.08, s * 0.35, 5), 0, y, -length - s * 0.08, [-Math.PI / 2 - 0.3, 0, 0]);
  for (let i = 0; i < 6; i++) add('accent', new THREE.ConeGeometry(s * 0.05, s * 0.18, 4), 0, y + r * stretch[1] * (1 - 0.1 * Math.abs(i - 2)), length * (0.5 - i * 0.22));
}

/** A small seeded dice 0..1 (drawing only). */
function renderSpecies_random(seed: number): () => number {
  let x = (seed * 2654435761) >>> 0 || 1;
  return () => {
    x ^= x << 13;
    x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
    return x / 4294967296;
  };
}
