// @file Where the camera goes: behind the followed thing on a planet, behind the ship's nose in space, or an overview.
//
// On a planet the camera has a pose that eases between standing, ducked (lower, wider, looking up at the sky) and
// in the air (higher, narrower, looking down at the ground). Every change is smoothed: the camera never jumps.
import * as THREE from 'three';

/** A position and rotation in the scene (world space). */
export interface RenderCameraPose {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
}

const raycaster = new THREE.Raycaster();
/** Space view: where the camera sits relative to the ship (world units). */
const spaceOffset = new THREE.Vector3(0, 4.5, -12);

/** Camera poses behind the followed astronaut (world units, degrees). `look*` = the point it looks at, from the feet. */
export const renderCamera_POSES = {
  stand: { height: 2.6, back: 4.4, lookUp: 0.8, lookAhead: 3, fov: 60 },
  duck: { height: 1.0, back: 3.6, lookUp: 2.6, lookAhead: 4, fov: 72 },
  jump: { height: 3.8, back: 4.9, lookUp: -0.3, lookAhead: 2.6, fov: 50 },
};
/** How fast the pose follows (per second, exponential): ducking and jumping ease in over about half a second. */
const POSE_RATE = 4;
/** Duck and jump amounts now (0..1), smoothed. */
const stance = { duck: 0, jump: 0 };

/** Where an object really is in the scene (things sit inside the turned frame group). */
// Things drawn instanced (renderBatches) are placeholders with no parent: their transform is relative to `frame`.
export function renderCamera_worldPose(object: THREE.Object3D, frame: THREE.Object3D): RenderCameraPose {
  object.updateMatrixWorld(true);
  const position = object.getWorldPosition(new THREE.Vector3());
  const quaternion = object.getWorldQuaternion(new THREE.Quaternion());
  if (!object.parent) {
    frame.updateMatrixWorld(true);
    position.applyMatrix4(frame.matrixWorld);
    quaternion.premultiply(frame.getWorldQuaternion(new THREE.Quaternion()));
  }
  return { position, quaternion };
}

/** Near/far planes: the space view must reach bodies thousands of units away. */
export function renderCamera_setSpace(camera: THREE.PerspectiveCamera, space: boolean): void {
  const near = space ? 0.1 : 0.05;
  const far = space ? 60000 : 4000;
  if (camera.near === near && camera.far === far) return;
  camera.near = near;
  camera.far = far;
  camera.updateProjectionMatrix();
}

/** Space view: behind the ship's tail and a little above, looking past its nose; "up" is the ship's back. */
export function renderCamera_space(camera: THREE.PerspectiveCamera, ship: RenderCameraPose, blend: number, dt: number): void {
  renderCamera_ease(camera, 0, 0, dt);
  const nose = new THREE.Vector3(0, 1, 0).applyQuaternion(ship.quaternion);
  const up = new THREE.Vector3(0, 0, -1).applyQuaternion(ship.quaternion);
  // Smooth only the offset from the ship: a fast ship never leaves the camera behind, turns still swing softly.
  const desired = new THREE.Vector3().addScaledVector(nose, -12).addScaledVector(up, 4.5);
  spaceOffset.lerp(desired, blend);
  camera.position.copy(ship.position).add(spaceOffset);
  camera.up.lerp(up, blend).normalize();
  camera.lookAt(ship.position.clone().addScaledVector(nose, 30).addScaledVector(up, 3)); // ship in the lower half, the way ahead clear
}

/** Eases the duck/jump amounts toward their targets and sets the field of view from them. */
function renderCamera_ease(camera: THREE.PerspectiveCamera, duck: number, jump: number, dt: number): void {
  const k = 1 - Math.exp(-POSE_RATE * dt);
  stance.duck += (duck - stance.duck) * k;
  stance.jump += (jump - stance.jump) * k;
  const fov = renderCamera_mix('fov');
  if (Math.abs(camera.fov - fov) > 0.01) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
}

/** One pose value for the current duck/jump amounts. */
function renderCamera_mix(key: keyof typeof renderCamera_POSES.stand): number {
  const p = renderCamera_POSES;
  return p.stand[key] + (p.duck[key] - p.stand[key]) * stance.duck + (p.jump[key] - p.stand[key]) * stance.jump;
}

/** Third-person camera behind and above the followed thing, "up" away from the planet; ducking and jumping change the pose. */
export function renderCamera_follow(
  camera: THREE.PerspectiveCamera,
  target: THREE.Object3D | undefined,
  pose: RenderCameraPose | undefined,
  blend: number,
  dt: number,
  overview: { yaw: number; pitch: number; distance: number } | null,
  radius: number,
  obstacles: THREE.Object3D[],
): void {
  const duck = target ? Math.min(1, Math.max(0, Number(target.userData.crouch) || 0)) : 0;
  const jump = target?.userData.airborne ? 1 : 0;
  renderCamera_ease(camera, duck, duck > 0 ? 0 : jump, dt);
  if (!target) {
    const view = overview ?? { yaw: 0, pitch: 0, distance: radius * 4 };
    const from = new THREE.Vector3(
      Math.sin(view.yaw) * Math.cos(view.pitch),
      Math.sin(view.pitch),
      Math.cos(view.yaw) * Math.cos(view.pitch),
    ).multiplyScalar(view.distance);
    camera.up.set(0, 1, 0);
    camera.position.lerp(from, overview ? 1 : blend);
    camera.lookAt(0, 0, 0);
    return;
  }
  const position = pose ? pose.position : target.position;
  const up = position.clone().normalize();
  const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(pose ? pose.quaternion : target.quaternion);
  const desired = position.clone().addScaledVector(up, renderCamera_mix('height')).addScaledVector(forward, -renderCamera_mix('back'));
  // Something big between the player and the camera (the ship, a tree): move the camera in front of it.
  const head = position.clone().addScaledVector(up, 1.2);
  const toCamera = desired.clone().sub(head);
  const distance = toCamera.length();
  raycaster.set(head, toCamera.normalize());
  raycaster.far = distance;
  const hit = raycaster.intersectObjects(obstacles, true).find((h) => h.distance > 0.7 && !renderCamera_isPartOf(h.object, target)); // near hits = own helmet, tank…
  if (hit) desired.copy(head).addScaledVector(toCamera, Math.max(0.6, hit.distance - 0.3));
  camera.position.lerp(desired, blend);
  camera.up.lerp(up, blend).normalize();
  camera.lookAt(position.clone().addScaledVector(up, renderCamera_mix('lookUp')).addScaledVector(forward, renderCamera_mix('lookAhead')));
}

/** True if `object` is `root` or inside it (the followed player and what it holds). */
function renderCamera_isPartOf(object: THREE.Object3D, root: THREE.Object3D): boolean {
  for (let o: THREE.Object3D | null = object; o; o = o.parent) if (o === root) return true;
  return false;
}
