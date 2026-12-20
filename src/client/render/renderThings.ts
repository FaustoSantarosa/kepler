// @file Keeps one transform per visible thing and glides it from cell to cell (renderMotion); lying things draw instanced, held ones and astronauts as their own objects.
//
// Targets are worked out only when a new list of things arrives (once per game tick); each frame only things still
// gliding move, and only types with a moved thing rewrite their instance matrices.
import * as THREE from 'three';
import type { RenderActorAction } from './renderActor';
import { renderActor_build, renderActor_hue, renderActor_play, renderActor_update } from './renderActor';
import { renderBatches_draw, renderBatches_init } from './renderBatches';
import { renderHeld_place } from './renderHeld';
import { renderLight_solidCaster } from './renderLight';
import { renderLights_has, renderLights_set } from './renderLights';
import type { RenderMotion } from './renderMotion';
import { renderMotion_create, renderMotion_moveTo, renderMotion_snap, renderMotion_step, renderMotion_turnTo } from './renderMotion';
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
  /** Flying (the ship in space): its position in the solar system (z units). Replaces cell/z. */
  spaceSystem?: [number, number, number] | null;
  /** Flying: its nose's yaw in the system's horizontal plane (1/4096 turns). */
  spaceYaw?: number;
  /** Astronauts: 0 standing … 100 ducked. */
  crouch?: number;
  /** Astronauts: off the ground (the camera's jump pose). */
  airborne?: boolean;
  /** Disc lights: tank level 0..100, helmet comms damaged, jetpack firing (renderLights). */
  level?: number;
  broken?: boolean;
  firing?: boolean;
}

interface RenderThingsEntry {
  object: THREE.Object3D;
  typeKey: string;
  seen: boolean;
  /** Drawn by its type's instanced meshes (object = transform only, not in the scene). */
  instanced: boolean;
  /** A bump playing on a thing without an animated body: direction from its facing (radians, + = left), 0..1 through. */
  bump: { angle: number; time: number } | null;
  /** The latest data for it, and what its target was worked out from (cell, z, facing… as text). */
  thing: RenderThingsThing;
  key: string;
  motion: RenderMotion;
  /** Gliding in the system frame (flying ship); placed through RenderThingsPlace each frame. */
  flying: boolean;
  /** Its transform changed this frame (instanced: its matrix must be rewritten). */
  dirty: boolean;
  /** Still gliding or settling (things at rest are skipped). */
  active: boolean;
}

/**
 * Places the flying ship from its glided system position (z units) and nose (unit vector, system frame), in the planet
 * frame now. Given by renderWorld (it knows the drawing tick): renderOrbits_ship.
 */
export type RenderThingsPlace = (system: THREE.Vector3, nose: THREE.Vector3) => { position: THREE.Vector3; quaternion: THREE.Quaternion };

/** Seconds a bump takes on a thing without an animated body (astronauts: renderActor) and how far it lunges (world units). */
const BUMP_SECONDS = 0.3;
const BUMP_REACH = 0.3;

const LAYER_HEIGHT_UNITS = 256;
/** Farther than this (world units) in one change is a teleport (respawn, carried away): jump, don't glide. */
const TELEPORT = 4;
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const X_AXIS = new THREE.Vector3(1, 0, 0);

const entries = new Map<number, RenderThingsEntry>();
let parent: THREE.Object3D;
let world: RenderTerrainInput;
let looks = new Map<string, RenderShapesLook>();
/** Seconds since start (the glides' clock) and the list of things last worked out. */
let clock = 0;
let lastList: readonly RenderThingsThing[] | null = null;
const scratchPosition = new THREE.Vector3();
const scratchQuaternion = new THREE.Quaternion();
const scratchNose = new THREE.Vector3();

export function renderThings_init(scene: THREE.Object3D, terrain: RenderTerrainInput): void {
  parent = scene;
  world = terrain;
  for (const entry of entries.values()) parent.remove(entry.object);
  entries.clear();
  lastList = null;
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
export function renderThings_play(id: number, action: RenderActorAction, angle = 0): void {
  const entry = entries.get(id);
  if (!entry) return;
  if (action === 'bump' && !entry.object.userData.rig) entry.bump = { angle, time: 0 };
  else renderActor_play(entry.object, action, angle);
}

/** Solid things cast (sun-facing faces, renderLight_solidCaster) and receive shadows; see-through ones only receive. */
function renderThings_shadows(object: THREE.Object3D): void {
  object.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mesh.castShadow = materials.every((m) => !m.transparent) && !mesh.userData.noShadowCast;
    mesh.receiveShadow = true;
    if (mesh.castShadow) renderLight_solidCaster(materials);
  });
}

/**
 * Each frame. `things` is worked out again only when a new list arrives (pass the same array between ticks); `place`
 * draws the flying ship (null: no flight shown).
 */
export function renderThings_update(things: readonly RenderThingsThing[], dt: number, place: RenderThingsPlace | null): void {
  clock += dt;
  if (things !== lastList) {
    lastList = things;
    renderThings_retarget(things, place);
  }
  for (const pass of [false, true]) {
    for (const entry of entries.values()) {
      if ((entry.thing.holder !== 0) !== pass) continue; // world things first, so holders are placed before what they hold
      if (pass) {
        renderHeld_place(entry.object, entries.get(entry.thing.holder)?.object, entry.thing.slot);
        continue;
      }
      const flying = entry.flying && !!place;
      if (!flying && !entry.active && !entry.dirty) {
        renderActor_update(entry.object, dt, (entry.thing.crouch ?? 0) / 100);
        continue;
      }
      const moved = renderMotion_step(entry.motion, clock, dt, !flying, scratchPosition, scratchQuaternion);
      if (flying) {
        scratchNose.copy(X_AXIS).applyQuaternion(scratchQuaternion);
        const shown = place(scratchPosition, scratchNose);
        entry.object.position.copy(shown.position);
        entry.object.quaternion.copy(shown.quaternion);
      } else if (moved || entry.dirty) {
        entry.object.position.copy(scratchPosition);
        entry.object.quaternion.copy(scratchQuaternion);
      }
      entry.dirty ||= moved || flying;
      entry.active = moved;
      renderActor_update(entry.object, dt, (entry.thing.crouch ?? 0) / 100);
    }
  }
  renderThings_bumps(dt);
}

/** A new list of things: create, remove and give new targets to those whose cell, height or facing changed. */
function renderThings_retarget(things: readonly RenderThingsThing[], place: RenderThingsPlace | null): void {
  for (const entry of entries.values()) entry.seen = false;
  for (const thing of things) {
    let entry = entries.get(thing.id);
    // Lying in the world: instanced. Held (it follows a hand), an astronaut (animated body) or with lights: its own object.
    const instanced = thing.holder === 0 && thing.typeKey !== 'astronaut' && !renderLights_has(thing.typeKey);
    if (entry && (entry.typeKey !== thing.typeKey || entry.instanced !== instanced)) {
      parent.remove(entry.object);
      entries.delete(thing.id);
      entry = undefined;
    }
    const flying = !!thing.spaceSystem && !!place;
    const key = flying ? `s${thing.spaceSystem},${thing.spaceYaw}` : `${thing.cell},${thing.layer},${thing.z},${thing.facing}`;
    const changed = !entry || entry.flying !== flying || entry.thing.holder !== 0 || key !== entry.key;
    const target = thing.holder !== 0 || !changed ? null : flying ? renderThings_systemTarget(thing) : renderThings_transform(thing);
    if (!entry) {
      let object: THREE.Object3D;
      if (instanced) object = new THREE.Object3D();
      else {
        object = thing.typeKey === 'astronaut' ? renderActor_build(renderActor_hue(thing.playerId, thing.team ?? 0), thing.playerId !== '') : renderShapes_build(thing.typeKey, looks.get(thing.typeKey));
        renderThings_shadows(object);
        parent.add(object);
      }
      const start = target ?? { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() };
      entry = { object, typeKey: thing.typeKey, seen: true, instanced, bump: null, thing, key, motion: renderMotion_create(start.position, start.quaternion, clock), flying, dirty: true, active: true };
      object.position.copy(start.position);
      object.quaternion.copy(start.quaternion);
      entries.set(thing.id, entry);
    } else if (target && (entry.flying !== flying || entry.thing.holder !== 0)) {
      renderMotion_snap(entry.motion, target.position, target.quaternion, clock); // took off, landed, or was put down
      entry.dirty = entry.active = true;
    } else if (target) {
      const motion = entry.motion;
      entry.dirty = entry.active = true;
      if (!flying && motion.to.distanceTo(target.position) > TELEPORT) renderMotion_snap(motion, target.position, target.quaternion, clock);
      else {
        if (!motion.to.equals(target.position)) renderMotion_moveTo(motion, target.position, clock);
        if (!motion.turnTo.equals(target.quaternion)) renderMotion_turnTo(motion, target.quaternion, clock);
      }
    }
    entry.seen = true;
    if (!instanced) renderLights_set(entry.object, thing);
    entry.thing = thing;
    entry.key = key;
    entry.flying = flying;
    entry.object.userData.flying = flying;
    entry.object.userData.crouch = (thing.crouch ?? 0) / 100; // read by renderCamera (duck pose)
    entry.object.userData.airborne = !!thing.airborne; // read by renderCamera (jump pose)
    const dying = thing.maxHealth > 0 && thing.health === 0;
    const scale = dying && thing.typeKey === 'astronaut' ? 0.3 : dying ? 0.6 : 1;
    if (entry.object.scale.y !== scale && thing.holder === 0) {
      if (dying && thing.typeKey === 'astronaut') entry.object.scale.set(1.2, 0.3, 1.2); // collapsed: the end
      else entry.object.scale.setScalar(scale);
      entry.dirty = true;
    }
  }
  for (const [id, entry] of entries) {
    if (entry.seen) continue;
    parent.remove(entry.object);
    entries.delete(id);
  }
}

/** The flying ship's target in the system frame: position (z units) and a rotation taking +X to its nose. */
function renderThings_systemTarget(thing: RenderThingsThing): { position: THREE.Vector3; quaternion: THREE.Quaternion } {
  const [x, y, z] = thing.spaceSystem ?? [0, 0, 0];
  const yaw = ((thing.spaceYaw ?? 0) / 4096) * Math.PI * 2;
  // A turn of -yaw about Y takes +X to (cos yaw, 0, sin yaw): the nose's direction in the system's plane.
  return { position: new THREE.Vector3(x, y, z), quaternion: new THREE.Quaternion().setFromAxisAngle(Y_AXIS, -yaw) };
}

/**
 * Bumps on bodiless things: lunge toward what blocked them and back, added only while drawing (the glided position
 * stays as it was). Then lying things go to their instanced meshes.
 */
function renderThings_bumps(dt: number): void {
  const lunges: [RenderThingsEntry, THREE.Vector3][] = [];
  for (const entry of entries.values()) {
    if (!entry.bump) continue;
    entry.dirty = true;
    entry.bump.time += dt / BUMP_SECONDS;
    if (entry.bump.time >= 1 || !entry.instanced) {
      entry.bump = null;
      continue;
    }
    const reach = BUMP_REACH * Math.sin(Math.PI * entry.bump.time);
    const offset = new THREE.Vector3(Math.sin(entry.bump.angle), 0, Math.cos(entry.bump.angle)).applyQuaternion(entry.object.quaternion).multiplyScalar(reach);
    entry.object.position.add(offset);
    lunges.push([entry, offset]);
  }
  renderBatches_draw([...entries.values()].filter((e) => e.instanced));
  for (const entry of entries.values()) entry.dirty = false;
  for (const [entry, offset] of lunges) {
    entry.object.position.sub(offset);
    entry.object.updateMatrix();
    entry.dirty = true; // drawn back where it is next frame
  }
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
