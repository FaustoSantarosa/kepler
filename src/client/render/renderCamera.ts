// @file Where the camera goes: behind the followed thing on a planet, in space (renderCameraSpace), or an overview.
//
// On a planet the camera has a pose that eases between standing, ducked (lower, wider, looking up at the sky) and high
// in the air (a jetpack flight or a long fall: higher, narrower, looking down at the ground; in a cave the ducked pose
// instead, looking up the shaft; standing on a cave's ground it is closer and wider than on the surface). A plain jump
// changes nothing. Each axis has its own spring and nothing moves the camera after them, so it never jumps (decision 0055):
// - Height, the slowest: the ground averaged from the camera's place to ahead of the astronaut (renderCameraGround).
//   The look point hangs from the same height, so rough ground does not tilt the view either.
// - Heading: follows the astronaut's facing, so turns swing around it. Direction (which way is up): tightly.
// - Distance: the pose's; only a cliff or a cave's rock in between brings it in, slowly, along the line of sight.
//   Trees, rocks and ships in the way turn see-through instead (renderSeeThrough).
// In a conversation it swings to the side and closer (renderCameraTalk).
// Only switching what it follows (landing, take-off, overview) eases the whole camera over.
import * as THREE from 'three';
import { config_CAMERA } from '../../shared/config';
import type { RenderCameraSpaceBody } from './renderCameraSpace';
import type { RenderCameraWarp } from './renderCameraWarp';
import { renderCameraSpace_leave, renderCameraSpace_place, renderCameraSpace_takeOff } from './renderCameraSpace';
import { renderCameraLand_apply, renderCameraLand_begin, renderCameraLand_keep, renderCameraLand_share } from './renderCameraLand';
import { renderCaveRoom_free } from './renderCaveRoom';
import { renderCameraGround_average, renderCameraGround_free, renderCameraGround_lift } from './renderCameraGround';
import { renderCameraSpring_create, renderCameraSpring_createVector, renderCameraSpring_reset, renderCameraSpring_resetVector, renderCameraSpring_to, renderCameraSpring_toVector } from './renderCameraSpring';
import { renderCells_at, renderCells_ceiling, renderCells_ground, renderCells_inCaveLayer } from './renderCells';
import type { RenderCameraTalkSpeaker } from './renderCameraTalk';
import { renderCameraTalk_fit, renderCameraTalk_heading, renderCameraTalk_middle, renderCameraTalk_pose, renderCameraTalk_share } from './renderCameraTalk';
import { renderSeeThrough_set } from './renderSeeThrough';

/** A position and rotation in the scene (world space). */
export interface RenderCameraPose {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
}

// Poses (standing, ducked, in the air) and how fast they ease: config_CAMERA.
/** Duck, high-in-the-air and cave-ground amounts now (0..1), on springs. */
const stance = { duck: renderCameraSpring_create(), jump: renderCameraSpring_create(), cave: renderCameraSpring_create() };
/** The astronaut's head above its feet (world units): where the line of sight starts. */
const HEAD = 1.2;
/** The follow camera: what it follows and settle 1 → 0 after a switch. */
const follow = { target: null as THREE.Object3D | null, settle: 0 };
/** One spring per axis: which way is up, the heading (along the ground), the height it all hangs from (distance from the center), the camera's height over that, its distance (share of the pose's). */
const axes = { up: renderCameraSpring_createVector(), heading: renderCameraSpring_createVector(), height: renderCameraSpring_create(), rise: renderCameraSpring_create(), pull: renderCameraSpring_create(1) };
const cellPoint = new THREE.Vector3();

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

/** In space the view is this many times as wide as on the ground (the width seen at a distance, not the angle). */
const SPACE_WIDE = 2;
/** How fast the view widens or narrows when going to or from space (per s). */
const WIDE_RATE = 2;
/** 0 on the ground … 1 in space (widens the view). */
let wide = 0;

/**
 * Space view (renderCameraSpace): behind the ship, the view twice as wide as on the ground; a warp narrows it by
 * the jump's distance and opens it again on the way (renderCameraWarp); once a body's gravity catches the ship, the camera moves out
 * along that body's radial line and looks at its center. `warp` = the warp under way (null = none); `pulling` = the body
 * whose gravity holds the ship (null = none).
 */
export function renderCamera_space(
  camera: THREE.PerspectiveCamera, ship: RenderCameraPose, blend: number, dt: number, warp: RenderCameraWarp | null, pulling: RenderCameraSpaceBody | null,
): void {
  renderCamera_ease(camera, 0, 0, 0, dt, true);
  follow.target = null; // back on the ground the follow camera eases in from here
  renderCameraSpace_place(camera, ship, blend, dt, warp, pulling);
  renderCameraLand_keep(camera, ship); // for a landing next frame
  renderSeeThrough_set(camera, null);
}

/**
 * 0 on the ground … 1 in space, eased along the take-off and landing moves (the same curve as the camera): drives
 * fades between the two views (atmospheres, biota).
 */
export function renderCamera_spaceShare(space: boolean): number {
  return space ? renderCameraSpace_takeOff() : 1 - renderCameraLand_share();
}

/** The space view's field of view (degrees) when not warping: the ground's standing view, SPACE_WIDE times as wide. */
export const renderCamera_SPACE_FOV = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(config_CAMERA.stand.fov / 2)) * SPACE_WIDE));

/** Eases the duck/jump/cave amounts (and the space view's width) toward their targets and sets the field of view from them. */
function renderCamera_ease(camera: THREE.PerspectiveCamera, duck: number, jump: number, cave: number, dt: number, inSpace = false): void {
  renderCameraSpring_to(stance.duck, duck, config_CAMERA.poseRate, dt);
  renderCameraSpring_to(stance.jump, jump, config_CAMERA.poseRate, dt);
  renderCameraSpring_to(stance.cave, cave, config_CAMERA.poseRate, dt);
  wide += ((inSpace ? 1 : 0) - wide) * (1 - Math.exp(-WIDE_RATE * dt));
  if (!inSpace) {
    renderCameraSpace_leave();
    wide = Math.max(wide, 1 - renderCameraLand_share()); // a landing narrows the view on the camera's own curve
  } else wide = Math.min(wide, renderCameraSpace_takeOff()); // a take-off widens the view on the camera's own curve
  const half = THREE.MathUtils.degToRad(renderCamera_mix('fov') / 2);
  const fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(half) * (1 + (SPACE_WIDE - 1) * wide)));
  if (Math.abs(camera.fov - fov) > 0.01) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
}

/** One pose value for the current duck/jump/cave amounts: the cave-ground or conversation pose stands in for the standing one, duck
 * and jump stay the same everywhere. */
function renderCamera_mix(key: keyof typeof config_CAMERA.stand): number {
  const p = config_CAMERA;
  const walk = p.stand[key] + (p.caveGround[key] - p.stand[key]) * stance.cave.value;
  const stand = walk + (renderCameraTalk_pose(key) - walk) * renderCameraTalk_share();
  return stand + (p.duck[key] - stand) * stance.duck.value + (p.jump[key] - stand) * stance.jump.value;
}

/** No easing over from the last thing followed: something else moves the camera there (renderCameraStart). */
export function renderCamera_settled(): void {
  follow.settle = 0;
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
  frame: THREE.Object3D,
  /** Whoever the followed one is in a conversation with. */
  speaker: RenderCameraTalkSpeaker | null = null,
): void {
  if (!target) {
    renderCamera_ease(camera, 0, 0, 0, dt);
    renderSeeThrough_set(camera, null);
    follow.target = null;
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
  const c = config_CAMERA;
  const facing = new THREE.Vector3(0, 0, 1).applyQuaternion(pose ? pose.quaternion : target.quaternion);
  const fresh = follow.target !== target;
  const upNow = position.clone().normalize();
  if (fresh) {
    follow.target = target;
    follow.settle = 1;
    renderCameraSpring_resetVector(axes.up, upNow);
    renderCameraSpring_resetVector(axes.heading, facing.addScaledVector(upNow, -facing.dot(upNow)).normalize());
    renderCameraSpring_reset(axes.pull, 1);
    renderCameraLand_begin(target, pose ?? target, frame); // just landed: blend in from the space view
  }
  const up = renderCameraSpring_toVector(axes.up, upNow, c.followRate, dt).normalize().clone();
  facing.addScaledVector(up, -facing.dot(up)).normalize();
  const talk = renderCameraTalk_heading(speaker, position, up, axes.heading.value, HEAD, frame, dt);
  if (talk) facing.copy(talk);
  const heading = renderCameraSpring_toVector(axes.heading, facing, c.headingRate, dt);
  const forward = heading.addScaledVector(up, -heading.dot(up)).normalize().clone();

  // Height. On its feet: the averaged ground. Off them: a hop changes nothing; the higher it gets, the more the camera goes with it.
  const feet = position.length();
  const inCave = renderCells_inCaveLayer();
  const airborne = !!target.userData.airborne;
  const local = renderCells_ground(frame.worldToLocal(cellPoint.copy(position))) ?? feet;
  const over = feet - local;
  // Standing on a thing (a boulder, the ship) counts; the cells' own small steps against the smooth ground do not.
  const support = airborne ? Math.min(feet, local) : local + over * THREE.MathUtils.smoothstep(Math.abs(over), 0.3, 0.8);
  const high = airborne ? THREE.MathUtils.smoothstep(feet - support, c.highFrom, c.highTo) : 0;
  const crouch = THREE.MathUtils.smoothstep(Number(target.userData.crouch) || 0, 0.5, 1); // a jump's push-off is not a duck
  // In a cave there is no sky to look down from: high in the air the camera takes the duck pose, looking up the shaft.
  const duck = inCave ? Math.max(crouch, high) : crouch;
  renderCamera_ease(camera, duck, inCave ? 0 : high * (1 - crouch), inCave && high === 0 ? 1 : 0, dt);
  const ground = support + renderCameraGround_average(up, forward, feet, local, frame);
  const wantedHeight = ground + (feet - ground) * high;
  if (fresh) renderCameraSpring_reset(axes.height, wantedHeight);
  // Slow on the ground; quicker when it is left behind (a long slope, a fall), so the astronaut stays in view.
  const behind = Math.max(0, Math.abs(wantedHeight - axes.height.value) - c.heightLag) / c.heightLag;
  const height = renderCameraSpring_to(axes.height, wantedHeight, Math.min(c.heightMost, c.heightRate * (1 + behind)), dt);
  const anchor = up.clone().multiplyScalar(height);

  // The pose's place, under a cave's ceiling; then in along the line of sight from the head when ground is in between.
  const roof = renderCells_ceiling(renderCells_at(frame.worldToLocal(cellPoint.copy(anchor)))) - c.clearance;
  const wantedRise = Math.max(0.3, Math.min(renderCamera_mix('height'), roof - height));
  if (fresh) renderCameraSpring_reset(axes.rise, wantedRise);
  const spot = anchor.clone().addScaledVector(forward, -renderCamera_mix('back'));
  spot.setLength(spot.length() + renderCameraSpring_to(axes.rise, wantedRise, c.riseRate, dt));
  const head = anchor.clone().addScaledVector(up, HEAD);
  let free = renderCameraGround_free(head, spot, frame);
  if (inCave) {
    // Also where the turn under way will bring it: it starts to come in before the rock is there.
    const next = anchor.clone().addScaledVector(facing, -renderCamera_mix('back'));
    next.setLength(next.length() + axes.rise.value);
    free = Math.min(free, renderCaveRoom_free(head, spot, frame), renderCaveRoom_free(head, next, frame));
  }
  if (fresh) renderCameraSpring_reset(axes.pull, free);
  const desired = head.clone().lerp(spot, renderCameraSpring_to(axes.pull, free, free < axes.pull.value ? (inCave ? c.caveInRate : c.pullInRate) : c.pullOutRate, dt));
  renderCameraGround_lift(desired, frame);
  const look = anchor.clone().addScaledVector(up, renderCamera_mix('lookUp')).addScaledVector(forward, renderCamera_mix('lookAhead')).addScaledVector(renderCameraTalk_middle(), renderCameraTalk_share());
  if (renderCameraLand_apply(camera, position, frame, dt)) follow.settle = 0;
  else {
    const ease = follow.settle > 0 ? blend : 1;
    follow.settle = Math.max(0, follow.settle - dt * 1.5);
    camera.position.lerp(desired, ease);
    camera.up.lerp(up, ease).normalize();
    camera.lookAt(look);
    renderCameraTalk_fit(camera, speaker, position, up, forward, dt);
  }
  renderSeeThrough_set(camera, position, !!target.userData.thrusters); // aboard the landed ship it follows the ship itself
}
