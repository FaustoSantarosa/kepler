// @file Draws every thing lying in the world as instanced meshes: one draw call per mesh part of a type, whatever the count.
//
// Each thing keeps a transform-only Object3D (position, rotation, scale; not in the scene) so the camera, bubbles and
// smoothing work as before. A type's instance matrices are rewritten only when one of its things moved (dirty) or the
// set of things changed: most things lie still, so most frames upload nothing.
import * as THREE from 'three';
import { renderLight_solidCaster } from './renderLight';
import type { RenderShapesLook } from './renderShapes';
import { renderShapes_build } from './renderShapes';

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
}

const batches = new Map<string, RenderBatchesBatch>();
const work = new THREE.Matrix4();
/** Instanced meshes are never culled as a whole and test all instances when the camera ray checks them. */
const everywhere = new THREE.Sphere(new THREE.Vector3(), 1e5);
let parent: THREE.Object3D;
let looks = new Map<string, RenderShapesLook>();

/** Clears all batches (new planet, or new species looks). */
export function renderBatches_init(scene: THREE.Object3D, nextLooks: Map<string, RenderShapesLook>): void {
  for (const batch of batches.values()) for (const mesh of batch.meshes) (parent ?? scene).remove(mesh);
  batches.clear();
  parent = scene;
  looks = nextLooks;
}

/** Each frame: every instanced thing, grouped by type. Types not listed draw nothing this frame. */
export function renderBatches_draw(items: readonly { typeKey: string; object: THREE.Object3D; dirty: boolean }[]): void {
  const byType = new Map<string, { objects: THREE.Object3D[]; dirty: boolean[] }>();
  for (const item of items) {
    let list = byType.get(item.typeKey);
    if (!list) byType.set(item.typeKey, (list = { objects: [], dirty: [] }));
    list.objects.push(item.object);
    list.dirty.push(item.dirty);
  }
  for (const [typeKey, batch] of batches) {
    if (byType.has(typeKey)) continue;
    for (const mesh of batch.meshes) mesh.count = 0;
    batch.shown = [];
  }
  for (const [typeKey, { objects, dirty }] of byType) {
    const batch = renderBatches_batch(typeKey, objects.length);
    const same = batch.shown.length === objects.length && objects.every((o, i) => batch.shown[i] === o);
    let wrote = false;
    objects.forEach((object, i) => {
      if (same && !dirty[i]) return;
      object.updateMatrix();
      object.updateMatrixWorld(); // no parent: bubbles read matrixWorld
      batch.parts.forEach((part, j) => batch.meshes[j].setMatrixAt(i, work.multiplyMatrices(object.matrix, part.matrix)));
      wrote = true;
    });
    batch.shown = objects;
    if (!wrote) continue;
    for (const mesh of batch.meshes) {
      mesh.count = objects.length;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}

/** The batch for a type, grown (doubled) when more instances are needed. */
function renderBatches_batch(typeKey: string, needed: number): RenderBatchesBatch {
  let batch = batches.get(typeKey);
  if (!batch) {
    batch = { parts: renderBatches_parts(typeKey), meshes: [], capacity: 0, shown: [] };
    batches.set(typeKey, batch);
  }
  if (needed > batch.capacity) {
    for (const mesh of batch.meshes) {
      parent.remove(mesh);
      mesh.dispose();
    }
    batch.capacity = Math.max(16, batch.capacity * 2, needed);
    batch.shown = []; // new meshes: every matrix must be written again
    batch.meshes = batch.parts.map((part) => {
      const mesh = new THREE.InstancedMesh(part.geometry, part.material, batch.capacity);
      mesh.castShadow = part.castShadow;
      mesh.receiveShadow = true;
      if (part.customDepthMaterial) mesh.customDepthMaterial = part.customDepthMaterial;
      mesh.frustumCulled = false;
      mesh.boundingSphere = everywhere;
      parent.add(mesh);
      return mesh;
    });
  }
  return batch;
}

/** A type's mesh parts, from its shape built once. */
function renderBatches_parts(typeKey: string): RenderBatchesPart[] {
  const template = renderShapes_build(typeKey, looks.get(typeKey));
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
