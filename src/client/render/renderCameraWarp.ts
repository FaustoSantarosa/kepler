// @file The warp's view: it narrows by the jump's distance, so the target looks exactly as big once narrowed, all through the jump and on arrival.
//
// Loading: the view narrows (ease-out cubic, by zoom factor) to the angle where the body, still far, looks as big as it
// will from the stop point with the normal view. Jump: the angle follows the distance left on every frame, so the body
// keeps that size while everything else rushes by and the view opens; at the stop point it is the normal view again.
// The camera looks at the body meanwhile (narrowed, the ship's own look point would leave it off screen).
import * as THREE from 'three';

/** A warp now, in the drawn frame (world units). */
export interface RenderCameraWarp {
  /** Ticks into it (1 = just pressed). */
  tick: number;
  /** Ticks of loading (the view narrows); the jump follows. */
  load: number;
  /** The body it goes to: its center now, drawn radius, index in the solar system. */
  position: THREE.Vector3;
  radius: number;
  index: number;
  /** From the ship to the body's center when it arrives. */
  arrival: THREE.Vector3;
}

/** Near plane while narrowed (the ship is farther than this): far bodies need the depth precision when magnified. */
const NEAR = 5;
/** How fast the camera lets go of the body after the warp (share per s): as fast as it swings to the landing view. */
const RELEASE_RATE = 1.5;

/** The warp tick drawn now (runs on between game ticks, 20 a second; 0 = none). */
let shown = 0;
/** How far the camera is turned to the body (0..1), and where that body was last seen. */
let aim = 0;
const target = { position: new THREE.Vector3(), index: -1 };
const own = new THREE.Quaternion();
const out = new THREE.Vector3();

/** Not in space (any more): nothing to let go of. */
export function renderCameraWarp_leave(): void {
  shown = 0;
  aim = 0;
}

/** Distance that gives a sphere its size on screen (its outline is a little wider than its radius at its center). */
function renderCameraWarp_reach(distance: number, radius: number): number {
  return Math.sqrt(Math.max(1, distance * distance - radius * radius));
}

/**
 * After the space camera is placed and `camera.fov` is the normal view's: turns it to the warp's body and narrows it.
 * `settled` = the camera stands at its flying distance (not still rising from a take-off). `pulling` = the body holding
 * the ship: after the warp, where the target is now.
 */
export function renderCameraWarp_apply(
  camera: THREE.PerspectiveCamera, ship: THREE.Vector3, warp: RenderCameraWarp | null, settled: boolean,
  pulling: { position: THREE.Vector3; index: number } | null, dt: number,
): void {
  if (!warp) {
    shown = 0;
    if (aim <= 0) return;
    aim = Math.max(0, aim - dt * RELEASE_RATE);
    if (pulling && pulling.index === target.index) target.position.copy(pulling.position);
    renderCameraWarp_turn(camera, aim * aim * (3 - 2 * aim));
    return;
  }
  shown = Math.min(warp.tick + 1, Math.max(warp.tick, shown + dt * 20));
  const share = 1 - Math.pow(1 - Math.min(1, (shown - 1) / Math.max(1, warp.load)), 3); // ease-out cubic
  aim = share;
  target.position.copy(warp.position);
  target.index = warp.index;
  renderCameraWarp_turn(camera, share);
  const end = out.subVectors(camera.position, ship).sub(warp.arrival).length();
  const now = camera.position.distanceTo(warp.position);
  const narrow = renderCameraWarp_reach(end, warp.radius) / renderCameraWarp_reach(now, warp.radius);
  const wide = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(wide * Math.pow(narrow, share)));
  if (settled) camera.near += (NEAR - camera.near) * share; // set back every frame (renderCamera_setSpace)
  camera.updateProjectionMatrix();
}

/** Turns the camera from its own view toward the target by `share`. */
function renderCameraWarp_turn(camera: THREE.PerspectiveCamera, share: number): void {
  own.copy(camera.quaternion);
  camera.lookAt(target.position);
  camera.quaternion.slerpQuaternions(own, camera.quaternion.clone(), share);
}
