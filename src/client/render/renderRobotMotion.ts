// @file Moves a generated robot's wheels and helices (only the direction and the speed of its movement decide it) and turns its sensors while they work.
import * as THREE from 'three';
import type { RenderRobotLocomotionKind } from './renderRobotLocomotion';
import type { RenderRobotSensorType } from './renderRobotSensor';

/** A robot's movement seen from the robot, which need not face where it goes. */
export interface RenderRobotMotionMove {
  /** Radians about the vertical: 0 = its front (+z), a quarter turn = its +x side. */
  direction: number;
  /** Game units a second. */
  speed: number;
}

export interface RenderRobotMotionConfig {
  maxTilt: number;
  /** The speed at which a helix is fully tilted. */
  fullSpeed: number;
  /** Turns a second of a helix standing still in the air, and more per unit of speed. */
  hoverSpin: number;
  spinPerSpeed: number;
}

interface RenderRobotMotionUnit {
  /** `side`: the sideways helix, which never tilts and only turns while the robot moves. */
  kind: RenderRobotLocomotionKind | 'side';
  spinners: THREE.Object3D[];
  /** Of its propellers, in part units: wheels roll without slipping. */
  radius: number;
  /** Moves its track by a distance in part units. */
  roll?: (distance: number) => void;
}

export interface RenderRobotMotionFound extends RenderRobotMotionUnit {
  object: THREE.Object3D;
}

const UNITS = new WeakMap<THREE.Object3D, RenderRobotMotionUnit>();

/** A sensor's head: it turns about its own z (the joint's axis), `spin` turns a second. */
interface RenderRobotMotionSensor {
  type: RenderRobotSensorType;
  spin: number;
}

export interface RenderRobotMotionSensorFound extends RenderRobotMotionSensor {
  object: THREE.Object3D;
}

const SENSORS = new WeakMap<THREE.Object3D, RenderRobotMotionSensor>();

export function renderRobotMotion_tagSensor(head: THREE.Object3D, sensor: RenderRobotMotionSensor): void {
  SENSORS.set(head, sensor);
}

/** The sensors of a built robot, found once. */
export function renderRobotMotion_sensors(robot: THREE.Object3D): RenderRobotMotionSensorFound[] {
  const sensors: RenderRobotMotionSensorFound[] = [];
  robot.traverse((o) => {
    const sensor = SENSORS.get(o);
    if (sensor) sensors.push({ ...sensor, object: o });
  });
  return sensors;
}

/** Each working sensor turns; the others stay where they stopped. */
export function renderRobotMotion_sense(sensors: readonly RenderRobotMotionSensorFound[], working: (type: RenderRobotSensorType) => boolean, dt: number): void {
  for (const { object, type, spin } of sensors) if (working(type)) object.rotation.z = (object.rotation.z + spin * 2 * Math.PI * dt) % (2 * Math.PI);
}

export function renderRobotMotion_tag(object: THREE.Object3D, unit: RenderRobotMotionUnit): void {
  UNITS.set(object, unit);
}

/** The units of a built robot, found once. */
export function renderRobotMotion_find(robot: THREE.Object3D): RenderRobotMotionFound[] {
  const units: RenderRobotMotionFound[] = [];
  robot.traverse((o) => {
    const unit = UNITS.get(o);
    if (unit) units.push({ ...unit, object: o });
  });
  return units;
}

/** `partSize`: a part unit in game units (the config's `unit`). */
export function renderRobotMotion_update(units: readonly RenderRobotMotionFound[], c: RenderRobotMotionConfig, move: RenderRobotMotionMove, partSize: number, dt: number): void {
  const [x, z] = [Math.sin(move.direction), Math.cos(move.direction)];
  for (const { object, kind, spinners, radius, roll } of units) {
    let spin: number;
    if (kind === 'wheels') {
      // The plate faces the horizontal axis across the movement: its own +x looks where it goes. Stopped, it stays as it was.
      if (move.speed > 0) object.rotation.y = move.direction - Math.PI / 2;
      spin = -move.speed / (radius * partSize);
      roll?.((move.speed * dt) / partSize);
    } else if (kind === 'side') {
      spin = move.speed > 0 ? (c.hoverSpin + c.spinPerSpeed * move.speed) * 2 * Math.PI : 0;
    } else {
      const tilt = THREE.MathUtils.degToRad(c.maxTilt) * Math.min(1, move.speed / c.fullSpeed);
      object.quaternion.setFromAxisAngle(new THREE.Vector3(z, 0, -x), tilt);
      spin = (c.hoverSpin + c.spinPerSpeed * move.speed) * 2 * Math.PI;
    }
    for (const spinner of spinners) spinner.rotation.z = (spinner.rotation.z + spin * dt) % (2 * Math.PI);
  }
}
