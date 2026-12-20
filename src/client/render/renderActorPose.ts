// @file The astronaut's poses on top of the walk: the crouch (push-off before a jump, or the duck) and one per action.
//
// renderActor builds the rig and runs the walk; these functions set the limbs for a crouch amount or an action's time.
import type * as THREE from 'three';
import type { RenderActorAction } from './renderActor';

/** Torso, arms and legs: this size of the first version (positions and shapes). */
export const renderActorPose_BODY_SCALE = 0.85;
export const renderActorPose_HIP_Y = 0.27 * renderActorPose_BODY_SCALE;
/** Arms tilt out this much from straight down (radians); shoulders sit inside the torso. */
export const renderActorPose_ARM_REST = 0.2;
const ARM_REST = renderActorPose_ARM_REST;
const HIP_Y = renderActorPose_HIP_Y;
/** Fully ducked: how far the body goes down (the legs shorten under it, feet stay on the ground). */
const DUCK_DROP = 0.1;
/** How far a bump lunges toward what blocked it (world units, about a third of a cell). */
const BUMP_REACH = 0.3;

export interface RenderActorPoseRig {
  body: THREE.Group;
  torso: THREE.Object3D;
  head: THREE.Object3D;
  /** The helmet lamp (crew only). */
  lamp: THREE.SpotLight | null;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
  action: RenderActorAction | null;
  /** 0..1 through the action. */
  actionTime: number;
  /** Direction of the action from the facing (radians, + = left; local +z forward, +x left). */
  actionAngle: number;
  walkPhase: number;
  walkAmount: number;
  /** Drawn crouch 0..1, eased toward the game's. */
  crouch: number;
  last: THREE.Vector3 | null;
}

/** Crouch c (0..1): body sinks and leans, legs shorten under it (feet stay down) and spread, arms swing back. */
export function renderActorPose_crouch(rig: RenderActorPoseRig, c: number): void {
  const drop = DUCK_DROP * c;
  rig.body.position.y -= drop;
  rig.legL.scale.y = rig.legR.scale.y = (HIP_Y - drop) / HIP_Y;
  rig.legL.rotation.z += 0.12 * c;
  rig.legR.rotation.z -= 0.12 * c;
  rig.torso.rotation.x = 0.3 * c;
  rig.head.rotation.x = -0.2 * c;
  rig.armL.rotation.x += 0.7 * c;
  rig.armR.rotation.x += 0.7 * c;
  rig.armL.rotation.z += 0.15 * c;
  rig.armR.rotation.z -= 0.15 * c;
}

/** The action's pose at t (0..1). Arms hang down; a negative X rotation swings them forward. */
export function renderActorPose_action(rig: RenderActorPoseRig, action: RenderActorAction, t: number): void {
  const s = Math.sin(Math.PI * t); // 0 → 1 → 0
  switch (action) {
    case 'punch':
      rig.armR.rotation.x = -1.6 * s;
      rig.body.rotation.y = -0.35 * s;
      break;
    case 'grab':
    case 'drop': {
      const k = action === 'grab' ? 1 : 0.7;
      rig.body.rotation.x = 0.45 * s * k;
      rig.armL.rotation.x = rig.armR.rotation.x = -1.1 * s * k;
      rig.legL.rotation.x = rig.legR.rotation.x = -0.25 * s * k;
      break;
    }
    case 'throw':
      rig.armR.rotation.x = 1.6 * Math.sin(Math.PI * 2 * t) * (t < 0.5 ? 1 : 1.5);
      rig.body.rotation.y = -0.4 * Math.sin(Math.PI * 2 * t);
      break;
    case 'eat':
      rig.armR.rotation.x = -2.3 * s;
      rig.armR.rotation.z = -ARM_REST + 0.5 * s;
      rig.head.rotation.x = 0.25 * Math.sin(Math.PI * 4 * t) * s;
      break;
    case 'jump':
      rig.armL.rotation.x = rig.armR.rotation.x = -2.6 * s;
      rig.legL.rotation.x = -0.5 * s;
      rig.legR.rotation.x = 0.3 * s;
      break;
    case 'land':
      rig.body.scale.set(1 + 0.08 * s, 1 - 0.16 * s, 1 + 0.08 * s);
      rig.armL.rotation.z = ARM_REST + 0.5 * s;
      rig.armR.rotation.z = -ARM_REST - 0.5 * s;
      break;
    case 'give':
      rig.armL.rotation.x = rig.armR.rotation.x = -1.4 * s;
      rig.body.rotation.x = 0.15 * s;
      break;
    case 'store':
      rig.armR.rotation.x = 2.2 * s;
      rig.armR.rotation.z = -ARM_REST - 0.4 * s;
      rig.head.rotation.y = -0.4 * s;
      break;
    case 'helmet':
      rig.armL.rotation.x = rig.armR.rotation.x = -2.7 * s;
      rig.armL.rotation.z = ARM_REST - 0.35 * s;
      rig.armR.rotation.z = -ARM_REST + 0.35 * s;
      rig.head.rotation.x = -0.15 * s;
      break;
    case 'bump': {
      // A short step toward what blocked it and straight back: the walk did not happen. The whole pose follows the
      // direction (fwd: +1 ahead … −1 behind; side: +1 left … −1 right): the stepping leg, the arms reaching for the
      // obstacle and the lean all go that way. Behind is shorter: the camera may sit close behind (renderCamera).
      const fwd = Math.cos(rig.actionAngle);
      const side = Math.sin(rig.actionAngle);
      const reach = BUMP_REACH * s * (1 - 0.35 * Math.max(0, -fwd));
      rig.body.position.x = side * reach;
      rig.body.position.z = fwd * reach;
      rig.body.rotation.x = 0.12 * s * fwd;
      rig.body.rotation.z = -0.12 * s * side;
      rig.legL.rotation.x = -0.5 * s * fwd;
      rig.legR.rotation.x = 0.3 * s * fwd;
      rig.legL.rotation.z = 0.35 * s * Math.max(0, side);
      rig.legR.rotation.z = -0.35 * s * Math.max(0, -side);
      rig.armL.rotation.x = rig.armR.rotation.x = -0.7 * s * fwd;
      rig.armL.rotation.z = ARM_REST + 0.6 * s * Math.max(0, side);
      rig.armR.rotation.z = -ARM_REST - 0.6 * s * Math.max(0, -side);
      break;
    }
    case 'use':
      rig.armL.rotation.x = -0.9 * s + 0.2 * Math.sin(Math.PI * 6 * t) * s;
      rig.armR.rotation.x = -0.9 * s - 0.2 * Math.sin(Math.PI * 6 * t) * s;
      rig.head.rotation.x = 0.3 * s;
      break;
  }
}
