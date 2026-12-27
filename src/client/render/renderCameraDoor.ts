// @file The camera while the player climbs into and sits in a landed ship: it stays where it stood when they started in if it sees the door, else it goes round the ship to the front of the door during the climb; then it never moves (user 2026-12-27).
import * as THREE from 'three';
import { renderCameraGround_lift } from './renderCameraGround';
import type { RenderCameraStartView } from './renderCameraStart';
import { renderCameraStart_OVER, renderCameraStart_make } from './renderCameraStart';
import { renderSeeThrough_set } from './renderSeeThrough';

/** Sees the door: at most this far (degrees) to a side of straight ahead of it, and the door this near the middle of the picture (1 = its edge). */
const ASIDE = 55;
const MIDDLE = 0.7;
/** How high over the ship's foot the door's middle is. */
const DOOR_UP = 1.2;
/** Seconds of the way round to the door. */
const SECONDS = 1;

/** The place in front of the door; the way there: seconds gone, where it began and what it looked at (null = stays where it is). */
let view: RenderCameraStartView | null = null;
let way: { time: number; position: THREE.Vector3; look: THREE.Vector3; fov: number } | null = null;
const foot = new THREE.Vector3();
const up = new THREE.Vector3();
const from = new THREE.Vector3();
const to = new THREE.Vector3();
const look = new THREE.Vector3();
const ahead = new THREE.Vector3();

/** The player starts in (or sits inside already, the camera at the door since the flight's start). */
export function renderCameraDoor_begin(camera: THREE.PerspectiveCamera, ship: THREE.Object3D, frame: THREE.Object3D): void {
  view = renderCameraStart_make(ship, frame, renderCameraStart_OVER);
  way = null;
  if (renderCameraDoor_sees(camera, ship)) return;
  camera.getWorldDirection(ahead);
  way = { time: 0, position: camera.position.clone(), look: camera.position.clone().addScaledVector(ahead, camera.position.distanceTo(foot)), fov: camera.fov };
}

/** Each frame until they get out or take off. */
export function renderCameraDoor_update(camera: THREE.PerspectiveCamera, frame: THREE.Object3D, dt: number): void {
  if (!view) return;
  if (way) renderCameraDoor_move(camera, view, way, frame, dt);
  renderSeeThrough_set(camera, view.landing);
}

function renderCameraDoor_sees(camera: THREE.PerspectiveCamera, ship: THREE.Object3D): boolean {
  ship.getWorldPosition(foot);
  up.copy(foot).normalize();
  to.set(0, 0, 1).applyQuaternion(ship.getWorldQuaternion(new THREE.Quaternion()));
  from.subVectors(camera.position, foot);
  from.addScaledVector(up, -from.dot(up));
  if (from.angleTo(to) > THREE.MathUtils.degToRad(ASIDE)) return false;
  camera.updateMatrixWorld();
  look.copy(foot).addScaledVector(up, DOOR_UP).project(camera);
  return look.z < 1 && Math.abs(look.x) < MIDDLE && Math.abs(look.y) < MIDDLE;
}

/** Round the ship (angle, distance and height apart, so it never cuts through it). */
function renderCameraDoor_move(camera: THREE.PerspectiveCamera, end: RenderCameraStartView, start: NonNullable<typeof way>, frame: THREE.Object3D, dt: number): void {
  start.time += dt;
  const x = Math.min(1, start.time / SECONDS);
  const t = x * x * x * (x * (6 * x - 15) + 10);
  end.ship.getWorldPosition(foot);
  up.copy(foot).normalize();
  from.subVectors(start.position, foot);
  to.subVectors(end.position, foot);
  const [low, high] = [from.dot(up), to.dot(up)];
  from.addScaledVector(up, -low);
  to.addScaledVector(up, -high);
  const angle = Math.atan2(ahead.crossVectors(from, to).dot(up), from.dot(to));
  const reach = from.length() + (to.length() - from.length()) * t;
  camera.position.copy(foot).addScaledVector(from.normalize().applyAxisAngle(up, angle * t), reach).addScaledVector(up, low + (high - low) * t);
  if (x < 1) renderCameraGround_lift(camera.position, frame);
  else camera.position.copy(end.position);
  camera.up.copy(camera.position).normalize();
  camera.lookAt(look.copy(start.look).lerp(end.look, Math.min(1, t * 1.6)));
  camera.fov = start.fov + (end.fov - start.fov) * t;
  camera.updateProjectionMatrix();
  if (x >= 1) way = null;
}
