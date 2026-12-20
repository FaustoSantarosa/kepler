// @file Where the camera goes: behind the followed thing on a planet, behind the ship's nose in space, or an overview.
import * as THREE from 'three';

/** A position and rotation in the scene (world space). */
export interface RenderCameraPose {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
}

const raycaster = new THREE.Raycaster();
/** Space view: where the camera sits relative to the ship (world units). */
const spaceOffset = new THREE.Vector3(0, 4.5, -12);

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
export function renderCamera_space(camera: THREE.Camera, ship: RenderCameraPose, blend: number): void {
  const nose = new THREE.Vector3(0, 1, 0).applyQuaternion(ship.quaternion);
  const up = new THREE.Vector3(0, 0, -1).applyQuaternion(ship.quaternion);
  // Smooth only the offset from the ship: a fast ship never leaves the camera behind, turns still swing softly.
  const desired = new THREE.Vector3().addScaledVector(nose, -12).addScaledVector(up, 4.5);
  spaceOffset.lerp(desired, blend);
  camera.position.copy(ship.position).add(spaceOffset);
  camera.up.lerp(up, blend).normalize();
  camera.lookAt(ship.position.clone().addScaledVector(nose, 30).addScaledVector(up, 3)); // ship in the lower half, the way ahead clear
}

/** Third-person camera behind and above the followed thing, "up" away from the planet. */
export function renderCamera_follow(
  camera: THREE.Camera,
  target: THREE.Object3D | undefined,
  pose: RenderCameraPose | undefined,
  blend: number,
  overview: { yaw: number; pitch: number; distance: number } | null,
  radius: number,
  obstacles: THREE.Object3D[],
): void {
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
  const desired = position.clone().addScaledVector(up, 2.6).addScaledVector(forward, -4.4);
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
  camera.lookAt(position.clone().addScaledVector(up, 0.8).addScaledVector(forward, 3));
}

/** True if `object` is `root` or inside it (the followed player and what it holds). */
function renderCamera_isPartOf(object: THREE.Object3D, root: THREE.Object3D): boolean {
  for (let o: THREE.Object3D | null = object; o; o = o.parent) if (o === root) return true;
  return false;
}
