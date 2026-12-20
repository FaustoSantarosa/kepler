// @file Keeps one transform per visible thing and slides it smoothly from cell to cell; lying things draw instanced, held ones and astronauts as their own objects.
import * as THREE from 'three';
import type { RenderActorAction } from './renderActor';
import { renderActor_build, renderActor_play, renderActor_update } from './renderActor';
import { renderBatches_draw, renderBatches_init } from './renderBatches';
import type { RenderShapesLook } from './renderShapes';
import { renderShapes_build } from './renderShapes';
import type { RenderTerrainInput } from './renderTerrain';
import { renderTerrain_cellDirection } from './renderTerrain';

export interface RenderThingsThing {
  id: number;
  typeKey: string;
  cell: number;
  layer: number;
  z: number;
  facing: number;
  holder: number;
  slot: number;
  health: number;
  maxHealth: number;
  playerId: string;
  /** Other humans (not players): their group, 1.. (suit color); 0 otherwise. */
  team?: number;
  /** Flying (the ship in space): position from the planet's center in z units, planet frame. Replaces cell/z. */
  space?: [number, number, number] | null;
  /** Flying: where the nose points (any length), same frame. The ship then lies along it, belly down. */
  spaceHeading?: [number, number, number] | null;
}

interface RenderThingsEntry {
  object: THREE.Object3D;
  typeKey: string;
  seen: boolean;
  /** Drawn by its type's instanced meshes (object = transform only, not in the scene). */
  instanced: boolean;
}

/** Where worn/held things sit on a holder without anchors (local coordinates: +Y up, +Z forward, +X left). Astronauts carry anchors in hands and head (renderActor). */
const SLOT_OFFSET: Record<number, [number, number, number]> = {
  1: [0.38, 0.75, 0.25], // left hand
  2: [-0.38, 0.75, 0.25], // right hand
  3: [0.1, 0.5, -0.25], // tank
  4: [0, 0.755, 0], // helmet
  5: [0, 0.32, -0.25], // jetpack
  6: [-0.08, 0.42, -0.27], // backpack
};

const SMOOTHING = 14;
const LAYER_HEIGHT_UNITS = 256;

const entries = new Map<number, RenderThingsEntry>();
let parent: THREE.Object3D;
let world: RenderTerrainInput;
let looks = new Map<string, RenderShapesLook>();

export function renderThings_init(scene: THREE.Object3D, terrain: RenderTerrainInput): void {
  parent = scene;
  world = terrain;
  for (const entry of entries.values()) parent.remove(entry.object);
  entries.clear();
  renderBatches_init(parent, looks);
}

/** Looks of generated species, by type key. */
export function renderThings_setLooks(next: Map<string, RenderShapesLook>): void {
  looks = next;
  renderBatches_init(parent, looks);
}

export function renderThings_get(id: number): THREE.Object3D | undefined {
  return entries.get(id)?.object;
}

/** Starts an action animation on a thing (ignored for things without a body to animate). */
export function renderThings_play(id: number, action: RenderActorAction): void {
  const entry = entries.get(id);
  if (entry) renderActor_play(entry.object, action);
}

/** Solid things cast and receive shadows; see-through ones and grass only receive. */
function renderThings_shadows(object: THREE.Object3D): void {
  object.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const material = mesh.material as THREE.Material;
    mesh.castShadow = !material.transparent && !mesh.userData.noShadowCast;
    mesh.receiveShadow = true;
  });
}

export function renderThings_update(things: readonly RenderThingsThing[], dt: number): void {
  const blend = 1 - Math.exp(-SMOOTHING * dt);
  for (const entry of entries.values()) entry.seen = false;
  // World things first, so holders are placed before what they hold.
  const ordered = [...things].sort((a, b) => Number(a.holder !== 0) - Number(b.holder !== 0));
  for (const thing of ordered) {
    let entry = entries.get(thing.id);
    // Lying in the world: instanced. Held (it follows a hand) or an astronaut (animated body): its own object.
    const instanced = thing.holder === 0 && thing.typeKey !== 'astronaut';
    if (entry && (entry.typeKey !== thing.typeKey || entry.instanced !== instanced)) {
      parent.remove(entry.object);
      entry = undefined;
    }
    const fresh = !entry;
    if (!entry) {
      let object: THREE.Object3D;
      if (instanced) object = new THREE.Object3D();
      else {
        object = thing.typeKey === 'astronaut' ? renderActor_build(thing.playerId ? renderThings_hue(thing.playerId) : renderThings_teamHue(thing.team ?? 0), thing.playerId !== '') : renderShapes_build(thing.typeKey, looks.get(thing.typeKey));
        renderThings_shadows(object);
        parent.add(object);
      }
      entry = { object, typeKey: thing.typeKey, seen: true, instanced };
      entries.set(thing.id, entry);
    }
    entry.seen = true;
    if (thing.holder !== 0) {
      renderThings_placeHeld(entry.object, thing);
      continue;
    }
    const target = thing.space ? renderThings_spaceTransform(thing.space, thing.spaceHeading ?? null) : renderThings_transform(thing);
    entry.object.userData.flying = !!thing.space && !!thing.spaceHeading;
    if (fresh || entry.object.position.distanceTo(target.position) > 4) {
      entry.object.position.copy(target.position);
      entry.object.quaternion.copy(target.quaternion);
    } else {
      entry.object.position.lerp(target.position, blend);
      entry.object.quaternion.slerp(target.quaternion, blend);
    }
    const dying = thing.maxHealth > 0 && thing.health === 0;
    if (dying && thing.typeKey === 'astronaut') entry.object.scale.set(1.2, 0.3, 1.2); // collapsed: the end
    else entry.object.scale.setScalar(dying ? 0.6 : 1);
    renderActor_update(entry.object, dt);
  }
  for (const [id, entry] of entries) {
    if (entry.seen) continue;
    parent.remove(entry.object);
    entries.delete(id);
  }
  renderBatches_draw([...entries.values()].filter((e) => e.instanced));
}

/**
 * A thing flying in space. With a heading: its local +Y (a rocket's nose) along the heading and its local +Z (the
 * belly) toward the frame's -Y, so "up" for the camera is the system's up. Without one: "up" away from the planet.
 */
function renderThings_spaceTransform(space: [number, number, number], heading: [number, number, number] | null): { position: THREE.Vector3; quaternion: THREE.Quaternion } {
  const position = new THREE.Vector3(space[0], space[1], space[2]).multiplyScalar(world.zUnitSize);
  if (heading && (heading[0] || heading[2])) {
    const nose = new THREE.Vector3(heading[0], 0, heading[2]).normalize();
    const belly = new THREE.Vector3(0, -1, 0);
    const side = new THREE.Vector3().crossVectors(nose, belly);
    return { position, quaternion: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, nose, belly)) };
  }
  const up = position.clone().normalize();
  return { position, quaternion: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up) };
}

/** Target position and rotation of a thing lying in the world. */
export function renderThings_transform(thing: Pick<RenderThingsThing, 'cell' | 'layer' | 'z' | 'facing'>): { position: THREE.Vector3; quaternion: THREE.Quaternion } {
  const up = renderTerrain_cellDirection(world, thing.cell);
  const toNeighbor = renderTerrain_cellDirection(world, renderThings_firstNeighbor(thing.cell));
  const t0 = toNeighbor.sub(up.clone().multiplyScalar(toNeighbor.dot(up))).normalize();
  const angle = (thing.facing * Math.PI * 2) / 24;
  const left = new THREE.Vector3().crossVectors(up, t0);
  const forward = t0.multiplyScalar(Math.cos(angle)).addScaledVector(left, Math.sin(angle)).normalize();
  const xAxis = new THREE.Vector3().crossVectors(up, forward);
  const radius = world.radius + ((thing.layer - 1) * LAYER_HEIGHT_UNITS + thing.z) * world.zUnitSize;
  return {
    position: up.clone().multiplyScalar(radius),
    quaternion: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, up, forward)),
  };
}

let firstNeighbors: Int32Array | null = null;
export function renderThings_setFirstNeighbors(list: Int32Array): void {
  firstNeighbors = list;
}

function renderThings_firstNeighbor(cell: number): number {
  return firstNeighbors ? firstNeighbors[cell] : cell;
}

function renderThings_placeHeld(object: THREE.Object3D, thing: RenderThingsThing): void {
  const holder = entries.get(thing.holder)?.object;
  if (!holder) {
    object.visible = false;
    return;
  }
  object.visible = true;
  const anchor = (holder.userData.anchors as Record<number, THREE.Object3D> | undefined)?.[thing.slot];
  if (anchor) {
    holder.updateMatrixWorld(true);
    anchor.getWorldPosition(object.position);
    anchor.getWorldQuaternion(object.quaternion);
  } else {
    const offset = SLOT_OFFSET[thing.slot] ?? [0, 1, 0];
    object.position.copy(holder.localToWorld(new THREE.Vector3(...offset)));
    object.quaternion.copy(holder.quaternion);
  }
  object.scale.setScalar(thing.slot === 4 ? 1 : 0.8);
}

/** Suit hue of another human's group: colony ochre, other crews violet / magenta, a newly landed crew teal. */
function renderThings_teamHue(team: number): number {
  return [0.1, 0.1, 0.75, 0.88, 0.62, 0.47][team] ?? 0.1;
}

function renderThings_hue(playerId: string): number {
  let h = 0;
  for (let i = 0; i < playerId.length; i++) h = (h * 31 + playerId.charCodeAt(i)) >>> 0;
  return (h % 360) / 360;
}
