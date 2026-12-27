// @file Grass fields cut into chunks on the sphere, so the chunks behind the eye's horizon are left out of the drawn range (decision 0043).
//
// A field's tufts are stored by chunk (CHUNKS² patches per cube face): `source` keeps every tuft's matrix, chunk after
// chunk; each frame renderGrassChunks_view packs the chunks over the horizon to the front of the mesh, only when that
// set of chunks changed: those near the viewer first (the shadow map draws just them), then those near the eye (drawn in
// full), then the far ones (drawn simple). Nothing over the horizon is ever
// left out. Used for the entered CB's field (renderGrass).
import * as THREE from 'three';
import { renderBiota_drawn, renderBiota_overHorizon } from './renderBiota';
import { type RenderGrassModel, renderGrassModel_FAR } from './renderGrassModel';
import { renderQuality_on } from './renderQuality';
import type { RenderTerrainInput } from './renderTerrain';
import { renderTerrain_cellDirection } from './renderTerrain';
import { renderUpload_first } from './renderUpload';

/** Chunks per cube-face edge: 6 faces × CHUNKS² patches of the sphere. */
const CHUNKS = 6;
const COUNT = 6 * CHUNKS * CHUNKS;
/** Added to a chunk's highest root: the tallest tuft (world units). */
const TUFT_REACH = 2;

/** A CB's grass: all its tufts by chunk (`source`, 16 floats each, and their `kind`), the drawn ones packed in `all`. */
export interface RenderGrassChunksField {
  all: THREE.InstancedMesh;
  source: Float32Array;
  kind: Float32Array;
  /** 1 for every other tuft of a cell, its first included: those toaster quality draws. */
  first: Uint8Array;
  /** Chunk c's tufts are source instances ranges[c] .. ranges[c + 1] - 1. */
  ranges: Int32Array;
  /** Tufts packed at the front that may cast a shadow (renderGrassChunks_near). */
  near: number;
  /** Tufts packed at the front that the eye sees up close: drawn in full, the rest simple (renderGrassModel). */
  full: number;
  /** Per chunk the ball round its tufts' roots (x, y, z, radius). */
  balls: Float32Array;
  model: RenderGrassModel;
}

/** Per cell its chunk; per chunk its middle direction (x, y, z), angular radius and highest point; the CB's lowest ground. */
export interface RenderGrassChunks {
  of: Int32Array;
  center: Float32Array;
  spread: Float32Array;
  far: Float32Array;
  ground: number;
}

interface RenderGrassChunksView extends RenderGrassChunks {
  group: THREE.Group;
  field: RenderGrassChunksField;
  /** Per chunk last time: 3 near the viewer (may cast), 2 near the eye, 1 over the horizon, 0 none of them; fresh = never packed yet. */
  shown: Uint8Array;
  fresh: boolean;
  /** Packed for toaster quality: every other tuft, all simple. */
  thin: boolean;
}

/** The entered CB's field. */
let entered: RenderGrassChunksView | null = null;
const eyeLocal = new THREE.Vector3();
const middle = new THREE.Vector3();
/** Chunks near this way (within the angle; 0 = none) come first: the tufts that cast. */
const nearWay = new THREE.Vector3();
let nearAngle = 0;
/** Tufts drawn per kind, for the biota table (a CB has at most three kinds). */
const drawn = [0, 0, 0];

/** Cuts a field (`kind` per cell, 0 = no grass) into chunks by each cell's up direction on a cube. */
export function renderGrassChunks_build(world: RenderTerrainInput, kind: Uint8Array): RenderGrassChunks {
  const of = new Int32Array(kind.length);
  const sum = new Float32Array(COUNT * 3);
  const far = new Float32Array(COUNT);
  const ups: THREE.Vector3[] = [];
  let ground = Infinity;
  for (let c = 0; c < kind.length; c++) {
    const height = world.radius + world.ground[c] * world.zUnitSize;
    ground = Math.min(ground, height);
    const up = renderTerrain_cellDirection(world, c);
    ups.push(up);
    const ax = Math.abs(up.x), ay = Math.abs(up.y), az = Math.abs(up.z);
    const axis = ax >= ay && ax >= az ? 0 : ay >= az ? 1 : 2;
    const major = axis === 0 ? up.x : axis === 1 ? up.y : up.z;
    const [u, v] = axis === 0 ? [up.y, up.z] : axis === 1 ? [up.x, up.z] : [up.x, up.y];
    const renderGrassChunks_step = (q: number) => Math.min(CHUNKS - 1, Math.floor(((q / Math.abs(major) + 1) / 2) * CHUNKS));
    const id = ((axis * 2 + (major < 0 ? 1 : 0)) * CHUNKS + renderGrassChunks_step(u)) * CHUNKS + renderGrassChunks_step(v);
    of[c] = id;
    if (kind[c] === 0) continue;
    sum[id * 3] += up.x;
    sum[id * 3 + 1] += up.y;
    sum[id * 3 + 2] += up.z;
    far[id] = Math.max(far[id], height + TUFT_REACH);
  }
  const center = new Float32Array(COUNT * 3);
  for (let i = 0; i < COUNT; i++) {
    const v = middle.set(sum[i * 3], sum[i * 3 + 1], sum[i * 3 + 2]);
    if (v.lengthSq() > 0) v.normalize();
    center.set([v.x, v.y, v.z], i * 3);
  }
  const spread = new Float32Array(COUNT);
  const tuftAngle = 0.3 / world.radius; // tufts sit up to 0.22 from their cell's middle
  for (let c = 0; c < kind.length; c++) {
    if (kind[c] === 0) continue;
    const id = of[c];
    const along = ups[c].x * center[id * 3] + ups[c].y * center[id * 3 + 1] + ups[c].z * center[id * 3 + 2];
    spread[id] = Math.max(spread[id], Math.acos(Math.min(1, along)) + tuftAngle);
  }
  return { of, center, spread, far, ground: ground === Infinity ? world.radius : ground };
}

/** The grassy cells in chunk order, so each chunk's tufts are one run, and where each chunk's run starts given `count` tufts per cell. */
export function renderGrassChunks_order(chunks: RenderGrassChunks, kind: Uint8Array, count: Uint8Array): { order: number[]; ranges: Int32Array } {
  const order: number[] = [];
  for (let c = 0; c < kind.length; c++) if (kind[c] > 0) order.push(c);
  order.sort((a, b) => chunks.of[a] - chunks.of[b] || a - b);
  const ranges = new Int32Array(COUNT + 1);
  let i = 0;
  let next = 0;
  for (const c of order) {
    while (next <= chunks.of[c]) ranges[next++] = i;
    i += count[c];
  }
  while (next <= COUNT) ranges[next++] = i;
  return { order, ranges };
}

/** Culls this field from now on: the entered CB's (replaces the last one; null = none). */
export function renderGrassChunks_track(group: THREE.Group | null, field: RenderGrassChunksField | null, chunks: RenderGrassChunks | null): void {
  entered = group && field && chunks ? { ...chunks, group, field, shown: new Uint8Array(COUNT), fresh: true, thin: false } : null;
  nearAngle = 0;
}

/** Chunks reaching within `angle` of the way `toward` (unit, the field's frame) are packed first from the next view on; angle 0 = none. */
export function renderGrassChunks_near(toward: THREE.Vector3 | null, angle: number): void {
  nearAngle = toward ? angle : 0;
  if (toward) nearWay.copy(toward);
}

/**
 * Each frame, after the camera moved (`eye` in world space): the chunks near the viewer, then the others over the eye's
 * horizon, are packed to the front of the mesh and drawn; the rest left out.
 */
export function renderGrassChunks_view(eye: THREE.Vector3): void {
  if (entered) renderGrassChunks_cull(entered, eye);
}

/** Per chunk the ball round its tufts' roots, from their matrices in chunk order. */
export function renderGrassChunks_balls(source: Float32Array, ranges: Int32Array): Float32Array {
  const balls = new Float32Array(COUNT * 4);
  const box = new THREE.Box3();
  for (let i = 0; i < COUNT; i++) {
    if (ranges[i + 1] === ranges[i]) continue;
    box.makeEmpty();
    for (let t = ranges[i]; t < ranges[i + 1]; t++) box.expandByPoint(middle.fromArray(source, t * 16 + 12));
    box.getCenter(middle).toArray(balls, i * 4);
    balls[i * 4 + 3] = box.max.distanceTo(middle);
  }
  return balls;
}

/** Some tuft of the chunk may not have its simple shape yet. */
function renderGrassChunks_isClose(balls: Float32Array, i: number, eye: THREE.Vector3): boolean {
  return Math.hypot(balls[i * 4] - eye.x, balls[i * 4 + 1] - eye.y, balls[i * 4 + 2] - eye.z) < renderGrassModel_FAR + balls[i * 4 + 3];
}

function renderGrassChunks_cull(view: RenderGrassChunksView, eye: THREE.Vector3): void {
  view.group.updateWorldMatrix(true, false);
  const local = view.group.worldToLocal(eyeLocal.copy(eye));
  const distance = local.length();
  const thin = !renderQuality_on('allTufts');
  let changed = view.fresh || view.thin !== thin;
  view.thin = thin;
  for (let i = 0; i < COUNT; i++) {
    if (view.far[i] === 0) continue; // no grass in it
    middle.set(view.center[i * 3], view.center[i * 3 + 1], view.center[i * 3 + 2]);
    const isNear = nearAngle > 0 && Math.acos(Math.min(1, middle.dot(nearWay))) < nearAngle + view.spread[i];
    const over = isNear ? 3 : !renderBiota_overHorizon(local, distance, middle, view.far[i], view.ground, view.spread[i]) ? 0 : renderGrassChunks_isClose(view.field.balls, i, local) ? 2 : 1;
    if (over !== view.shown[i]) changed = true;
    view.shown[i] = over;
  }
  view.field.model.eye.value.set(eye.x, eye.y, eye.z, 1);
  if (!changed) return;
  view.fresh = false;
  const { all, source, kind, first, ranges } = view.field;
  const to = all.instanceMatrix.array as Float32Array;
  const kinds = all.geometry.getAttribute('kind') as THREE.InstancedBufferAttribute;
  let n = 0;
  for (const wanted of [3, 2, 1]) {
    for (let i = 0; i < COUNT; i++) {
      const from = ranges[i];
      const end = ranges[i + 1];
      if (view.shown[i] !== wanted || end === from) continue;
      if (thin) {
        for (let t = from; t < end; t++) {
          if (!first[t]) continue;
          to.set(source.subarray(t * 16, t * 16 + 16), n * 16);
          (kinds.array as Float32Array)[n++] = kind[t];
        }
        continue;
      }
      to.set(source.subarray(from * 16, end * 16), n * 16);
      (kinds.array as Float32Array).set(kind.subarray(from, end), n);
      n += end - from;
    }
    if (wanted === 3) view.field.near = n;
    if (wanted === 2) view.field.full = view.field.model.full.value = thin ? 0 : n;
  }
  all.count = n;
  renderUpload_first(n, all.instanceMatrix, kinds);
  drawn.fill(0);
  for (let i = 0; i < n; i++) drawn[(kinds.array as Float32Array)[i]]++;
  drawn.forEach((tufts, k) => renderBiota_drawn(`grass:${k}`, tufts));
}
