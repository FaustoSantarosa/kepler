// @file Where worn and held things sit on their holder: at an astronaut's anchors (hands, head), or at fixed offsets on its body.
import * as THREE from 'three';

/** Where worn/held things sit on a holder without anchors (local coordinates: +Y up, +Z forward, +X left). Astronauts carry anchors in hands and head (renderActor). */
const SLOT_OFFSET: Record<number, [number, number, number]> = {
  1: [0.38, 0.75, 0.25], // left hand
  2: [-0.38, 0.75, 0.25], // right hand
  3: [0.085, 0.425, -0.215], // tank
  4: [0, 0.755, 0], // helmet
  5: [0, 0.27, -0.215], // jetpack
  6: [-0.07, 0.36, -0.23], // backpack
};

/** Puts a worn or held thing on its holder (hidden while the holder is not drawn). */
export function renderHeld_place(object: THREE.Object3D, holder: THREE.Object3D | undefined, slot: number): void {
  if (!holder) {
    object.visible = false;
    return;
  }
  object.visible = true;
  const anchor = (holder.userData.anchors as Record<number, THREE.Object3D> | undefined)?.[slot];
  if (anchor) {
    holder.updateMatrixWorld(true);
    anchor.getWorldPosition(object.position);
    anchor.getWorldQuaternion(object.quaternion);
  } else {
    // On an astronaut, relative to its animated body (not the root), so the tank, jetpack and backpack move with
    // bumps, leans and squashes instead of staying behind.
    const frame = (holder.userData.rig as { body?: THREE.Object3D } | undefined)?.body ?? holder;
    holder.updateMatrixWorld(true);
    const offset = SLOT_OFFSET[slot] ?? [0, 1, 0];
    object.position.copy(frame.localToWorld(new THREE.Vector3(...offset)));
    frame.getWorldQuaternion(object.quaternion);
  }
  // Hands 0.8; the tank, jetpack and backpack a bit smaller (the astronaut's body is small next to its helmet).
  object.scale.setScalar(slot === 4 ? 1 : slot === 1 || slot === 2 ? 0.8 : 0.7);
}
