// @file The space camera: behind the ship's nose (or in front, facing a body whose gravity holds the ship), the take-off move, the warp's narrowing view.
import * as THREE from 'three';
import { renderThingsLift_SECONDS } from './renderThingsLift';

/** A pose in the scene (world space): the ship's. */
export interface RenderCameraSpacePose {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
}

/** A body the camera may turn to face (scene frame, world units). */
export interface RenderCameraSpaceBody {
  position: THREE.Vector3;
  radius: number;
}

/** Where the camera sits relative to the ship (world units), smoothed. */
const offset = new THREE.Vector3(0, 4.5, -12);
/** Warp: ticks of loading (the view narrows to WARP_NARROW of the ground view's angle), then of the jump (eases back); both ease-out cubic. */
const WARP_LOAD = 60;
const WARP_JUMP = 60;
const WARP_NARROW = 0.25;
/** How fast the camera swings round to face a pulling body or back (share of the half-turn per s). */
const SWING_RATE = 1.5;
/** The nose pointing this far away from the pulling body (cosine of its angle to "straight away") swings the camera round; back below FACE_BACK. */
const FACE_AWAY = 0.25;
const FACE_BACK = 0;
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
/** The warp tick drawn now (runs on between game ticks, 20 a second; 0 = none). */
let warpShown = 0;
/** 0 behind the ship … 1 in front of it, looking back at the pulling body; whether it is swinging there. */
let swing = 0;
let facing = false;
const look = new THREE.Vector3();
const side = new THREE.Vector3();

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
  from.entering = true;
}

/**
 * Places the camera: behind the ship's tail and a little above, looking past its nose; "up" is the ship's back. The ship
 * stays put on screen; turns swing the camera softly round behind it. `camera.fov` comes in as the space view's;
 * `groundFov` = the ground view's (a warp narrows to a quarter of it). `pulling`: once the nose turns away from the
 * nearest body, the camera swings round the ship's top to its front, looking back past it at that body (not in a warp).
 */
export function renderCameraSpace_place(
  camera: THREE.PerspectiveCamera, ship: RenderCameraSpacePose, blend: number, dt: number, warp: number,
  pulling: readonly RenderCameraSpaceBody[] | null, groundFov: number,
): void {
  warpShown = warp <= 0 ? 0 : Math.min(warp + 1, Math.max(warp, warpShown + dt * 20));
  const k = Math.max(0, warpShown - 1);
  if (warpShown > 0) {
    const narrow = groundFov * WARP_NARROW;
    const f = 1 - Math.pow(1 - Math.min(1, k < WARP_LOAD ? k / WARP_LOAD : (k - WARP_LOAD) / WARP_JUMP), 3); // ease-out cubic
    camera.fov = k < WARP_LOAD ? camera.fov + (narrow - camera.fov) * f : narrow + (camera.fov - narrow) * f;
    camera.updateProjectionMatrix();
  }
  const nose = new THREE.Vector3(0, 1, 0).applyQuaternion(ship.quaternion);
  const up = new THREE.Vector3(0, 0, -1).applyQuaternion(ship.quaternion);
  renderCameraSpace_swing(ship.position, nose, warp > 0 ? null : pulling, dt);
  // Turned by the (eased) swing about the ship's top: the direction the camera looks along.
  const angle = Math.PI * swing * swing * (3 - 2 * swing);
  side.crossVectors(up, nose).normalize();
  look.copy(nose).multiplyScalar(Math.cos(angle)).addScaledVector(side, Math.sin(angle));
  // Smooth only the offset from the ship: a fast ship never leaves the camera behind, turns still swing softly.
  const desired = new THREE.Vector3().addScaledVector(look, -12).addScaledVector(up, 4.5);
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
  camera.up.lerp(up, blend).normalize();
  const lookAt = new THREE.Vector3().addScaledVector(look, 30).addScaledVector(up, 3); // ship in the lower half, the way ahead clear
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
  camera.lookAt(ship.position.clone().add(lookAt));
}

/** Faces the nearest pulling body once the nose points away from it (with a margin both ways), and eases the swing. */
function renderCameraSpace_swing(at: THREE.Vector3, nose: THREE.Vector3, pulling: readonly RenderCameraSpaceBody[] | null, dt: number): void {
  let nearest: RenderCameraSpaceBody | null = null;
  for (const body of pulling ?? []) {
    if (!nearest || at.distanceTo(body.position) - body.radius < at.distanceTo(nearest.position) - nearest.radius) nearest = body;
  }
  if (!nearest) facing = false;
  else {
    const away = nose.dot(side.subVectors(at, nearest.position).normalize());
    facing = facing ? away > FACE_BACK : away > FACE_AWAY;
  }
  const step = Math.min(1, dt * SWING_RATE);
  swing = facing ? Math.min(1, swing + step) : Math.max(0, swing - step);
}
