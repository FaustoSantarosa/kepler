// @file Where the camera goes: behind the followed thing on a planet, in space (renderCameraSpace), or an overview.
//
// On a planet the camera has a pose that eases between standing, ducked (lower, wider, looking up at the sky) and
// in the air (higher, narrower, looking down at the ground; in a cave the air takes the ducked pose instead, low and
// looking up the shaft; standing on a cave's ground it is closer and wider than on the surface). Every change is
// smoothed: the camera never jumps.
// It is placed from the followed thing's drawn position (already smooth, renderMotion) and a heading that follows the
// thing's facing through a critically damped spring, so turns swing around the astronaut at an even pace instead of
// cutting across; only switching what it follows (landing, take-off, overview) eases the whole camera over.
// Height: the camera rides on a smoothed ground height, so stepping over rough ground does not shake it. It has its
// own cell (renderCells): it stands on top of whatever is there. Going out from the astronaut cell by cell, the first
// cell whose top pokes above the line from the astronaut's head to the camera (a tree, the ship, a cliff) stops it
// just before that cell. That one rule keeps it out of the ground, rocks, trees and the ship, with a clear view.
import * as THREE from 'three';
import { config_CAMERA } from '../../shared/config';
import type { RenderCameraSpaceBody } from './renderCameraSpace';
import { renderCameraSpace_leave, renderCameraSpace_place, renderCameraSpace_takeOff } from './renderCameraSpace';
import { renderCameraLand_apply, renderCameraLand_begin, renderCameraLand_keep, renderCameraLand_share } from './renderCameraLand';
import { renderCaveRoom_keep, renderCaveRoom_leave } from './renderCaveRoom';
import { renderCells_at, renderCells_blocks, renderCells_ceiling, renderCells_inCaveLayer, renderCells_top } from './renderCells';

/** A position and rotation in the scene (world space). */
export interface RenderCameraPose {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
}

// Poses (standing, ducked, in the air) and how fast they ease: config_CAMERA.
/** Duck, jump and cave-ground amounts now (0..1), smoothed. */
const stance = { duck: 0, jump: 0, cave: 0 };
/** One cell, about (world units): the step when walking out from the astronaut to the camera. */
const CELL_STEP = 0.5;
/** The astronaut's head above its feet (world units): where the line of sight starts. */
const HEAD = 1.2;
/**
 * The follow camera: what it follows, its heading (unit, along the ground) and the spring's speed, pull 0..1 (how far
 * out it stands, 1 = the pose's distance), settle 1 → 0 after a switch, ground = smoothed ground height under the
 * astronaut and height = the camera's own smoothed height (distances from the planet's center); sight 0..1 = how far
 * out the drawn camera may stand on its real (springing) line, so a swing never passes behind a tree (renderCamera_clear).
 */
const follow = { target: null as THREE.Object3D | null, heading: new THREE.Vector3(0, 0, 1), velocity: new THREE.Vector3(), pull: 1, settle: 0, ground: 0, height: 0, sight: 1 };
/** Springs (value, velocity): the point everything hangs from, the camera's offset from it and the look point's offset. */
const base = { value: new THREE.Vector3(), velocity: new THREE.Vector3() };
const offset = { value: new THREE.Vector3(), velocity: new THREE.Vector3() };
const look = { value: new THREE.Vector3(), velocity: new THREE.Vector3() };
const cellPoint = new THREE.Vector3();
const springOffset = new THREE.Vector3();
const springPush = new THREE.Vector3();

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
 * Space view (renderCameraSpace): behind the ship, the view twice as wide as on the ground; a warp narrows it to a
 * quarter of the ground view's angle and eases it back; held by gravity with the nose away from the body, the camera
 * swings round to face that body. `warp` = ticks into a warp (0 = none); `pulling` = the bodies when gravity holds the ship.
 */
export function renderCamera_space(
  camera: THREE.PerspectiveCamera, ship: RenderCameraPose, blend: number, dt: number, warp: number, pulling: readonly RenderCameraSpaceBody[] | null,
): void {
  renderCamera_ease(camera, 0, 0, 0, dt, true);
  follow.target = null; // back on the ground the follow camera eases in from here
  renderCameraSpace_place(camera, ship, blend, dt, warp, pulling, renderCamera_mix('fov'));
  renderCameraLand_keep(camera, ship); // for a landing next frame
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
  const k = 1 - Math.exp(-config_CAMERA.poseRate * dt);
  stance.duck += (duck - stance.duck) * k;
  stance.jump += (jump - stance.jump) * k;
  stance.cave += (cave - stance.cave) * k;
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

/** One pose value for the current duck/jump/cave amounts: the cave-ground pose stands in for the standing one, duck
 * and jump stay the same everywhere. */
function renderCamera_mix(key: keyof typeof config_CAMERA.stand): number {
  const p = config_CAMERA;
  const stand = p.stand[key] + (p.caveGround[key] - p.stand[key]) * stance.cave;
  return stand + (p.duck[key] - stand) * stance.duck + (p.jump[key] - stand) * stance.jump;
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
): void {
  const crouch = target ? Math.min(1, Math.max(0, Number(target.userData.crouch) || 0)) : 0;
  const airborne = target?.userData.airborne ? 1 : 0;
  // In a cave there is no sky to look down from: off the ground (jump, jetpack, fall) the camera takes the duck pose,
  // low near the floor and looking up along the shaft. On the surface the air pose stays as it is.
  const inCave = target ? renderCells_inCaveLayer() : false;
  const caveAir = airborne && inCave;
  const duck = caveAir ? Math.max(crouch, airborne) : crouch;
  // Standing or walking on a cave's ground: closer and wider (config_CAMERA.caveGround).
  renderCamera_ease(camera, duck, duck > 0 ? 0 : airborne, inCave && !airborne ? 1 : 0, dt);
  if (!target) {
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
  const up = position.clone().normalize();
  const facing = new THREE.Vector3(0, 0, 1).applyQuaternion(pose ? pose.quaternion : target.quaternion);
  facing.addScaledVector(up, -facing.dot(up)).normalize();
  const c = config_CAMERA;
  const fresh = follow.target !== target;
  if (fresh) {
    follow.target = target;
    follow.heading.copy(facing);
    follow.velocity.set(0, 0, 0);
    follow.settle = 1;
    follow.pull = 1;
    follow.ground = position.length();
    renderCameraLand_begin(target, pose ?? target); // just landed: blend in from the space view
  } else {
    renderCamera_spring(follow.heading, follow.velocity, facing, c.headingRate, dt);
    follow.ground += (position.length() - follow.ground) * (1 - Math.exp(-c.heightRate * dt));
  }
  // Everything hangs from the smoothed ground under the astronaut, not its drawn height (which steps with the terrain),
  // followed by a spring so the hops' small jerks never reach the camera.
  const groundPoint = up.clone().multiplyScalar(follow.ground);
  if (fresh) renderCamera_reset(base, groundPoint);
  else renderCamera_spring(base.value, base.velocity, groundPoint, c.followRate, dt);
  const anchor = base.value.clone();
  up.copy(anchor).normalize();
  const forward = follow.heading.addScaledVector(up, -follow.heading.dot(up)).normalize();
  // In a cave the camera keeps under the ceiling over the astronaut, so its line of sight runs along the cave.
  const caveRoof = renderCells_ceiling(renderCells_at(frame.worldToLocal(cellPoint.copy(anchor)))) - c.clearance;
  const height = Math.max(0.3, Math.min(renderCamera_mix('height'), caveRoof - anchor.length()));
  const back = renderCamera_mix('back');
  // Walk out from the astronaut, cell by cell: the camera stops before the first cell that pokes above the line of sight.
  const headHeight = anchor.length() + HEAD;
  const reach = Math.max(back, 0.001);
  let distance = Math.min(c.minDistance, reach);
  for (let d = distance + CELL_STEP; d < reach + CELL_STEP; d += CELL_STEP) {
    const at = Math.min(d, reach);
    const probe = anchor.clone().addScaledVector(forward, -at);
    const line = headHeight + (probe.length() + height - headHeight) * (at / reach);
    if (renderCells_blocks(renderCells_at(frame.worldToLocal(cellPoint.copy(probe))), line, c.slack)) break;
    distance = at;
  }
  const pull = distance / reach;
  follow.pull += (pull - follow.pull) * (1 - Math.exp(-(pull < follow.pull ? c.pullInRate : c.pullOutRate) * dt));
  const spot = anchor.clone().addScaledVector(forward, -back * follow.pull);
  const spotCell = renderCells_at(frame.worldToLocal(cellPoint.copy(spot)));
  const top = renderCells_top(spotCell) + c.clearance;
  // In a cave: never above the ceiling over the camera or over the astronaut.
  const roof = Math.min(renderCells_ceiling(spotCell), renderCells_ceiling(renderCells_at(frame.worldToLocal(cellPoint.copy(anchor))))) - c.clearance;
  // Height: the pose's height over the smoothed ground, never below the top of the cell it stands in; rises fast, sinks slowly.
  const wantedHeight = Math.max(spot.length() + height, top);
  if (fresh) follow.height = wantedHeight;
  else follow.height += (wantedHeight - follow.height) * (1 - Math.exp(-(wantedHeight > follow.height ? c.liftRate : c.dropRate) * dt));
  if (follow.height > roof) follow.height = Math.max(top, roof);
  if (follow.height < top) follow.height = top; // never inside the ground
  // The camera's place and its look point, as offsets from the anchor, each through its own spring: every change of
  // pose, turn or pull glides in.
  const wantedOffset = spot.setLength(follow.height).sub(anchor);
  const wantedLook = new THREE.Vector3().addScaledVector(up, renderCamera_mix('lookUp')).addScaledVector(forward, renderCamera_mix('lookAhead'));
  if (fresh) {
    renderCamera_reset(offset, wantedOffset);
    renderCamera_reset(look, wantedLook);
  } else {
    renderCamera_spring(offset.value, offset.velocity, wantedOffset, c.offsetRate, dt);
    renderCamera_spring(look.value, look.velocity, wantedLook, c.lookRate, dt);
  }
  const desired = renderCamera_clear(anchor, up, offset.value, headHeight, fresh, dt, frame);
  if (desired.length() > roof) desired.setLength(Math.max(top, roof));
  if (desired.length() < top) desired.setLength(top); // never inside the ground
  // In a cave: clear of the drawn rock too, which stands out between the cells' centers.
  if (renderCells_inCaveLayer()) renderCaveRoom_keep(position.clone().addScaledVector(up, HEAD), desired, frame, c.pullOutRate, dt);
  else renderCaveRoom_leave();
  if (renderCameraLand_apply(camera, position, desired, anchor.clone().add(look.value), up, dt)) {
    follow.settle = 0;
    return;
  }
  const ease = follow.settle > 0 ? blend : 1;
  follow.settle = Math.max(0, follow.settle - dt * 1.5);
  camera.position.lerp(desired, ease);
  camera.up.lerp(up, ease).normalize();
  camera.lookAt(anchor.add(look.value));
}

/**
 * The drawn camera trails its target through springs: in a turn it swings along an arc the walk-out above never
 * looked at. Walk out again along where it really is (anchor + offset): when a cell pokes above the line of sight
 * from the head, pull in at once to just before it; ease back out (pullOutRate) once it is gone.
 */
function renderCamera_clear(anchor: THREE.Vector3, up: THREE.Vector3, offsetNow: THREE.Vector3, headHeight: number, fresh: boolean, dt: number, frame: THREE.Object3D): THREE.Vector3 {
  const c = config_CAMERA;
  const rise = offsetNow.dot(up);
  const out = offsetNow.clone().addScaledVector(up, -rise);
  const reach = out.length();
  let free = 1;
  if (reach > c.minDistance) {
    out.divideScalar(reach);
    const cameraHeight = anchor.clone().addScaledVector(up, rise).length();
    let distance = c.minDistance;
    for (let d = distance + CELL_STEP; d < reach + CELL_STEP; d += CELL_STEP) {
      const at = Math.min(d, reach);
      const probe = anchor.clone().addScaledVector(out, at);
      const line = headHeight + (cameraHeight - headHeight) * (at / reach);
      if (renderCells_blocks(renderCells_at(frame.worldToLocal(cellPoint.copy(probe))), line, c.slack)) break;
      distance = at;
    }
    free = distance / reach;
    out.multiplyScalar(reach);
  }
  if (fresh || free < follow.sight) follow.sight = free;
  else follow.sight += (free - follow.sight) * (1 - Math.exp(-c.pullOutRate * dt));
  return anchor.clone().addScaledVector(up, rise).addScaledVector(out, follow.sight);
}

/** Puts a spring at rest on `at`. */
function renderCamera_reset(spring: { value: THREE.Vector3; velocity: THREE.Vector3 }, at: THREE.Vector3): void {
  spring.value.copy(at);
  spring.velocity.set(0, 0, 0);
}

/** Moves `value` toward `target` with a critically damped spring for dt seconds (exact, so stable at any frame rate). */
function renderCamera_spring(value: THREE.Vector3, velocity: THREE.Vector3, target: THREE.Vector3, rate: number, dt: number): void {
  const decay = Math.exp(-rate * dt);
  springOffset.subVectors(value, target);
  springPush.copy(springOffset).multiplyScalar(rate).add(velocity).multiplyScalar(dt);
  velocity.addScaledVector(springPush, -rate).multiplyScalar(decay);
  value.copy(target).add(springOffset.add(springPush).multiplyScalar(decay));
}
