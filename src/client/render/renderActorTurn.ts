// @file The astronaut turning on the spot (Q/E): little steps to the side it turns to, the head first (renderActorMotion.config.json "turn"). Fades out while it walks or is off the ground.
import * as THREE from 'three';
import type { RenderActorPoseRig } from './renderActorPose';
import { renderActorPose_apply, renderActorPose_motion } from './renderActorPose';

/** Per astronaut: its turn last frame, how fast it turns now (radians/s, + = left, smoothed), the steps' phase and amount. */
interface RenderActorTurnState {
  last: THREE.Quaternion | null;
  speed: number;
  phase: number;
  amount: number;
}

/** How fast the measured speed follows (per s): the facing glides in short steps. */
const FOLLOW = 14;
const states = new WeakMap<RenderActorPoseRig, RenderActorTurnState>();
const delta = new THREE.Quaternion();

/** Each frame, after the walk and crouch pose; `still`: 1 standing on the ground … 0 walking or in the air. */
export function renderActorTurn_update(rig: RenderActorPoseRig, object: THREE.Object3D, dt: number, still: number): void {
  let state = states.get(rig);
  if (!state) states.set(rig, (state = { last: null, speed: 0, phase: 0, amount: 0 }));
  let yaw = 0;
  if (state.last) {
    delta.copy(state.last).invert().multiply(object.quaternion);
    yaw = 2 * Math.atan2(delta.y, delta.w);
    if (yaw > Math.PI) yaw -= 2 * Math.PI;
    else if (yaw < -Math.PI) yaw += 2 * Math.PI;
  }
  state.last = (state.last ?? new THREE.Quaternion()).copy(object.quaternion);
  if (Math.abs(yaw) > 1) yaw = 0; // put down facing another way, not a turn
  state.speed += (yaw / dt - state.speed) * Math.min(1, dt * FOLLOW);
  const { turn } = renderActorPose_motion();
  state.amount += (Math.min(1, Math.abs(state.speed) / (turn.fullSpeed ?? 1.5)) * still - state.amount) * Math.min(1, dt * 12);
  state.phase += Math.abs(state.speed) * dt * (turn.rate ?? 5);
  if (state.amount < 0.01) return;
  renderActorPose_apply(rig, turn, { t: 0, phase: state.phase, amount: state.amount, crouch: 0, angle: state.speed < 0 ? -Math.PI / 2 : Math.PI / 2 }, false);
}
