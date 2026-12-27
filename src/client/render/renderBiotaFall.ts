// @file Things let go near a complex biota (its cubes, what it excretes) fall to the floor: they fly, turn, bounce a little and come to rest flat. In the creature's own space, the floor at y 0.
import * as THREE from 'three';

export interface RenderBiotaFall {
  at: THREE.Vector3;
  velocity: THREE.Vector3;
  quat: THREE.Quaternion;
  /** Axis × radians per second. */
  spin: THREE.Vector3;
  /** How it lies at rest. */
  flat: THREE.Quaternion;
}

export const renderBiotaFall_GRAVITY = 6;
/** Speed kept on hitting the floor: up, along it; slower than `still` it stays down. */
const BOUNCE = { up: 0.3, along: 0.45, still: 0.5 };
const turn = new THREE.Quaternion();
const axis = new THREE.Vector3();

export function renderBiotaFall_new(at: THREE.Vector3, flat = new THREE.Quaternion()): RenderBiotaFall {
  return { at: at.clone(), velocity: new THREE.Vector3(), quat: flat.clone(), spin: new THREE.Vector3(), flat };
}

/** `r`: how high its middle is when it lies on the floor. */
export function renderBiotaFall_step(fall: RenderBiotaFall, dt: number, r: number): void {
  const { at, velocity, quat, spin } = fall;
  const lies = at.y <= r && velocity.y === 0;
  if (!lies) {
    velocity.y -= renderBiotaFall_GRAVITY * dt;
    at.addScaledVector(velocity, dt);
    const speed = spin.length();
    if (speed > 0) quat.premultiply(turn.setFromAxisAngle(axis.copy(spin).divideScalar(speed), speed * dt));
    if (at.y > r) return;
    at.y = r;
    velocity.set(velocity.x * BOUNCE.along, -velocity.y > BOUNCE.still ? -velocity.y * BOUNCE.up : 0, velocity.z * BOUNCE.along);
    spin.multiplyScalar(0.5);
    return;
  }
  // Down: it slides to a stop and settles flat.
  at.addScaledVector(velocity, dt);
  velocity.multiplyScalar(Math.exp(-9 * dt));
  quat.slerp(fall.flat, 1 - Math.exp(-14 * dt));
}

/** The speed that takes it from where it is to `to` in `seconds`. */
export function renderBiotaFall_throw(fall: RenderBiotaFall, to: THREE.Vector3, seconds: number): void {
  fall.velocity.copy(to).sub(fall.at).divideScalar(seconds);
  fall.velocity.y += (renderBiotaFall_GRAVITY * seconds) / 2;
}
