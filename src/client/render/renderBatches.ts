// @file Draws every thing lying in the world as instanced meshes: one draw call per mesh part of a type, whatever the count.
//
// Each thing keeps a transform-only Object3D (position, rotation, scale; not in the scene) so the camera, bubbles and
// smoothing work as before. A type's instance matrices are rewritten only when one of its things moved (dirty) or the
// set of things changed: most things lie still, so most frames upload nothing.
// Things behind the eye's horizon (as the camera was last frame) are left out (decision 0043); each type's cost is
// recorded in renderBiota.
import * as THREE from 'three';
import { renderBiota_clear, renderBiota_drawn, renderBiota_overHorizon, renderBiota_set, renderBiota_triangles } from './renderBiota';
import type { RenderBiotaSkinPose } from './renderBiotaSkin';
import { renderBiotaSkin_room, renderBiotaSkin_send, renderBiotaSkin_write } from './renderBiotaSkin';
import { renderLight_solidCaster } from './renderLight';
import { renderPlainShape_use } from './renderPlainShape';
import { renderQuality_on } from './renderQuality';
import { renderStill_hold } from './renderStill';
import type { RenderShapesLook } from './renderShapes';
import { renderShapes_build } from './renderShapes';
import { type RenderKindsKind, renderKinds_build, renderKinds_is } from './renderKinds';

interface RenderBatchesPart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material | THREE.Material[];
  /** The part's place inside the thing (origin at its feet). */
  matrix: THREE.Matrix4;
  castShadow: boolean;
  /** What it writes into shadow maps when not three's default (grass: bent by the wind). */
  customDepthMaterial?: THREE.Material;
}

interface RenderBatchesBatch {
  parts: RenderBatchesPart[];
  meshes: THREE.InstancedMesh[];
  capacity: number;
  /** The things drawn last time, in instance order. */
  shown: THREE.Object3D[];
  /** Drawn with few triangles (toaster quality). */
  plain: boolean;
}

/** The shapes whose individuals move by themselves (renderBiotaSkin). */
const renderBatches_posed = (batch: RenderBatchesBatch): THREE.BufferGeometry[] => batch.parts.filter((part) => part.geometry.hasAttribute('biotaBone')).map((part) => part.geometry);

const batches = new Map<string, RenderBatchesBatch>();
/** The run's batches, built once (renderBatches_prepare, or when first needed) and kept over landings: by type, those with kinds of their CB by CB too. */
const stock = new Map<string, RenderBatchesBatch>();
/** The entered CB's key; '' = nothing is kept (labs). */
let cb = '';
const work = new THREE.Matrix4();
/** Instanced meshes are never culled as a whole and test all instances when the camera ray checks them. */
const everywhere = new THREE.Sphere(new THREE.Vector3(), 1e5);
let parent: THREE.Object3D;
let looks = new Map<string, RenderShapesLook>();
/** Added to a thing's height over the center: the tallest lying thing (world units). */
const THING_REACH = 3;
/** The eye in the batches' frame and the CB's lowest ground (renderBatches_view); null = no culling. */
let eye: THREE.Vector3 | null = null;
let ground = 0;
const toward = new THREE.Vector3();

/** After the camera moved: where the eye is (world space) and the lowest ground radius; next frame culls by it. */
export function renderBatches_view(world: THREE.Vector3 | null, lowest: number): void {
  if (!world || !parent) {
    eye = null;
    return;
  }
  parent.updateWorldMatrix(true, false);
  eye = parent.worldToLocal((eye ?? new THREE.Vector3()).copy(world));
  ground = lowest;
}

/** The eye in the things' frame, as last seen; null = no culling. */
export const renderBatches_eye = (): THREE.Vector3 | null => eye;

/** A type's place in the stock: kinds (`role~kind`) are each CB's own, everything else is the same all over the run. */
const renderBatches_stockKey = (typeKey: string, key: string): string => (renderKinds_is(typeKey) ? `${key}|${typeKey}` : typeKey);

/**
 * Builds a type's instanced meshes ahead, room for `count`, under `holder` until things of it are drawn. `kind`: another
 * CB's kind (the entered one's are found by the key).
 */
export function renderBatches_prepare(typeKey: string, key: string, count: number, look: RenderShapesLook | undefined, holder: THREE.Object3D, kind?: RenderKindsKind): void {
  const at = renderBatches_stockKey(typeKey, key);
  if (stock.has(at)) return;
  const batch: RenderBatchesBatch = { parts: renderBatches_parts(kind ? renderKinds_build(kind) : renderShapes_build(typeKey, look)), meshes: [], capacity: 0, shown: [], plain: false };
  renderBatches_detail(batch);
  renderBatches_grow(batch, count, holder);
  stock.set(at, batch);
}

/** Frees the kept batches (another run). Their materials are shared (renderModel): kept. */
export function renderBatches_forget(): void {
  for (const batch of stock.values()) {
    for (const mesh of batch.meshes) (mesh.removeFromParent(), mesh.dispose());
    for (const part of batch.parts) (part.geometry.dispose(), renderBatches_freeOwn(part));
  }
  stock.clear();
  batches.clear();
}

/** Clears all batches (new planet, or new species looks); `key`: the CB's, its batches kept for the run. */
export function renderBatches_init(scene: THREE.Object3D, nextLooks: Map<string, RenderShapesLook>, key = ''): void {
  for (const batch of batches.values()) for (const mesh of batch.meshes) (parent ?? scene).remove(mesh);
  cb = key;
  batches.clear();
  renderBiota_clear('batch');
  parent = scene;
  looks = nextLooks;
  eye = null;
}

/** Each frame: every instanced thing, grouped by type. Types not listed draw nothing this frame. */
export function renderBatches_draw(items: readonly { typeKey: string; object: THREE.Object3D; dirty: boolean }[]): void {
  const byType = new Map<string, { objects: THREE.Object3D[]; dirty: boolean[] }>();
  const totals = new Map<string, number>();
  const eyeDistance = eye ? eye.length() : 0;
  for (const item of items) {
    totals.set(item.typeKey, (totals.get(item.typeKey) ?? 0) + 1);
    if (eye) {
      const distance = item.object.position.length();
      if (distance > 0 && !renderBiota_overHorizon(eye, eyeDistance, toward.copy(item.object.position).divideScalar(distance), distance + THING_REACH, ground)) {
        if (item.dirty) {
          item.object.updateMatrix();
          item.object.updateMatrixWorld(); // bubbles and the camera may still read it
        }
        continue;
      }
    }
    let list = byType.get(item.typeKey);
    if (!list) byType.set(item.typeKey, (list = { objects: [], dirty: [] }));
    list.objects.push(item.object);
    list.dirty.push(item.dirty);
  }
  for (const [typeKey, batch] of batches) {
    if (byType.has(typeKey)) continue;
    for (const mesh of batch.meshes) mesh.count = 0;
    batch.shown = [];
    renderBiota_drawn(`batch:${typeKey}`, 0, totals.get(typeKey) ?? 0);
  }
  for (const [typeKey, { objects, dirty }] of byType) {
    const batch = renderBatches_batch(typeKey, objects.length);
    renderBatches_detail(batch);
    renderBiota_drawn(`batch:${typeKey}`, objects.length, totals.get(typeKey) ?? 0);
    const same = batch.shown.length === objects.length && objects.every((o, i) => batch.shown[i] === o);
    let wrote = false;
    objects.forEach((object, i) => {
      if (same && !dirty[i]) return;
      object.updateMatrix();
      object.updateMatrixWorld(); // no parent: bubbles read matrixWorld
      batch.parts.forEach((part, j) => batch.meshes[j].setMatrixAt(i, work.multiplyMatrices(object.matrix, part.matrix)));
      wrote = true;
    });
    const [posed] = renderBatches_posed(batch);
    if (posed) renderBatches_pose(posed, objects, same);
    batch.shown = objects;
    if (!wrote) continue;
    for (const mesh of batch.meshes) {
      mesh.count = objects.length;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}

/** Its shapes in full or plain, by the quality now. */
function renderBatches_detail(batch: RenderBatchesBatch): void {
  const plain = !renderQuality_on('fullShapes');
  if (batch.plain === plain) return;
  batch.plain = plain;
  for (const part of batch.parts) renderPlainShape_use(part.geometry, plain);
}

/** A species' own materials (not the shared ones). */
function renderBatches_freeOwn({ material, customDepthMaterial }: RenderBatchesPart): void {
  if (Array.isArray(material) || !material.userData.own) return;
  material.dispose();
  customDepthMaterial?.dispose();
}

/** The motions of those that changed theirs, or of all when they are not the ones drawn before. */
function renderBatches_pose(geometry: THREE.BufferGeometry, objects: readonly THREE.Object3D[], same: boolean): void {
  let wrote = false;
  objects.forEach((object, i) => {
    const pose = object.userData.biotaPose as RenderBiotaSkinPose | undefined;
    if (!pose || (same && !pose.dirty)) return;
    renderBiotaSkin_write(geometry, i, pose);
    wrote = true;
  });
  if (wrote) renderBiotaSkin_send(geometry);
}

/** A type's parts as drawn (geometry, material, place in the thing); none before it was first drawn. */
export const renderBatches_shape = (typeKey: string): readonly Pick<RenderBatchesPart, 'geometry' | 'material' | 'matrix' | 'customDepthMaterial'>[] => batches.get(typeKey)?.parts ?? [];

/** One part of any species whose individuals move by themselves (to get its programs ready: renderContour). */
export const renderBatches_posedPart = (): RenderBatchesPart | undefined => [...batches.values()].flatMap((batch) => batch.parts).find((part) => part.customDepthMaterial && part.geometry.hasAttribute('biotaBone'));

/** The batch for a type, grown (doubled) when more instances are needed. */
function renderBatches_batch(typeKey: string, needed: number): RenderBatchesBatch {
  let batch = batches.get(typeKey);
  if (!batch) {
    batch = (cb ? stock.get(renderBatches_stockKey(typeKey, cb)) : undefined) ?? { parts: renderBatches_parts(renderShapes_build(typeKey, looks.get(typeKey))), meshes: [], capacity: 0, shown: [], plain: false };
    if (cb) stock.set(renderBatches_stockKey(typeKey, cb), batch);
    batch.shown = [];
    for (const mesh of batch.meshes) (parent.add(mesh), renderStill_hold(mesh)); // built ahead, or left at the last landing
    batches.set(typeKey, batch);
    renderBiota_set({
      key: `batch:${typeKey}`, family: 'batch', total: needed,
      triangles: batch.parts.reduce((sum, part) => sum + renderBiota_triangles(part.geometry), 0),
      draws: batch.parts.length, shadow: batch.parts.some((part) => part.castShadow),
    });
  }
  if (needed > batch.capacity) renderBatches_grow(batch, needed, parent);
  return batch;
}

/** New meshes under `under` with room for `needed` (at least twice the old room). */
function renderBatches_grow(batch: RenderBatchesBatch, needed: number, under: THREE.Object3D): void {
  for (const mesh of batch.meshes) {
    mesh.removeFromParent();
    mesh.dispose();
  }
  batch.capacity = Math.max(16, batch.capacity * 2, needed);
  batch.shown = []; // new meshes: every matrix must be written again
  renderBiotaSkin_room(renderBatches_posed(batch), batch.capacity);
  batch.meshes = batch.parts.map((part) => {
    const mesh = new THREE.InstancedMesh(part.geometry, part.material, batch.capacity);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    mesh.castShadow = part.castShadow;
    mesh.receiveShadow = true;
    if (part.customDepthMaterial) mesh.customDepthMaterial = part.customDepthMaterial;
    mesh.frustumCulled = false;
    mesh.boundingSphere = everywhere;
    under.add(mesh);
    renderStill_hold(mesh);
    return mesh;
  });
}

/** A type's mesh parts, from its shape. */
function renderBatches_parts(template: THREE.Object3D): RenderBatchesPart[] {
  template.updateMatrixWorld(true);
  const parts: RenderBatchesPart[] = [];
  template.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const material = mesh.material;
    const solid = (Array.isArray(material) ? material : [material]).every((m) => !m.transparent);
    const castShadow = solid && !mesh.userData.noShadowCast;
    if (castShadow) renderLight_solidCaster(material);
    parts.push({ geometry: mesh.geometry, material, matrix: mesh.matrixWorld.clone(), castShadow, customDepthMaterial: mesh.customDepthMaterial });
  });
  return parts;
}
