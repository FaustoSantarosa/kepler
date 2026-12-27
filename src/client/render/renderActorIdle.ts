// @file The astronaut standing still: it breathes, shifts its weight and looks about; with nothing to breathe it is dizzy instead, bent forward, head and hands hanging, swaying (renderActorMotion.config.json "idle", "dizzy"). Both fade out while it walks or is off the ground, asleep or ducked.
import type * as THREE from 'three';
import type { RenderActorPoseRig } from './renderActorPose';
import { renderActorPose_apply, renderActorPose_motion } from './renderActorPose';

interface RenderActorIdleState {
  phase: number;
  idle: number;
  dizzy: number;
}

/** How fast each comes and goes (per s), and how much of the dizziness is left while walking. */
const EASE = { idle: 3, dizzy: 2.5 };
const DIZZY_WALK = 0.5;
const states = new WeakMap<RenderActorPoseRig, RenderActorIdleState>();

/** Each frame, after the walk and the turn; `still`: 1 standing on the ground … 0 walking or in the air. */
export function renderActorIdle_update(rig: RenderActorPoseRig, object: THREE.Object3D, dt: number, still: number): void {
  let state = states.get(rig);
  if (!state) states.set(rig, (state = { phase: Math.random() * 100, idle: 0, dizzy: 0 })); // never two in step
  const up = object.userData.asleep || object.userData.flying ? 0 : 1 - Math.min(1, rig.crouch);
  const dizzy = object.userData.dizzy && !object.userData.airborne ? up * Math.max(DIZZY_WALK, still) : 0;
  state.dizzy += (dizzy - state.dizzy) * Math.min(1, dt * EASE.dizzy);
  state.idle += (up * still * (1 - state.dizzy) - state.idle) * Math.min(1, dt * EASE.idle);
  const motion = renderActorPose_motion();
  state.phase += dt * ((motion.idle.rate ?? 1) * (1 - state.dizzy) + (motion.dizzy.rate ?? 1) * state.dizzy);
  const input = { t: 0, phase: state.phase, crouch: 0, angle: 0 };
  if (state.idle > 0.01) renderActorPose_apply(rig, motion.idle, { ...input, amount: state.idle }, false);
  if (state.dizzy > 0.01) renderActorPose_apply(rig, motion.dizzy, { ...input, amount: state.dizzy }, false);
}
