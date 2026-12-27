// @file Where worn and held things sit on their holder: at an astronaut's anchors (hands: how they hold it, renderGrip; head), or at fixed offsets on its body.
import * as THREE from 'three';
import { renderGrip_place } from './renderGrip';
import type { RenderRobotLoadThing } from './renderRobotLoad';
import { renderRobotLoad_place } from './renderRobotLoad';

/** Where worn/held things sit on a holder without anchors (local coordinates: +Y up, +Z forward, +X left). Astronauts carry anchors in hands and head (renderActor). */
const SLOT_OFFSET: Record<number, [number, number, number]> = {
  1: [0.38, 0.75, 0.25], // left hand
  2: [-0.38, 0.75, 0.25], // right hand
  // Backpack (a prop, part of the jetpack's model: packFront, packBack; 0.266 wide once scaled) and tank (0.14) side by side with a 0.01 gap, the pair centred on the back,
  // same bottom (0.36), same height and depth centre; their fronts on the jetpack's plate (back at -0.198).
  3: [0.138, 0.36, -0.268], // tank
  4: [0, 0.755, 0], // helmet
  // The plate between the torso's back (-0.17) and the backpack + tank, as tall as the torso's straight part and a
  // little lower (0.303 to 0.516); the thrusters below the backpack + tank, their tops just under them (0.355).
  5: [0, 0.243, -0.184], // jetpack
  6: [-0.075, 0.36, -0.268], // a backpack thing of its own (people at colonies, who have no jetpack)
};

/** Puts a worn or held thing on its holder (hidden while the holder is not drawn), or in a robot's storage (`load`). `size`: of a living holder without hands to hold it by (renderCells_typeSize): beside its body, as big as suits it. */
export function renderHeld_place(object: THREE.Object3D, holder: THREE.Object3D | undefined, slot: number, load?: RenderRobotLoadThing | null, size?: { height: number; footprint: number }): void {
  if (!holder) {
    object.visible = false;
    return;
  }
  if (load) {
    renderRobotLoad_place(object, holder, load);
    return;
  }
  object.visible = true;
  if (slot === 1 && renderHeld_gripped(object, holder)) return;
  const anchors = holder.userData.anchors as Record<number, THREE.Object3D> | undefined;
  const anchor = anchors?.[slot];
  if (anchor) {
    holder.updateMatrixWorld(true);
    anchor.getWorldPosition(object.position);
    anchor.getWorldQuaternion(object.quaternion);
    // The anchor's turn and size too (a hand swinging with its arm, a scaled head), times the slot's size.
    anchor.getWorldScale(object.scale);
    const holderScale = holder.getWorldScale(new THREE.Vector3());
    object.scale.divide(holderScale).multiplyScalar(renderHeld_size(slot)); // relative to the holder: unscaled parts give the slot's size
    if (anchors && (slot === 1 || slot === 2)) renderGrip_place(object, anchors, slot, (holder.userData.rig as { body?: THREE.Object3D } | undefined)?.body ?? holder, object.scale);
    return;
  } else {
    // On an astronaut, relative to its animated body (not the root), so the tank, jetpack and backpack move with
    // bumps, leans and squashes instead of staying behind.
    const frame = (holder.userData.rig as { body?: THREE.Object3D } | undefined)?.body ?? holder;
    holder.updateMatrixWorld(true);
    const offset: [number, number, number] = size ? [size.footprint * 0.75, size.height * 0.5, size.footprint * 0.4] : SLOT_OFFSET[slot] ?? [0, 1, 0];
    object.position.copy(frame.localToWorld(new THREE.Vector3(...offset)));
    frame.getWorldQuaternion(object.quaternion);
  }
  object.scale.setScalar(size ? Math.min(2, Math.max(0.6, size.height)) : renderHeld_size(slot));
}

const grips = new WeakMap<THREE.Object3D, THREE.Object3D | null>();
const along = new THREE.Vector3();
const box = new THREE.Box3();

/** In a robot's grabber, upright, just beyond its fingers' middle. False: the holder has none. */
function renderHeld_gripped(object: THREE.Object3D, holder: THREE.Object3D): boolean {
  let grip = grips.get(holder);
  if (grip === undefined) grips.set(holder, (grip = holder.getObjectByName('grabber') ?? null));
  if (!grip) return false;
  holder.updateMatrixWorld(true);
  const reach = box.setFromObject(grip).getSize(along).length() * 0.35;
  grip.getWorldPosition(object.position);
  object.position.addScaledVector(along.set(0, 1, 0).transformDirection(grip.matrixWorld), reach);
  holder.getWorldQuaternion(object.quaternion);
  object.scale.setScalar(renderHeld_size(1));
  return true;
}

/** Hands 0.8; the tank, jetpack and backpack a bit smaller (the astronaut's body is small next to its helmet). */
function renderHeld_size(slot: number): number {
  return slot === 4 ? 1 : slot === 1 || slot === 2 ? 0.8 : 0.7;
}
