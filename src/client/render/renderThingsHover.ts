// @file A robot (or an alien that goes along) levitating into any ship through its door, drawn (view only): it rises, floats round to the door, shrinks as much as the door needs and glides in over the plate.
//
// Like renderThingsDoorway, it only needs the ship's plate (userData.plate) and the rider's size, so any robot can use
// any ship. The waiting room poses it by its own clock; in the game (gameRobotShip, gameShipBond) renderThingsDoorway hands them
// over: in, once the door is open, or out, the same way backwards.
import * as THREE from 'three';
import { config_TICK_RATE_HZ } from '../../shared/config';
import { type RenderShipPlatePlate, renderShipPlate_edge, renderShipPlate_reach } from './renderShipPlate';

export interface RenderThingsHoverRide {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  /** The rider's widest side and height (world units). */
  width: number;
  height: number;
}

/** What every ship's door lets through (renderShipDoor.config.json clearWidth, clearHeight), a little less. */
const DOOR = { width: 0.72, height: 1.1 };
/** How high over the plate it floats, how much it sways (world units, times a second), how far it leans into its way (radians). */
const FLOAT = { over: 0.14, sway: 0.05, rate: 0.7, lean: 0.2 };
/** How far in front of the plate it stops to go in. */
const FRONT = 0.75;
/** Parts of the way, as shares of its time: [from, to]. */
const PART = { rise: [0, 0.28], round: [0.14, 0.62], shrink: [0.42, 0.66], enter: [0.6, 1], vanish: [0.9, 1] } as const;

interface RenderThingsHoverWay {
  ride: RenderThingsHoverRide;
  inward: boolean;
  /** Seconds since it began (below 0: waits for the door), and the whole. */
  time: number;
  seconds: number;
}

const ways = new WeakMap<THREE.Object3D, RenderThingsHoverWay>();
const up = new THREE.Vector3();
const out = new THREE.Vector3();
const side = new THREE.Vector3();
const start = new THREE.Vector3();
const turn = new THREE.Quaternion();
const basis = new THREE.Matrix4();

const renderThingsHover_part = ([from, to]: readonly [number, number], t: number) => THREE.MathUtils.smootherstep(t, from, to);

/** Where a rider stands now, to start its ride from. */
export function renderThingsHover_new(object: THREE.Object3D, size: { width: number; height: number }): RenderThingsHoverRide {
  return { position: object.position.clone(), quaternion: object.quaternion.clone(), ...size };
}

/** Its widest side and height as it stands upright, whatever it stands on. */
function renderThingsHover_size(object: THREE.Object3D): { width: number; height: number } {
  const { parent } = object;
  const [position, quaternion] = [object.position.clone(), object.quaternion.clone()];
  object.parent = null;
  object.position.set(0, 0, 0);
  object.quaternion.identity();
  object.updateMatrixWorld(true);
  const size = new THREE.Box3().setFromObject(object).getSize(new THREE.Vector3());
  object.parent = parent;
  object.position.copy(position);
  object.quaternion.copy(quaternion);
  object.updateMatrixWorld(true);
  return { width: Math.max(size.x, size.z, 0.01), height: Math.max(size.y, 0.01) };
}

/** Each new list, in the game: a way through the door that just began starts (in) or ends (out) where its robot is drawn now; null: none, or it is over. */
export function renderThingsHover_note(object: THREE.Object3D, passage: { left: number; leap: number; climb: number } | null): void {
  if (!passage) {
    if (ways.delete(object)) {
      object.visible = true;
      object.scale.setScalar(1);
    }
    return;
  }
  const inward = passage.left > 0;
  if (ways.get(object)?.inward === inward) return;
  const whole = inward ? passage.climb : passage.leap;
  ways.set(object, { ride: renderThingsHover_new(object, renderThingsHover_size(object)), inward, time: (whole - Math.abs(passage.left)) / config_TICK_RATE_HZ, seconds: whole / config_TICK_RATE_HZ });
}

/** Each frame, in the game: puts it on its way. False when it is on none. */
export function renderThingsHover_step(object: THREE.Object3D, ship: THREE.Object3D, dt: number): boolean {
  const way = ways.get(object);
  if (!way) return false;
  if (!ship.userData.plate) return true;
  way.time += dt;
  const time = Math.max(0, Math.min(way.seconds, way.time));
  renderThingsHover_pose(object, ship, way.ride, way.inward ? time : way.seconds - time, way.seconds);
  return true;
}

/** Puts it `time` seconds into a ride of `seconds`; once in, it is hidden, at its own size again. */
export function renderThingsHover_pose(object: THREE.Object3D, ship: THREE.Object3D, ride: RenderThingsHoverRide, time: number, seconds: number): void {
  const plate = ship.userData.plate as RenderShipPlatePlate;
  const t = Math.min(1, time / seconds);
  object.visible = t < 1;
  if (t >= 1) {
    object.scale.setScalar(1);
    return;
  }
  up.set(0, 1, 0).applyQuaternion(ship.quaternion);
  out.set(0, 0, 1).applyQuaternion(ship.quaternion);
  side.crossVectors(up, out);
  start.subVectors(ride.position, ship.position);
  const [x, y, z] = [start.dot(side), start.dot(up), start.dot(out)];
  const round = renderThingsHover_part(PART.round, t);
  const enter = renderThingsHover_part(PART.enter, t);
  const rise = renderThingsHover_part(PART.rise, t);

  // Round the ship to in front of its door, clear of the plate's corners, then straight in.
  const angle = Math.atan2(x, z) * (1 - round);
  const front = renderShipPlate_edge(plate) + FRONT;
  const from = Math.hypot(x, z);
  const reach = Math.max(from + (front - from) * round, renderShipPlate_reach(plate, angle) + ride.width * 0.5 * round);
  const away = reach + (Math.max(0, plate.hull - 0.7) - reach) * enter;
  const sway = FLOAT.sway * Math.sin(time * FLOAT.rate * 2 * Math.PI) * rise * (1 - enter);
  object.position.copy(ship.position).addScaledVector(side, Math.sin(angle) * away).addScaledVector(out, Math.cos(angle) * away)
    .addScaledVector(up, y + (plate.top + FLOAT.over - y) * rise + sway);

  const fit = Math.min(1, DOOR.width / ride.width, DOOR.height / ride.height);
  object.scale.setScalar(Math.max(0.001, (1 + (fit - 1) * renderThingsHover_part(PART.shrink, t)) * (1 - renderThingsHover_part(PART.vanish, t))));

  // Turns to the door, leaning forward while it moves.
  turn.setFromRotationMatrix(basis.makeBasis(side.negate(), up, out.negate()));
  object.quaternion.slerpQuaternions(ride.quaternion, turn, round);
  object.rotateX(FLOAT.lean * (4 * round * (1 - round) + 2 * enter * (1 - enter)));
}
