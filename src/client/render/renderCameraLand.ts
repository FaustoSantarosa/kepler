// @file The camera's landing move: from the space view to the ground view, riding with the drawn ship as it settles.
//
// Every space frame the camera's place, look point and up are kept in the ship's own frame, so they survive a landing
// on another body (a new scene in that body's frame). On the first ground frame, if the ship is landing
// (renderThingsLift), they are put back around the ship's drawn pose and the view in front of its door
// (renderCameraStart) blends in from them: the view turns to the ground early, the distance shrinks and the view narrows
// on one eased curve. It ends in front of the door and stays there (renderCameraDoor; user 2026-12-27).
import * as THREE from 'three';
import { renderCameraGround_lift } from './renderCameraGround';
import type { RenderCameraStartView } from './renderCameraStart';
import { renderCameraStart_OVER, renderCameraStart_make } from './renderCameraStart';
import { renderThingsLift_LAND_SECONDS } from './renderThingsLift';

/** Share of the move by which the view has turned from the space view's to the ground view's. */
const TURN_BY = 0.65;

/** The last space frame's camera in the ship's frame (null: not in space last frame). */
let kept: { offset: THREE.Vector3; look: THREE.Vector3; up: THREE.Vector3 } | null = null;
/** The landing move: where it starts (world, around the ship) and how far (0..1) it has gone; done = 1 when none. */
const from = { offset: new THREE.Vector3(), look: new THREE.Vector3(), up: new THREE.Vector3(), done: 1 };
/** The view in front of the door where the ship will stand. */
let door: RenderCameraStartView | null = null;
const forward = new THREE.Vector3();
const turnBack = new THREE.Quaternion();

/** Each space frame, once the camera is placed: keep it in the ship's frame. */
export function renderCameraLand_keep(camera: THREE.PerspectiveCamera, ship: { position: THREE.Vector3; quaternion: THREE.Quaternion }): void {
  turnBack.copy(ship.quaternion).invert();
  const offset = new THREE.Vector3().subVectors(camera.position, ship.position);
  camera.getWorldDirection(forward);
  const look = offset.clone().addScaledVector(forward, Math.max(1, offset.length())); // a point on its line of sight
  kept = { offset: offset.applyQuaternion(turnBack), look: look.applyQuaternion(turnBack), up: camera.up.clone().applyQuaternion(turnBack) };
}

/** First ground frame after space: starts the move when the followed thing is a landing ship. Forgets the kept camera. */
export function renderCameraLand_begin(target: THREE.Object3D, ship: { quaternion: THREE.Quaternion }, frame: THREE.Object3D): void {
  if (kept && target.userData.landing) {
    from.offset.copy(kept.offset).applyQuaternion(ship.quaternion);
    from.look.copy(kept.look).applyQuaternion(ship.quaternion);
    from.up.copy(kept.up).applyQuaternion(ship.quaternion);
    from.done = 0;
    const rest = target.userData.rest as { position: THREE.Vector3; quaternion: THREE.Quaternion };
    const stand = new THREE.Object3D();
    stand.position.copy(rest.position).applyMatrix4(frame.matrixWorld);
    stand.quaternion.copy(rest.quaternion).premultiply(frame.getWorldQuaternion(new THREE.Quaternion()));
    door = renderCameraStart_make(stand, frame, renderCameraStart_OVER);
  }
  kept = null;
}

/** Stops the move where it is (the player got out before its end); whether one was under way. */
export function renderCameraLand_stop(): boolean {
  const moving = from.done < 1;
  from.done = 1;
  return moving;
}

/** The move's eased share, 0 (space view) … 1 (ground view); 1 when not landing, 0 on the first ground frame. Narrows the view with it. */
export function renderCameraLand_share(): number {
  if (kept) return 0; // just out of space, the move not begun yet
  const u = from.done;
  return u * u * u * (u * (u * 6 - 15) + 10);
}

/**
 * While landing: places the camera between where the space view left it and the view in front of the door, around the
 * drawn ship (world); false when not landing (the ground camera places itself).
 */
export function renderCameraLand_apply(camera: THREE.PerspectiveCamera, ship: THREE.Vector3, frame: THREE.Object3D, dt: number): boolean {
  if (from.done >= 1 || !door) return false;
  from.done = Math.min(1, from.done + dt / renderThingsLift_LAND_SECONDS);
  const s = renderCameraLand_share();
  const v = Math.min(1, from.done / TURN_BY);
  const turn = v * v * v * (v * (v * 6 - 15) + 10);
  // Direction and distance blended apart, so the distance only shrinks (no corner cut).
  const to = door.position.clone().sub(ship);
  const length = from.offset.length() + (to.length() - from.offset.length()) * s;
  const way = from.offset.clone().normalize().lerp(to.normalize(), s);
  camera.position.copy(ship).add((way.lengthSq() > 1e-6 ? way : to).setLength(length)); // exactly opposite: no halfway direction
  renderCameraGround_lift(camera.position, frame);
  camera.up.copy(from.up).lerp(forward.copy(door.position).normalize(), turn).normalize();
  camera.lookAt(ship.clone().add(from.look.clone().lerp(door.look.clone().sub(ship), turn)));
  camera.fov += (door.fov - camera.fov) * s; // the ground view's was just set (renderCamera_ease)
  camera.updateProjectionMatrix();
  return true;
}
