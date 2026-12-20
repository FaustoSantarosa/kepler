// @file Draws every thing lying in the world as instanced meshes: one draw call per mesh part of a type, whatever the count.
//
// Each thing keeps a transform-only Object3D (position, rotation, scale; not in the scene) so the camera, bubbles and
// smoothing work as before; each frame its matrix is written into its type's instanced meshes.
import * as THREE from 'three';
import type { RenderShapesLook } from './renderShapes';
import { renderShapes_build } from './renderShapes';

interface RenderBatchesPart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  /** The part's place inside the thing (origin at its feet). */
  matrix: THREE.Matrix4;
  castShadow: boolean;
}

interface RenderBatchesBatch {
  parts: RenderBatchesPart[];
  meshes: THREE.InstancedMesh[];
  capacity: number;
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

/** Each frame: every instanced thing's transform, grouped by type. Types not listed draw nothing this frame. */
export function renderBatches_draw(items: readonly { typeKey: string; object: THREE.Object3D }[]): void {
  const byType = new Map<string, THREE.Object3D[]>();
  for (const item of items) {
    let list = byType.get(item.typeKey);
    if (!list) byType.set(item.typeKey, (list = []));
    list.push(item.object);
  }
  for (const [typeKey, batch] of batches) if (!byType.has(typeKey)) for (const mesh of batch.meshes) mesh.count = 0;
  for (const [typeKey, objects] of byType) {
    const batch = renderBatches_batch(typeKey, objects.length);
    objects.forEach((object, i) => {
      object.updateMatrix();
      object.updateMatrixWorld(); // no parent: bubbles read matrixWorld
      batch.parts.forEach((part, j) => batch.meshes[j].setMatrixAt(i, work.multiplyMatrices(object.matrix, part.matrix)));
    });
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
    batch = { parts: renderBatches_parts(typeKey), meshes: [], capacity: 0 };
    batches.set(typeKey, batch);
  }
  if (needed > batch.capacity) {
    for (const mesh of batch.meshes) {
      parent.remove(mesh);
      mesh.dispose();
    }
    batch.capacity = Math.max(16, batch.capacity * 2, needed);
    batch.meshes = batch.parts.map((part) => {
      const mesh = new THREE.InstancedMesh(part.geometry, part.material, batch.capacity);
      mesh.castShadow = part.castShadow;
      mesh.receiveShadow = true;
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
    const material = mesh.material as THREE.Material;
    parts.push({ geometry: mesh.geometry, material, matrix: mesh.matrixWorld.clone(), castShadow: !material.transparent && !mesh.userData.noShadowCast });
  });
  return parts;
}
