// @file Take-off and landing drawn (view only): the game moves the ship at once between the ground and space; the drawn ship glides between the two poses.
//
// Take-off: the game puts the ship straight outside the body's gravity reach; the drawn ship rises there from where it
// stood (smootherstep: still at first, arriving with the flight's own motion). Landing: the game puts it on its cell
// the tick it touches the body, just above the ground; the drawn ship goes on there from its last flying pose at the
// speed it flew (ease-out whose start speed is the flight's: no sudden stop) and turns upright more slowly. That last pose is kept in the solar system's frame, so a landing on another body (a new scene,
// every drawn thing made again) starts from it too, placed in the new body's frame.
import * as THREE from 'three';

/** Seconds of the take-off rise; the space camera's take-off move (renderCameraSpace) takes as long and rides with it. */
export const renderThingsLift_SECONDS = 4;
/** Seconds of the camera's landing move (renderCameraLand); the ship's own glide is shorter. */
export const renderThingsLift_LAND_SECONDS = 3;
/** Landing: seconds the ship takes to turn upright; its move takes 3 × distance / speed (the speed it flew), within these. */
const LAND_TURN = 1.5;
const LAND_MOVE_MIN = 0.15;
/** Scratch: the object's own turn, glided toward. */
const TARGET = new THREE.Quaternion();

/**
 * The drawn pose the ship glides from (planet frame), the seconds since, whether it is landing (else taking off) and the
 * landing's speed (world units/s: sets how long its move takes, worked out on the first step).
 */
export interface RenderThingsLift {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  time: number;
  land: boolean;
  speed: number;
  moveSeconds: number;
}

/**
 * The flying ship's last drawn pose in the solar system's frame (glided, z units; turn), kept across scene changes, and
 * its drawn speed in the planet frame (world units/s, smoothed: the glide between ticks is uneven frame to frame).
 */
const lastFlight = { id: 0, system: new THREE.Vector3(), turn: new THREE.Quaternion(), at: new THREE.Vector3(), speed: 0 };
/** How fast the kept speed follows the drawn one (per s). */
const SPEED_RATE = 6;

/** Each frame the ship flies: remember where (system frame) and how fast it is drawn moving (`shown`: planet frame), for its landing. */
export function renderThingsLift_flying(id: number, system: THREE.Vector3, turn: THREE.Quaternion, shown: THREE.Vector3, dt: number): void {
  const speed = lastFlight.id === id && dt > 0 ? shown.distanceTo(lastFlight.at) / dt : 0;
  lastFlight.speed = lastFlight.id === id ? lastFlight.speed + (speed - lastFlight.speed) * (1 - Math.exp(-SPEED_RATE * dt)) : 0;
  lastFlight.id = id;
  lastFlight.system.copy(system);
  lastFlight.turn.copy(turn);
  lastFlight.at.copy(shown);
}

/** The last flying pose of this thing in the system frame and its speed (null: it has not flown since its last landing); forgets it. */
export function renderThingsLift_takeLast(id: number): { system: THREE.Vector3; turn: THREE.Quaternion; speed: number } | null {
  if (lastFlight.id !== id) return null;
  lastFlight.id = 0;
  return { system: lastFlight.system.clone(), turn: lastFlight.turn.clone(), speed: lastFlight.speed };
}

/** Starts a glide from a drawn pose (planet frame): the object's own before it is moved (forgets the kept flight), or a landing's last flying pose. */
export function renderThingsLift_start(from: { position: THREE.Vector3; quaternion: THREE.Quaternion }, land: boolean, id = 0, speed = 0): RenderThingsLift {
  const last = id ? renderThingsLift_takeLast(id) : null;
  return { position: from.position.clone(), quaternion: from.quaternion.clone(), time: 0, land, speed: last?.speed ?? speed, moveSeconds: 0 };
}

/**
 * A thing drawn anew on the ground (landed on another body: a new scene): settles from its last flying pose, placed by
 * `place` in this body's frame; null when it has not flown. Any other glide start forgets that pose too.
 */
export function renderThingsLift_landing(id: number, place: (system: THREE.Vector3, turn: THREE.Quaternion) => { position: THREE.Vector3; quaternion: THREE.Quaternion }): RenderThingsLift | null {
  const last = renderThingsLift_takeLast(id);
  return last ? renderThingsLift_start(place(last.system, last.turn), true, 0, last.speed) : null;
}

/** Puts the object between the glide's start and its own pose now (already on it) for dt more seconds; true once done. */
export function renderThingsLift_step(lift: RenderThingsLift, object: THREE.Object3D, dt: number): boolean {
  if (lift.land && lift.moveSeconds === 0) {
    // Ease-out cubic starts at 3 × distance / time: the time that starts it at the speed it flew.
    const distance = lift.position.distanceTo(object.position);
    lift.moveSeconds = Math.min(renderThingsLift_LAND_SECONDS, Math.max(LAND_MOVE_MIN, lift.speed > 0 ? (3 * distance) / lift.speed : LAND_TURN));
  }
  if (lift.land) object.userData.rest = { position: object.position.clone(), quaternion: object.quaternion.clone() }; // where it will stand (renderCameraLand)
  lift.time += dt;
  if (!lift.land) {
    const u = Math.min(1, lift.time / renderThingsLift_SECONDS);
    const s = u * u * u * (u * (u * 6 - 15) + 10);
    object.position.lerpVectors(lift.position, object.position, s);
    // slerpQuaternions copies its first argument into the object's own first: the target must be a copy.
    object.quaternion.slerpQuaternions(lift.quaternion, TARGET.copy(object.quaternion), s);
    return u >= 1;
  }
  const move = Math.min(1, lift.time / lift.moveSeconds);
  const turn = Math.min(1, lift.time / LAND_TURN);
  // Direction from the planet's center and height blended apart: a straight line to a cell off to the side would cut
  // under the ground.
  const s = 1 - (1 - move) ** 3;
  const height = lift.position.length() + (object.position.length() - lift.position.length()) * s;
  object.position.lerpVectors(lift.position.clone().normalize(), object.position.clone().normalize(), s).setLength(height);
  object.quaternion.slerpQuaternions(lift.quaternion, TARGET.copy(object.quaternion), 1 - (1 - turn) ** 3);
  const done = move >= 1 && turn >= 1;
  object.userData.landing = !done; // read by the camera (renderCameraLand)
  return done;
}
