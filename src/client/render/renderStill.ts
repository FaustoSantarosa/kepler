// @file What stands still is not placed again: three.js works out every object's matrix whenever the scene is gone through, which each frame does more than once.
//
// The scene, the turning frame and the things' group change only when the frame turns, and instanced meshes never move in
// their group. An object held still here is worked out only when told to (matrixWorldNeedsUpdate), or when what it is in moved.
import * as THREE from 'three';

/** The last frame was drawn to the end, so every matrix in the scene is as its object is. */
let settled = false;

/** It stays where it is in its parent, which it was just made in or put into. */
export function renderStill_hold(object: THREE.Object3D): void {
  if (object.matrixAutoUpdate) object.updateMatrix();
  object.matrixAutoUpdate = false;
  object.matrixWorldNeedsUpdate = true;
}

/** Something hidden with all it holds (the stock) is left out while hidden: what is taken out of it is placed anew. */
export function renderStill_whileHidden(group: THREE.Group): void {
  group.updateMatrixWorld = (force) => {
    if (group.visible) THREE.Group.prototype.updateMatrixWorld.call(group, force);
  };
}

/** Start of a frame: turns a held frame round Y. All in it is placed again if it turned, or if the last frame was not drawn. */
export function renderStill_turn(frame: THREE.Object3D, angle: number): void {
  if (!settled || frame.rotation.y !== angle) {
    frame.rotation.y = angle;
    frame.updateMatrix();
    frame.updateMatrixWorld(true);
  }
  settled = false;
}

/** The scene was just drawn. */
export function renderStill_drawn(): void {
  settled = true;
}

/** Another scene: what was drawn says nothing about it. */
export function renderStill_changed(): void {
  settled = false;
}
