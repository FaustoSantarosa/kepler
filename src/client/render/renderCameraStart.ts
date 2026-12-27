// @file The flight's first view: fixed straight ahead of the ship's door, low and far off, until the player first moves; then it swings round the astronaut to the camera behind it (renderCamera). Getting out of a ship one climbed into begins with the same swing (renderWorldCamera).
//
// The follow camera goes on underneath and is ready when the swing ends. The swing goes round the astronaut (angle,
// distance and height, not a straight line), looking from the door to where the follow camera looks.
import * as THREE from 'three';
import type { RenderCameraPose } from './renderCamera';
import { renderCameraGround_free, renderCameraGround_lift } from './renderCameraGround';
import { renderCells_at, renderCells_ground, renderCells_top } from './renderCells';
import { renderGrassWind_clear } from './renderGrassWind';
import { renderSeeThrough_set } from './renderSeeThrough';

/** How high over the ground there, how wide it sees (degrees), and what it looks at: height over the ship's foot. */
const HEIGHT = 0.65;
/** Anywhere the ship lands later (not cleared like the start's place): over the plants. */
export const renderCameraStart_OVER = 3.2;
const FOV = 42;
const LOOK_UP = 1.55;
/** How far from the ship's axis it may stand, always straight ahead of the door: the best first; a closer one only when its view is freer by CLOSER. */
const DISTANCES = [7.8, 6.6, 5.4];
const CLOSER = 0.15;
/** Where the crew lands, from the ship's axis: what stands between the camera and this turns see-through. */
const LANDING = 2.6;
/** Seconds of the swing. */
const SWING = 1.8;

export interface RenderCameraStartView {
  ship: THREE.Object3D;
  position: THREE.Vector3;
  look: THREE.Vector3;
  landing: THREE.Vector3;
  /** How wide it sees (degrees). */
  fov: number;
}

let view: RenderCameraStartView | null = null;
/** The swing: seconds since it began, null = none; the angle left between the two cameras, kept from jumping by a turn. */
let swing: number | null = null;
let around = 0;
const up = new THREE.Vector3();
const from = new THREE.Vector3();
const to = new THREE.Vector3();
const ahead = new THREE.Vector3();
const look = new THREE.Vector3();

/** The followed thing changes from here on (the player got out of the ship): swings from where the camera stands. */
export function renderCameraStart_swing(camera: THREE.PerspectiveCamera, ship: THREE.Object3D): void {
  const position = camera.position.clone();
  const target = ship.getWorldPosition(new THREE.Vector3());
  camera.getWorldDirection(ahead);
  view = { ship, position, look: position.clone().addScaledVector(ahead, position.distanceTo(target)), landing: target, fov: camera.fov };
  swing = null;
}

/** Each frame after the follow camera stands. `ship`: the landed ship to stand in front of, undefined once the player moved (or never). `player`: the pose of the astronaut, or of the ship it is in (`aboard`). */
export function renderCameraStart_update(camera: THREE.PerspectiveCamera, ship: THREE.Object3D | undefined, player: RenderCameraPose | undefined, frame: THREE.Object3D, dt: number, aboard = false): void {
  if (ship) {
    if (view?.ship !== ship) view = renderCameraStart_make(ship, frame);
    swing = null;
    camera.position.copy(view.position);
    camera.up.copy(up.copy(view.position).normalize());
    camera.lookAt(view.look);
    renderCameraStart_fov(camera, FOV);
    renderSeeThrough_set(camera, view.landing);
    renderGrassWind_clear(view.position, view.landing, 1);
    return;
  }
  if (!view) return;
  if (!player) return renderCameraStart_end();
  const first = swing === null;
  swing = (swing ?? 0) + dt;
  if (swing >= SWING) return renderCameraStart_end();
  const x = swing / SWING;
  const t = x * x * x * (x * (6 * x - 15) + 10);
  // Both cameras seen from the astronaut: along the ground and in height.
  up.copy(player.position).normalize();
  from.subVectors(view.position, player.position);
  to.subVectors(camera.position, player.position);
  const [low, high] = [from.dot(up), to.dot(up)];
  from.addScaledVector(up, -low);
  to.addScaledVector(up, -high);
  let angle = Math.atan2(ahead.crossVectors(from, to).dot(up), from.dot(to));
  if (!first) angle += Math.round((around - angle) / (2 * Math.PI)) * 2 * Math.PI;
  around = angle;
  const reach = from.length() + (to.length() - from.length()) * t;
  // The follow camera looks at some point ahead of it: the one abreast of the astronaut.
  camera.getWorldDirection(ahead);
  look.copy(camera.position).addScaledVector(ahead, to.length()).lerp(view.look, 1 - Math.min(1, t * 1.6));
  camera.position.copy(player.position).addScaledVector(from.normalize().applyAxisAngle(up, angle * t), reach).addScaledVector(up, low + (high - low) * t);
  renderCameraGround_lift(camera.position, frame);
  camera.up.copy(up);
  camera.lookAt(look);
  renderCameraStart_fov(camera, view.fov + (camera.fov - view.fov) * t);
  renderSeeThrough_set(camera, player.position, aboard);
  if (!aboard) renderGrassWind_clear(view.position, view.landing, 1 - Math.min(1, t * 1.5));
}

function renderCameraStart_end(): void {
  view = swing = null;
  renderGrassWind_clear(up, up, 0);
}

/** How many things (trees, rocks, robots) rise into the line from the door to `spot`, past the ship's own cells. */
function renderCameraStart_inTheWay(door: THREE.Vector3, spot: THREE.Vector3, distance: number, frame: THREE.Object3D): number {
  const cells = new Set<number>();
  for (let d = LANDING; d < distance; d += 0.3) {
    from.lerpVectors(door, spot, d / distance);
    const height = from.length();
    const cell = renderCells_at(frame.worldToLocal(from));
    if (renderCells_top(cell) > height) cells.add(cell);
  }
  return cells.size;
}

/** The place straight ahead of the door, closer when the ground or things hide it from far off. */
export function renderCameraStart_make(ship: THREE.Object3D, frame: THREE.Object3D, over = HEIGHT): RenderCameraStartView {
  const foot = ship.getWorldPosition(new THREE.Vector3());
  const top = foot.clone().normalize();
  const out = new THREE.Vector3(0, 0, 1).applyQuaternion(ship.getWorldQuaternion(new THREE.Quaternion()));
  const aim = foot.clone().addScaledVector(top, LOOK_UP);
  let best: { free: number; position: THREE.Vector3 } | null = null;
  for (const distance of DISTANCES) {
    const position = foot.clone().addScaledVector(out, distance);
    const ground = renderCells_ground(frame.worldToLocal(position.clone())) ?? foot.length();
    position.setLength(ground + over);
    renderCameraGround_lift(position, frame);
    // Low ground or a cliff in between counts against it; much lower than the ship it would look up at its plate.
    const free = renderCameraGround_free(aim, position, frame) - 0.1 * Math.max(0, Math.abs(ground - foot.length()) - 0.6) - 0.1 * renderCameraStart_inTheWay(aim, position, distance, frame);
    if (!best || free > best.free + CLOSER) best = { free, position };
  }
  const landing = foot.clone().addScaledVector(out, LANDING);
  return { ship, position: best!.position, look: aim, landing, fov: FOV };
}

function renderCameraStart_fov(camera: THREE.PerspectiveCamera, fov: number): void {
  camera.fov = fov;
  camera.updateProjectionMatrix();
}
