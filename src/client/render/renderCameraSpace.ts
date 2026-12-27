// @file The space camera: behind the ship's nose (or out along a body's radial line, looking at its center, once its gravity catches the ship), the take-off move. The warp's view: renderCameraWarp.
import * as THREE from 'three';
import type { RenderCameraWarp } from './renderCameraWarp';
import { renderCameraWarp_apply, renderCameraWarp_leave } from './renderCameraWarp';
import { renderThingsLift_SECONDS } from './renderThingsLift';

/** A pose in the scene (world space): the ship's. */
export interface RenderCameraSpacePose {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
}

/** A body the camera may turn to face (scene frame, world units); `index` = the game's body index. */
export interface RenderCameraSpaceBody {
  position: THREE.Vector3;
  radius: number;
  index: number;
}

/** Where the camera sits relative to the ship (world units), smoothed. */
const offset = new THREE.Vector3(0, 4.5, -12);
/** How fast the camera moves to the landing view (out along the pulling body's radial line) or back (share per s). */
const SWING_RATE = 1.5;
/** Take-off: seconds the camera takes to move from the ground view to the space view (as long as the drawn ship's rise). */
const TAKE_OFF = renderThingsLift_SECONDS;
/** Share of the take-off move before the view starts turning from the ship to the way ahead. */
const LOOK_LATER = 0.35;
/**
 * Take-off: the ground camera's place and look point relative to the ship, and its up, when the space view began; how
 * far (0..1) it has moved from there; entering = not placed in space yet.
 */
const from = { offset: new THREE.Vector3(), look: new THREE.Vector3(), up: new THREE.Vector3(), done: 1, entering: true };
const forward = new THREE.Vector3();
/**
 * 0 behind the ship … 1 the landing view: out from the ship along the pulling body's radial line, looking at its
 * center. `facing` = moving there (a body's gravity caught the ship in flight); `puller` = the last pulling body seen
 * (-2 = none seen yet this flight: the planet left behind holds the ship at take-off, which does not count).
 */
let swing = 0;
let facing = false;
let puller = -2;
/** The pulling body's center (kept while the camera eases back after it lets go) and the radial line out through the ship. */
const center = new THREE.Vector3();
const radial = new THREE.Vector3();
const landUp = new THREE.Vector3();
const lookWay = new THREE.Vector3();
const landWay = new THREE.Vector3();

/** The take-off move's eased share, 0 (ground view) … 1 (space view); 0 before the first space frame. Widens the view with it. */
export function renderCameraSpace_takeOff(): number {
  if (from.entering) return 0;
  const u = from.done;
  return u * u * u * (u * (u * 6 - 15) + 10);
}

/** Back on the ground: the next flight starts behind the ship. */
export function renderCameraSpace_leave(): void {
  swing = 0;
  facing = false;
  puller = -2;
  from.entering = true;
  renderCameraWarp_leave();
}

/**
 * Places the camera: behind the ship's tail and a little above, looking past its nose; "up" is the ship's back. The ship
 * stays put on screen; turns swing the camera softly round behind it. `camera.fov` comes in as the space view's; a warp
 * narrows it and turns the camera to its target (renderCameraWarp). `pulling` = the body whose gravity holds the
 * ship: as soon as it catches the ship in flight, the camera moves to the same distance from the ship out along that
 * body's radial line and looks at the body's center (whatever the ship's nose does), and back once it lets go.
 */
export function renderCameraSpace_place(
  camera: THREE.PerspectiveCamera, ship: RenderCameraSpacePose, blend: number, dt: number, warp: RenderCameraWarp | null,
  pulling: RenderCameraSpaceBody | null,
): void {
  renderCameraSpace_move(camera, ship, blend, dt, warp ? null : pulling);
  renderCameraWarp_apply(camera, ship.position, warp, from.done >= 1, pulling, dt);
}

/** The camera's place and look without a warp's part; `body` = the pulling body (none in a warp). */
function renderCameraSpace_move(camera: THREE.PerspectiveCamera, ship: RenderCameraSpacePose, blend: number, dt: number, body: RenderCameraSpaceBody | null): void {
  const nose = new THREE.Vector3(0, 1, 0).applyQuaternion(ship.quaternion);
  const up = new THREE.Vector3(0, 0, -1).applyQuaternion(ship.quaternion);
  renderCameraSpace_swing(body, dt);
  const e = swing * swing * (3 - 2 * swing); // eased
  // Behind the ship's tail and a little above; the landing view: as far from the ship, out along the radial line.
  const behind = new THREE.Vector3().addScaledVector(nose, -12).addScaledVector(up, 4.5);
  const desired = behind.clone();
  if (body) center.copy(body.position);
  radial.subVectors(ship.position, center).normalize();
  if (e > 0) {
    // Direction and distance apart, so the camera keeps its distance on the way round (a straight blend cuts closer).
    landWay.copy(radial).multiplyScalar(behind.length());
    desired.copy(renderCameraSpace_mixWay(behind, landWay, e, up));
    // Up for the landing view: the camera's own up laid flat across the radial line (no roll with the ship).
    landUp.copy(camera.up).addScaledVector(radial, -camera.up.dot(radial));
    if (landUp.lengthSq() < 0.01) landUp.copy(up).addScaledVector(radial, -up.dot(radial));
    if (landUp.lengthSq() < 0.01) landUp.copy(nose).addScaledVector(radial, -nose.dot(radial));
    landUp.normalize();
  }
  if (from.entering) {
    // Just took off: start from where the ground camera is, relative to the (drawn, still grounded) ship.
    from.entering = false;
    from.offset.subVectors(camera.position, ship.position);
    // What it looks at: the point of its line of sight nearest the ship.
    camera.getWorldDirection(forward);
    from.look.copy(from.offset).addScaledVector(forward, Math.max(1, -from.offset.dot(forward)));
    from.up.copy(camera.up);
    from.done = 0;
    offset.copy(desired);
    camera.up.copy(up);
  }
  offset.lerp(desired, blend);
  camera.up.lerp(e > 0 ? up.clone().lerp(landUp, e) : up, blend).normalize();
  const lookAt = new THREE.Vector3().addScaledVector(nose, 30).addScaledVector(up, 3); // ship in the lower half, the way ahead clear
  if (from.done < 1) {
    // Rides with the drawn ship as it rises (renderThingsLift); distance, look point and up glide over on one curve.
    from.done = Math.min(1, from.done + dt / TAKE_OFF);
    const s = renderCameraSpace_takeOff();
    // Direction and distance blended apart, so the distance only grows (a straight blend would cut the corner, closer first).
    const length = from.offset.length() + (offset.length() - from.offset.length()) * s;
    const way = from.offset.clone().normalize().lerp(offset.clone().normalize(), s).setLength(length);
    camera.position.copy(ship.position).add(way);
    // The view turns to the way ahead only after LOOK_LATER of the move: first the ground falls away under the ship.
    const v = Math.max(0, (from.done - LOOK_LATER) / (1 - LOOK_LATER));
    const turn = v * v * v * (v * (v * 6 - 15) + 10);
    camera.up.copy(from.up).lerp(up, turn).normalize();
    camera.lookAt(ship.position.clone().add(from.look.clone().lerp(lookAt, turn)));
    return;
  }
  camera.position.copy(ship.position).add(offset);
  if (e > 0) {
    // From where the camera is: the way ahead, turning to the pulling body's center.
    lookWay.copy(lookAt).add(ship.position).sub(camera.position);
    landWay.subVectors(center, camera.position);
    camera.lookAt(camera.position.clone().add(renderCameraSpace_mixWay(lookWay.normalize(), landWay.normalize(), e, camera.up)));
    return;
  }
  camera.lookAt(ship.position.clone().add(lookAt));
}

/** Between two offsets by share `s`: direction and length blended apart; `aside` breaks the tie when they point opposite ways. */
function renderCameraSpace_mixWay(a: THREE.Vector3, b: THREE.Vector3, s: number, aside: THREE.Vector3): THREE.Vector3 {
  const length = a.length() + (b.length() - a.length()) * s;
  const way = a.clone().normalize().lerp(b.clone().normalize(), s);
  if (way.lengthSq() < 1e-4) way.addScaledVector(aside, 0.02);
  return way.setLength(length);
}

/** Moves to the landing view as soon as a body's gravity catches the ship in flight (not the one it took off from), and eases the swing. */
function renderCameraSpace_swing(body: RenderCameraSpaceBody | null, dt: number): void {
  const index = body ? body.index : -1;
  if (puller === -2) puller = index; // take-off: the planet left behind already holds the ship
  else if (index !== puller) {
    puller = index;
    facing = index >= 0;
  }
  if (index < 0) facing = false;
  const step = Math.min(1, dt * SWING_RATE);
  swing = facing ? Math.min(1, swing + step) : Math.max(0, swing - step);
}
