// @file The camera taking a hit: the view jerks a little to one side, is thrown to the other and rattles back, all within a third of a second (user 2026-12-27: short, quick and violent).
//
// Only the drawn camera turns, about its own axes, and the turn is taken off again before the camera is placed next
// frame: its springs never feel it (decision 0100, an exception to 0055). Numbers: config_CAMERA_HIT; `strength` 0 = off.
import * as THREE from 'three';
import { config_CAMERA_HIT } from '../../shared/config';

/** The hits under way: seconds since each, how far it throws the view (radians), to which side. */
let hits: { time: number; far: number; side: number }[] = [];
let side = 1;
/** The turn on the camera now. */
const turn = new THREE.Quaternion();
const angles = new THREE.Euler(0, 0, 0, 'YXZ');

/** The player lost this many points. */
export function renderCameraHit_start(points: number): void {
  const c = config_CAMERA_HIT;
  const degrees = Math.min(c.mostDegrees, c.degrees + c.pointDegrees * (points - 1)) * c.strength;
  if (degrees <= 0) return;
  side = -side;
  hits.push({ time: 0, far: THREE.MathUtils.degToRad(degrees), side });
}

/** How far the view is turned at a time after a hit: a little below 0 (winding up), then 1 at once, then back past 0 and still. */
export function renderCameraHit_curve(time: number): number {
  const c = config_CAMERA_HIT;
  if (time < c.windSeconds) return -c.wind * Math.sin((time / c.windSeconds) * (Math.PI / 2)) ** 2;
  const thrown = (time - c.windSeconds) / c.throwSeconds;
  if (thrown < 1) return -c.wind + (1 + c.wind) * (1 - (1 - thrown) ** 3);
  const back = time - c.windSeconds - c.throwSeconds;
  return Math.exp(-back * c.backRate) * Math.cos(back * c.backSwing);
}

/** Before the camera is placed: last frame's turn off. */
export function renderCameraHit_lift(camera: THREE.Camera): void {
  camera.quaternion.multiply(turn.invert());
  turn.identity();
}

/** Once it is placed: turned by the hits under way. */
export function renderCameraHit_apply(camera: THREE.Camera, dt: number): void {
  if (hits.length === 0) return;
  const c = config_CAMERA_HIT;
  const over = c.windSeconds + c.throwSeconds + 5 / c.backRate;
  let yaw = 0;
  for (const hit of hits) {
    hit.time += dt;
    yaw += renderCameraHit_curve(hit.time) * hit.far * hit.side;
  }
  hits = hits.filter((hit) => hit.time < over);
  turn.setFromEuler(angles.set(-Math.abs(yaw) * c.pitch, yaw, -yaw * c.roll));
  camera.quaternion.multiply(turn);
}
