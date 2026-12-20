// @file The astronaut moving through the air: the body leans toward where it goes (head first), arms and legs trail.
//
// Off the ground (renderThings' userData.airborne) the walk gives way to this lean, the more the faster it moves
// along the ground; rising and falling alone do not lean it.
import * as THREE from 'three';

/** The parts of the astronaut's rig the lean moves (renderActor). */
export interface RenderActorAirLimbs {
  body: THREE.Object3D;
  head: THREE.Object3D;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
}

/** Per astronaut: air 0 on the ground … 1 in the air (eased), its speed along the ground in its own frame (x left, z forward), where it was. */
interface RenderActorAirState {
  air: number;
  drift: THREE.Vector3;
  last: THREE.Vector3 | null;
}

/** At full speed: how far the body leans toward the movement, and how far the arms and legs trail back (radians). */
const AIR_LEAN = 0.5;
const AIR_ARMS = 1.2;
const AIR_LEGS = 0.8;
/** Speed (world units per second) that gives the full lean. */
const AIR_FULL_SPEED = 3;

const states = new WeakMap<RenderActorAirLimbs, RenderActorAirState>();
const step = new THREE.Vector3();
const inverse = new THREE.Quaternion();

/** 0 on the ground … 1 in the air (as of the last frame): renderActor fades the walk out by it. */
export function renderActorAir_amount(rig: RenderActorAirLimbs): number {
  return states.get(rig)?.air ?? 0;
}

/** Each frame, after the walk and crouch pose: tracks the movement and adds the lean on top. */
export function renderActorAir_update(rig: RenderActorAirLimbs, object: THREE.Object3D, dt: number): void {
  let state = states.get(rig);
  if (!state) states.set(rig, (state = { air: 0, drift: new THREE.Vector3(), last: null }));
  state.air += ((object.userData.airborne ? 1 : 0) - state.air) * Math.min(1, dt * 10);
  step.set(0, 0, 0);
  if (state.last) step.subVectors(object.position, state.last);
  state.last = (state.last ?? new THREE.Vector3()).copy(object.position);
  if (step.length() > 1 || dt <= 0) step.set(0, 0, 0); // a teleport is not movement
  else step.divideScalar(dt).applyQuaternion(inverse.copy(object.quaternion).invert()).setY(0);
  state.drift.lerp(step, Math.min(1, dt * 8));
  if (state.air > 0.01) renderActorAir_lean(rig, state.air, state.drift);
}

/** Adds the lean: `air` 0 … 1, `drift` its speed along the ground in its own frame. */
function renderActorAir_lean(rig: RenderActorAirLimbs, air: number, drift: THREE.Vector3): void {
  const speed = Math.hypot(drift.x, drift.z);
  if (speed < 0.05) return;
  const a = air * Math.min(1, speed / AIR_FULL_SPEED);
  const dx = drift.x / speed; // + = moving left
  const dz = drift.z / speed; // + = moving forward
  // +X rotation tips the top forward (+z); -Z rotation tips it left (+x). Limbs hang down: the same rotations swing them back / right.
  rig.body.rotation.x += AIR_LEAN * a * dz;
  rig.body.rotation.z -= AIR_LEAN * a * dx;
  rig.head.rotation.x -= 0.3 * AIR_LEAN * a * dz; // eyes stay on the way ahead
  for (const arm of [rig.armL, rig.armR]) {
    arm.rotation.x += AIR_ARMS * a * dz;
    arm.rotation.z -= AIR_ARMS * a * dx;
  }
  for (const leg of [rig.legL, rig.legR]) {
    leg.rotation.x += AIR_LEGS * a * dz;
    leg.rotation.z -= AIR_LEGS * a * dx;
  }
}
