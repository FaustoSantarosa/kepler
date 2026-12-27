// @file Each frame's camera for the world: in space, following a thing or over the planet (renderCamera), in front of the ship at the flight's start (renderCameraStart), still at a landed ship's door while the player climbs in and sits inside (renderCameraDoor); and the light out of the ship's door.
import * as THREE from 'three';
import { type RenderBubblesSpeech, renderBubbles_speech } from './renderBubbles';
import type { RenderCameraPose } from './renderCamera';
import { renderCamera_follow, renderCamera_settled, renderCamera_space, renderCamera_worldPose } from './renderCamera';
import { renderCameraDoor_begin, renderCameraDoor_update } from './renderCameraDoor';
import { renderCameraHit_apply, renderCameraHit_lift } from './renderCameraHit';
import type { RenderCameraSpaceBody } from './renderCameraSpace';
import { renderCameraLand_share, renderCameraLand_stop } from './renderCameraLand';
import { renderCameraStart_swing, renderCameraStart_update } from './renderCameraStart';
import type { RenderCameraWarp } from './renderCameraWarp';
import { renderCells_typeSize } from './renderCells';
import { renderThings_shown } from './renderThings';
import { renderShipDoorLight_create, renderShipDoorLight_update } from './renderShipDoorLight';
import type { RenderShipDoorGameDoor } from './renderShipDoorGame';

export interface RenderWorldCameraView {
  /** The followed thing and where it is in the scene (undefined: the whole planet, `overview`). */
  target: THREE.Object3D | undefined;
  pose: RenderCameraPose | undefined;
  /** Flying in space: the warp under way and the body whose gravity holds the ship; null on the ground. */
  space: { warp: RenderCameraWarp | null; pulling: RenderCameraSpaceBody | null } | null;
  overview: { yaw: number; pitch: number; distance: number } | null;
  /** The crew ship, and whether the flight just began: the camera stands in front of its door. */
  ship: THREE.Object3D | undefined;
  start: boolean;
  /** The player is climbing into that ship (still followed itself). */
  boarding: boolean;
  /** Whoever the followed astronaut is in a conversation with. */
  speaker: { object: THREE.Object3D; top: number; speech: RenderBubblesSpeech | null } | null; // top: how high its body goes over its feet
  /** The planet's radius and the group its things are in. */
  radius: number;
  frame: THREE.Object3D;
}

let light: THREE.SpotLight | null = null;
/** Last frame: whether anything was followed, and in space. */
let last = { followed: false, space: false };
/** The player got into the landed ship: the camera stays at its door until they get out or take off (user 2026-12-27). */
let held = false;

/** Once: the door's light joins the scene (always there, renderShipDoorLight). */
export function renderWorldCamera_init(scene: THREE.Scene): void {
  light = renderShipDoorLight_create(scene, true);
}

/** How high a thing's body goes over its feet (0: not shown). */
export function renderWorldCamera_top(id: number): number {
  const shown = renderThings_shown(id);
  return shown ? renderCells_typeSize(shown.typeKey).height : 0;
}

/** Whoever the player talks with, and the size of what it says, for the camera. */
export function renderWorldCamera_speaker(id: number): RenderWorldCameraView['speaker'] {
  const shown = renderThings_shown(id);
  return shown ? { object: shown.object, top: renderWorldCamera_top(id), speech: renderBubbles_speech(id) } : null;
}

export function renderWorldCamera_place(camera: THREE.PerspectiveCamera, view: RenderWorldCameraView, dt: number): void {
  const { target, pose, space, ship, frame } = view;
  const inside = !!ship && (target === ship || view.boarding) && !space;
  const wasHeld = held;
  // A landing brings it to the door by itself first (renderCameraLand).
  held = inside && !view.start && (held || (last.followed && !last.space && renderCameraLand_share() === 1));
  last = { followed: !!target, space: !!space };
  renderCameraHit_lift(camera);
  const out = !inside && !!target && !space && !view.start && (renderCameraLand_stop() || wasHeld); // got out: swings round them from where it stood
  if (out) renderCameraStart_swing(camera, ship ?? target);
  const blend = 1 - Math.exp(-8 * dt);
  if (held && !wasHeld && ship) renderCameraDoor_begin(camera, ship, frame);
  if (held) renderCameraDoor_update(camera, frame, dt);
  else if (space && pose) renderCamera_space(camera, pose, blend, dt, space.warp, space.pulling);
  else renderCamera_follow(camera, target, pose, blend, dt, view.overview, view.radius, frame, view.speaker ? { at: renderCamera_worldPose(view.speaker.object, frame).position, top: view.speaker.top, speech: view.speaker.speech } : null);
  if (out) renderCamera_settled(); // the swing takes its place
  if (!held) renderCameraStart_update(camera, view.start && !space ? ship : undefined, space ? undefined : pose, frame, dt, target === ship);
  renderCameraHit_apply(camera, dt);
  const door = ship?.userData.door as RenderShipDoorGameDoor | undefined;
  if (light) renderShipDoorLight_update(light, door?.model ?? null, camera);
}
