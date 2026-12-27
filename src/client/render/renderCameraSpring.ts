// @file Critically damped springs for the camera: they glide to a target without overshooting, and a change of target never jolts them (speed stays continuous).
import * as THREE from 'three';

export interface RenderCameraSpring {
  value: number;
  velocity: number;
}

export interface RenderCameraSpringVector {
  value: THREE.Vector3;
  velocity: THREE.Vector3;
}

const offset = new THREE.Vector3();
const push = new THREE.Vector3();

export const renderCameraSpring_create = (value = 0): RenderCameraSpring => ({ value, velocity: 0 });

export const renderCameraSpring_createVector = (): RenderCameraSpringVector => ({ value: new THREE.Vector3(), velocity: new THREE.Vector3() });

/** At rest on `at`. */
export function renderCameraSpring_reset(spring: RenderCameraSpring, at: number): void {
  spring.value = at;
  spring.velocity = 0;
}

/** At rest on `at`. */
export function renderCameraSpring_resetVector(spring: RenderCameraSpringVector, at: THREE.Vector3): void {
  spring.value.copy(at);
  spring.velocity.set(0, 0, 0);
}

/** Moves toward `target` for dt seconds (exact, so stable at any frame rate; it trails a moving target by 2 / rate seconds). Returns the value. */
export function renderCameraSpring_to(spring: RenderCameraSpring, target: number, rate: number, dt: number): number {
  const decay = Math.exp(-rate * dt);
  const away = spring.value - target;
  const moved = (away * rate + spring.velocity) * dt;
  spring.velocity = (spring.velocity - moved * rate) * decay;
  spring.value = target + (away + moved) * decay;
  return spring.value;
}

/** The same for a point or a direction. */
export function renderCameraSpring_toVector(spring: RenderCameraSpringVector, target: THREE.Vector3, rate: number, dt: number): THREE.Vector3 {
  const decay = Math.exp(-rate * dt);
  offset.subVectors(spring.value, target);
  push.copy(offset).multiplyScalar(rate).add(spring.velocity).multiplyScalar(dt);
  spring.velocity.addScaledVector(push, -rate).multiplyScalar(decay);
  return spring.value.copy(target).add(offset.add(push).multiplyScalar(decay));
}
