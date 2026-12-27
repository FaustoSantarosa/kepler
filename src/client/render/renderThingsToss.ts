// @file A thing thrown from a hand into a robot's storage: in the game it is inside at once, here it flies there in an arc, tumbling, while its thrower swings (view only).
import * as THREE from 'three';
import { renderActor_play } from './renderActor';
import type { RenderSnapWay } from './renderSnap';
import { renderSnap_new, renderSnap_step } from './renderSnap';

/** Seconds of the flight, after the arm's wind-up; how high its arc rises over the straight line (world units) and how much it turns over. */
const FLY = 0.45;
const WIND_UP = 0.18;
const RISE = 0.7;
const TURNS = 1.5;

interface RenderThingsTossFlight {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  scale: THREE.Vector3;
  /** Falls in on the music. */
  way: RenderSnapWay;
}

const flights = new WeakMap<THREE.Object3D, RenderThingsTossFlight>();
const up = new THREE.Vector3();
const spin = new THREE.Quaternion();
const SIDE = new THREE.Vector3(1, 0, 0);

/** Its holder changed from `thrower` (an astronaut) to a robot's storage: starts the flight and the throw. */
export function renderThingsToss_start(object: THREE.Object3D, thrower: THREE.Object3D, robot: THREE.Object3D): void {
  flights.set(object, { position: object.position.clone(), quaternion: object.quaternion.clone(), scale: object.scale.clone(), way: renderSnap_new(WIND_UP + FLY, [WIND_UP + FLY]) });
  const to = thrower.worldToLocal(robot.getWorldPosition(new THREE.Vector3()));
  renderActor_play(thrower, 'load', Math.atan2(to.x, to.z));
}

/** Each frame, once the thing is placed in the storage: puts it back on its way there. */
export function renderThingsToss_step(object: THREE.Object3D, dt: number): void {
  const flight = flights.get(object);
  if (!flight) return;
  renderSnap_step(flight.way, dt);
  const t = Math.max(0, (flight.way.drawn + 1e-6 - WIND_UP) / FLY);
  if (t >= 1) {
    flights.delete(object);
    return;
  }
  up.copy(object.position).normalize();
  object.visible = true;
  object.position.lerpVectors(flight.position, object.position, t).addScaledVector(up, RISE * 4 * t * (1 - t));
  object.quaternion.slerpQuaternions(flight.quaternion, spin.copy(object.quaternion), t).multiply(spin.setFromAxisAngle(SIDE, TURNS * 2 * Math.PI * t));
  object.scale.lerpVectors(flight.scale, object.scale, t);
}
