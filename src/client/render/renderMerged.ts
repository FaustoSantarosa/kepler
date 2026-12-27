// @file Draws a built ship or robot with fewer objects: its still parts of one paint become one mesh; what turns, opens, stretches, lights up or is looked for by name stays apart.
//
// Each still mesh goes to the nearest thing over it that moves (a door, a propeller, an arm's tip; else the model itself),
// so it moves as before. Only a model about to be drawn is merged (renderStock, renderWaitingRoomPlace): the labs and the
// builders work on separate parts, and a robot printing a part on its own body gets them back meanwhile (renderMerged_split).
import * as THREE from 'three';
import { renderRobotArmMesh_find } from './renderRobotArmMesh';
import type { RenderRobotMotionFound, RenderRobotMotionSensorFound } from './renderRobotMotion';

/** Meshes others look for: the laser that repairs a ship burns the nearest cone (renderRobotMend); carried things stand in shells (renderRobotLoad). */
const APART = ['cones', 'shell'];
/** Marks of meshes whose lights others switch. */
const LIGHTS = ['light', 'charge', 'think', 'show', 'places'];

/** The triangles of one paint under one moving thing. */
interface RenderMergedPaint {
  material: THREE.Material;
  position: number[];
  normal: number[];
  index: number[];
  /** Of the index, only what had a contour (renderContour): copies (instanced) have none. */
  outline: number[];
  box: THREE.Box3;
}

interface RenderMergedModel {
  merged: THREE.Mesh[];
  /** Taken out, in this order: the parts, and the groups left empty without them. */
  taken: { object: THREE.Object3D; parent: THREE.Object3D }[];
}

const models = new WeakMap<THREE.Object3D, RenderMergedModel>();
const corner = new THREE.Vector3();
const place = new THREE.Matrix4();
const turn = new THREE.Matrix3();

/** Merges a ship's or a robot's still parts (once built and measured); anything else is left as it is. */
export function renderMerged_make<T extends THREE.Object3D>(root: T): T {
  const moving = renderMerged_moving(root);
  if (!moving || models.has(root)) return root;
  const still = new Map<THREE.Object3D, THREE.Mesh[]>();
  renderMerged_find(root, root, moving, still);
  const model: RenderMergedModel = { merged: [], taken: [] };
  for (const [under, meshes] of still) {
    const paints = new Map<THREE.Material, RenderMergedPaint>();
    let draws = 0;
    for (const mesh of meshes) draws += renderMerged_add(mesh, under, paints);
    if (paints.size >= draws) continue;
    for (const mesh of meshes) {
      for (let object: THREE.Object3D = mesh; object === mesh || (object !== under && object.children.length === 0); ) {
        const parent = object.parent!;
        model.taken.push({ object, parent });
        parent.remove(object);
        object = parent;
      }
    }
    for (const paint of paints.values()) {
      const mesh = renderMerged_mesh(paint);
      mesh.castShadow = meshes[0].castShadow;
      mesh.receiveShadow = meshes[0].receiveShadow;
      under.add(mesh);
      model.merged.push(mesh);
    }
  }
  models.set(root, model);
  return root;
}

/** The model in separate parts again. Returns what merges them once more. */
export function renderMerged_split(root: THREE.Object3D): () => void {
  const model = models.get(root);
  if (!model) return () => {};
  models.delete(root);
  const [first] = model.merged;
  for (const { object, parent } of model.taken.reverse()) {
    if ((object as THREE.Mesh).isMesh) Object.assign(object, { castShadow: first.castShadow, receiveShadow: first.receiveShadow });
    parent.add(object);
  }
  for (const mesh of model.merged) {
    mesh.removeFromParent();
    mesh.geometry.dispose();
  }
  return () => void renderMerged_make(root);
}

/** What moves on its own in a ship (its doors) or a robot (renderRobotMotion, renderRobotArmMesh); null: neither. */
function renderMerged_moving(root: THREE.Object3D): Set<THREE.Object3D> | null {
  const moving = new Set<THREE.Object3D>();
  const robot = root.userData.robot as { units: RenderRobotMotionFound[]; sensors: RenderRobotMotionSensorFound[] } | undefined;
  if (robot) {
    for (const { object, spinners } of robot.units) for (const one of [object, ...spinners]) moving.add(one);
    for (const { object } of robot.sensors) moving.add(object);
    for (const { upper, elbow, fore, tip, fingers } of renderRobotArmMesh_find(root)) {
      // An arm's prism stretches inside what turns it.
      for (const one of [upper, ...upper.children, elbow, fore, ...fore.children, tip, ...fingers]) moving.add(one);
    }
    return moving;
  }
  if (!root.userData.door) return null;
  root.traverse((o) => void (o.name.startsWith('door ') && moving.add(o)));
  return moving;
}

function renderMerged_find(object: THREE.Object3D, under: THREE.Object3D, moving: ReadonlySet<THREE.Object3D>, still: Map<THREE.Object3D, THREE.Mesh[]>): void {
  if (!object.visible) return;
  const to = moving.has(object) ? object : under;
  if (to !== object && renderMerged_can(object)) still.set(to, [...(still.get(to) ?? []), object]);
  for (const child of object.children) renderMerged_find(child, to, moving, still);
}

/** Plain painted meshes that nobody changes: no lights, glass, shaders of their own nor copies that move (a track's treads). */
function renderMerged_can(object: THREE.Object3D): object is THREE.Mesh {
  const mesh = object as THREE.InstancedMesh;
  if (!mesh.isMesh || mesh.children.length > 0 || APART.includes(mesh.name) || LIGHTS.some((mark) => mark in mesh.userData)) return false;
  if (mesh.userData.noShadowCast || mesh.userData.noBounds || mesh.renderOrder !== 0 || mesh.customDepthMaterial || !mesh.geometry.hasAttribute('normal')) return false;
  if (mesh.isInstancedMesh && (mesh.instanceColor || mesh.instanceMatrix.usage !== THREE.StaticDrawUsage)) return false;
  return [mesh.material].flat().every((m) => {
    const paint = m as THREE.MeshStandardMaterial;
    return paint.isMeshStandardMaterial && !paint.transparent && !paint.vertexColors && !paint.map && paint.emissive.getHex() === 0;
  });
}

/** Adds a mesh's triangles to its paints, in the space of `under`. Returns how many draws the mesh took. */
function renderMerged_add(mesh: THREE.Mesh, under: THREE.Object3D, paints: Map<THREE.Material, RenderMergedPaint>): number {
  const { geometry, material } = mesh;
  const copies = (mesh as THREE.InstancedMesh).isInstancedMesh ? (mesh as THREE.InstancedMesh) : null;
  const whole = { start: 0, count: geometry.index?.count ?? geometry.getAttribute('position').count, materialIndex: 0 };
  const groups = Array.isArray(material) ? geometry.groups : [whole];
  const sized = copies ?? geometry;
  if (!sized.boundingBox) sized.computeBoundingBox();
  const at = new THREE.Matrix4();
  for (let o: THREE.Object3D = mesh; o !== under; o = o.parent!) {
    o.updateMatrix();
    at.premultiply(o.matrix);
  }
  for (const { start, count, materialIndex } of groups) {
    const own = Array.isArray(material) ? material[materialIndex ?? 0] : material;
    let paint = paints.get(own);
    if (!paint) paints.set(own, (paint = { material: own, position: [], normal: [], index: [], outline: [], box: new THREE.Box3() }));
    for (let i = 0; i < (copies?.count ?? 1); i++) {
      if (copies) copies.getMatrixAt(i, place);
      else place.identity();
      renderMerged_copy(geometry, start, count, place.premultiply(at), paint, !copies);
    }
    paint.box.union(sized.boundingBox!.clone().applyMatrix4(at)); // as three.js measures it part by part
  }
  return groups.length;
}

/** Copies the corners these triangles use, each once. */
function renderMerged_copy(geometry: THREE.BufferGeometry, start: number, count: number, matrix: THREE.Matrix4, paint: RenderMergedPaint, outlined: boolean): void {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  turn.getNormalMatrix(matrix);
  const mirrored = matrix.determinant() < 0;
  const corners = new Map<number, number>();
  for (let i = 0; i < count; i++) {
    // A mirrored part's triangles turn the other way round, or they would be seen from inside.
    const nth = start + (mirrored ? i - (i % 3) + (2 - (i % 3)) : i);
    const from = geometry.index ? geometry.index.getX(nth) : nth;
    let to = corners.get(from);
    if (to === undefined) {
      corners.set(from, (to = paint.position.length / 3));
      corner.fromBufferAttribute(position, from).applyMatrix4(matrix);
      paint.position.push(corner.x, corner.y, corner.z);
      corner.fromBufferAttribute(normal, from).applyMatrix3(turn).normalize();
      paint.normal.push(corner.x, corner.y, corner.z);
    }
    paint.index.push(to);
    if (outlined) paint.outline.push(to);
  }
}

function renderMerged_mesh({ material, position, normal, index, outline, box }: RenderMergedPaint): THREE.Mesh {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setIndex(index);
  geometry.boundingBox = box;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'still parts';
  if (outline.length < index.length) {
    const own = new THREE.BufferGeometry();
    own.setAttribute('position', geometry.getAttribute('position'));
    own.setIndex(outline);
    mesh.userData.outline = outline.length > 0 ? own : null;
  }
  return mesh;
}
