// @file What lies on a CB's ground by the hundred: lumps of matter (droppings, what is left of the dead), seeds and spores; one instanced mesh for each of the three, written again only when the list or the view changed.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { renderBiota_overHorizon, renderBiota_set, renderBiota_triangles } from './renderBiota';
import { renderBiotaWaste_SOLIDS } from './renderBiotaWaste';
import { renderSeeThrough_add } from './renderSeeThrough';
import { renderThingsPlace_ground } from './renderThingsPlace';
import { renderUpload_first } from './renderUpload';

export interface RenderLitterPile {
  what: 'matter' | 'seed' | 'spore';
  cell: number;
  layer: number;
  z: number;
  count: number;
  material: string;
  hue: number;
  /** Of the species it will be, in hundredths of a world unit. */
  size: number;
}

const KINDS = ['matter', 'seed', 'spore'] as const;
/** Lumps shown of a pile at most; how far from the cell's middle things lie (world units). */
const [MOST_LUMPS, SPREAD] = [4, 0.15];
/** Radius of a lump; of a seed or a spore: a share of its species' size, between these. */
const [LUMP, SEED, SEEDS] = [0.05, 0.07, [0.04, 0.1]] as const;
/** Seconds a change waits: the ecosystem has already made its step, but its animals are still showing it (they walk there, eat, then leave something). */
const LATE = 2.5;
/** What is behind the horizon is worked out again when the eye has moved this far. */
const MOVED = 0.6;

interface RenderLitterItem {
  matrix: THREE.Matrix4;
  color: THREE.Color;
  toward: THREE.Vector3;
  far: number;
}

let meshes: THREE.InstancedMesh[] = [];
let items: RenderLitterItem[][] = [[], [], []];
let waiting: { list: readonly RenderLitterPile[]; at: number }[] = [];
let given: readonly RenderLitterPile[] | null = null;
let clock = 0;
let fresh = false;
const seenFrom = new THREE.Vector3();
const [turn, scale, offset, up] = [new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(0, 1, 0)];

/** For a CB just entered; its ground comes with the first list. */
export function renderLitter_init(parent: THREE.Object3D): void {
  if (!meshes.length) meshes = [renderLitter_lump(), renderLitter_seed(), renderLitter_spore()].map((shape, i) => renderLitter_mesh(shape, KINDS[i], 64));
  for (const mesh of meshes) (parent.add(mesh), (mesh.count = 0));
  [items, waiting, given, fresh] = [[[], [], []], [], null, false];
}

/** A little flat below, so that it lies. */
const renderLitter_lump = (): THREE.BufferGeometry => new THREE.IcosahedronGeometry(1, 0).scale(1, 0.65, 0.85).translate(0, 0.4, 0);
/** A drop on its side, pointed at one end. */
const renderLitter_seed = (): THREE.BufferGeometry => mergeGeometries([new THREE.SphereGeometry(1, 6, 4), new THREE.ConeGeometry(0.85, 1.6, 6, 1, true).translate(0, 1.2, 0)]).rotateZ(1.3).translate(0, 0.8, 0);
/** Three little balls together. */
const renderLitter_spore = (): THREE.BufferGeometry => mergeGeometries([[0, 0.7, 0, 0.7], [0.9, 0.45, 0.3, 0.45], [-0.3, 0.4, 0.85, 0.4]].map(([x, y, z, r]) => new THREE.IcosahedronGeometry(r, 0).translate(x, y, z)));

function renderLitter_mesh(geometry: THREE.BufferGeometry, name: string, room: number): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, renderSeeThrough_add(new THREE.MeshStandardMaterial({ roughness: 0.85 })), room);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(room * 3), 3).setUsage(THREE.DynamicDrawUsage);
  Object.assign(mesh, { name: `litter:${name}`, frustumCulled: false, receiveShadow: true, count: 0 });
  return mesh;
}

/** Each frame. `list`: the same array until it changes; null: none is seen (from space). `eye`: in the CB's frame; `ground`: its lowest radius. */
export function renderLitter_update(list: readonly RenderLitterPile[] | null, eye: THREE.Vector3, ground: number, dt: number): void {
  if (!meshes.length) return;
  clock += dt;
  for (const mesh of meshes) mesh.visible = !!list;
  if (!list) return;
  if (list !== given) {
    waiting.push({ list, at: clock + (given ? LATE : 0) });
    given = list;
  }
  let next: readonly RenderLitterPile[] | null = null;
  while (waiting.length && waiting[0].at <= clock) next = waiting.shift()!.list;
  if (next) renderLitter_place(next);
  if (!fresh && eye.distanceToSquared(seenFrom) < MOVED * MOVED) return;
  fresh = false;
  seenFrom.copy(eye);
  renderLitter_write(eye, ground);
}

/** Repeatable per place, so that nothing jumps when something else changes. */
const renderLitter_dice = (seed: number, salt: number): number => {
  const x = Math.sin(seed * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

function renderLitter_place(list: readonly RenderLitterPile[]): void {
  items = [[], [], []];
  fresh = true;
  for (const pile of list) {
    const kind = KINDS.indexOf(pile.what);
    const [h, s, l] = renderBiotaWaste_SOLIDS[pile.material] ?? renderBiotaWaste_SOLIDS.dung;
    const color = pile.what === 'matter' ? new THREE.Color().setHSL(h / 360, s / 100, l / 100) : new THREE.Color().setHSL(pile.hue / 360, 0.55, pile.what === 'seed' ? 0.4 : 0.68);
    const pose = renderThingsPlace_ground({ cell: pile.cell, layer: pile.layer, z: pile.z, facing: 0 });
    for (let k = 0; k < Math.min(MOST_LUMPS, pile.count); k++) {
      const seed = pile.cell * 31 + pile.layer * 7 + kind * 3 + k * 17 + (h + s) * (kind ? 0 : 1);
      const angle = renderLitter_dice(seed, 1) * Math.PI * 2;
      const away = SPREAD * Math.sqrt(renderLitter_dice(seed, 2));
      const r = pile.what === 'matter' ? LUMP * (0.7 + 0.8 * renderLitter_dice(seed, 3)) : Math.min(SEEDS[1], Math.max(SEEDS[0], (pile.size / 100) * SEED));
      const at = offset.set(Math.cos(angle) * away, 0, Math.sin(angle) * away).applyQuaternion(pose.quaternion).add(pose.position);
      const matrix = new THREE.Matrix4().compose(at, turn.setFromAxisAngle(up, renderLitter_dice(seed, 4) * 6.3).premultiply(pose.quaternion), scale.setScalar(r));
      const far = at.length();
      items[kind].push({ matrix, color, toward: at.clone().divideScalar(far), far: far + r * 2 });
    }
  }
}

function renderLitter_write(eye: THREE.Vector3, ground: number): void {
  const distance = eye.length();
  items.forEach((list, kind) => {
    if (list.length > meshes[kind].instanceMatrix.count) renderLitter_grow(kind, list.length);
    const mesh = meshes[kind];
    let shown = 0;
    for (const { matrix, color, toward, far } of list) {
      if (!renderBiota_overHorizon(eye, distance, toward, far, ground)) continue;
      mesh.setMatrixAt(shown, matrix);
      mesh.setColorAt(shown++, color);
    }
    mesh.count = shown;
    renderUpload_first(shown, mesh.instanceMatrix, mesh.instanceColor);
    renderBiota_set({ key: `batch:${mesh.name}`, family: 'batch', triangles: renderBiota_triangles(mesh.geometry), draws: 1, shadow: false, total: list.length, drawn: shown });
  });
}

function renderLitter_grow(kind: number, needed: number): void {
  const old = meshes[kind];
  meshes[kind] = renderLitter_mesh(old.geometry, KINDS[kind], Math.max(needed, old.instanceMatrix.count * 2));
  old.parent?.add(meshes[kind]);
  old.removeFromParent();
  old.dispose();
  (old.material as THREE.Material).dispose();
}
