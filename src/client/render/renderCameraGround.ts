// @file What the ground asks of the walking camera: the averaged height it rides on, how far out it may stand (cliffs, cave rock), and never being under the ground.
//
// Only ground counts here: trees, rocks and ships in the way turn see-through instead (renderSeeThrough). Everything
// is read from a smooth surface through the cells (renderCells_ground), so walking from cell to cell makes no steps.
import * as THREE from 'three';
import { config_CAMERA } from '../../shared/config';
import { renderCells_at, renderCells_ground, renderCells_groundBlocks } from './renderCells';

/** Where the ground is averaged: from the camera's place (-1 = the pose's distance back) to this far ahead of the astronaut (world units), and each place's weight. */
const PLACES = [{ back: 1, ahead: 0, weight: 1 }, { back: 0.5, ahead: 0, weight: 1 }, { back: 0, ahead: 0, weight: 2 }, { back: 0, ahead: 1.1, weight: 1.5 }, { back: 0, ahead: 2.2, weight: 1 }];
/** Ground higher or lower than this against the astronaut's (world units) counts as this much: a cliff does not drag the camera away from it. */
const MOST = 1.2;
/** Step when walking out from the head to the camera (world units, under one cell). */
const STEP = 0.4;
const point = new THREE.Vector3();

/** `up`, `forward`: units at the astronaut; `feet`: its height (from the center). Returns how much higher the ground around it is, averaged. */
export function renderCameraGround_average(up: THREE.Vector3, forward: THREE.Vector3, feet: number, support: number, frame: THREE.Object3D): number {
  let sum = 0;
  let weight = 0;
  for (const place of PLACES) {
    point.copy(up).multiplyScalar(feet).addScaledVector(forward, place.ahead - place.back * config_CAMERA.stand.back);
    const ground = renderCells_ground(frame.worldToLocal(point));
    weight += place.weight;
    if (ground !== null) sum += place.weight * Math.min(MOST, Math.max(-MOST, ground - support));
  }
  return sum / weight;
}

/** Share (0..1) of the way from `head` to `spot` before a cliff or a cave's rock comes in between. */
export function renderCameraGround_free(head: THREE.Vector3, spot: THREE.Vector3, frame: THREE.Object3D): number {
  const length = head.distanceTo(spot);
  const nearest = Math.min(1, config_CAMERA.minDistance / Math.max(length, 0.001));
  let free = nearest;
  for (let d = config_CAMERA.minDistance; d < length + STEP; d += STEP) {
    const at = Math.min(1, d / length);
    point.lerpVectors(head, spot, at);
    const height = point.length();
    if (renderCells_groundBlocks(renderCells_at(frame.worldToLocal(point)), height, config_CAMERA.slack)) break;
    free = at;
  }
  return Math.max(nearest, free);
}

/** Lifts `spot` so it stays `clearance` over the ground: the closer it comes, the more it slides along it, with no step. */
export function renderCameraGround_lift(spot: THREE.Vector3, frame: THREE.Object3D): void {
  const ground = renderCells_ground(frame.worldToLocal(point.copy(spot)));
  if (ground === null) return;
  const height = spot.length();
  const floor = ground + config_CAMERA.clearance;
  const soft = config_CAMERA.clearance;
  const near = Math.max(0, soft - Math.abs(height - floor)) / soft;
  spot.setLength(Math.max(height, floor) + (near * near * soft) / 4);
}
