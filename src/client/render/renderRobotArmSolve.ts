// @file Where a robot arm's elbow and wrist go (the arm's own space: shoulder on 0, +z out of its part, +y the side it bends to): at rest, reaching a point, or pointing its laser at one. No meshes (renderRobotArmMesh).
import * as THREE from 'three';
import type { RenderRobotArmDesign } from './renderRobotArm';

/** The prisms go from 0 to the elbow and on to the wrist, stretched as far apart as these are. */
export interface RenderRobotArmSolve {
  elbow: THREE.Vector3;
  wrist: THREE.Vector3;
}

/** Aiming, each 0..1: the arm straightens out of its part, turns to the point, and at the end folds back to rest. */
export interface RenderRobotArmSolveAim {
  straight: number;
  turn: number;
  back: number;
}

const OUT = new THREE.Vector3(0, 0, 1);
/** Pointing at something near: the lens stays this far from it (part units), and the elbow at most this far round from it. */
const GAP = 0.15;
const ROUND = Math.cos((100 * Math.PI) / 180);

/**
 * At rest. Out of a side or a top: the upper prism up from straight out by `restShoulder`, the elbow bent down by
 * `restElbow`. Hanging: the upper prism level toward the part's front, the elbow bent up by `restElbow`.
 */
export function renderRobotArmSolve_rest(d: RenderRobotArmDesign, hanging: boolean): RenderRobotArmSolve {
  const e = (d.restElbow * Math.PI) / 180;
  if (hanging) {
    const elbow = new THREE.Vector3(0, -d.upper.length, 0);
    return { elbow, wrist: elbow.clone().add(new THREE.Vector3(0, -Math.cos(e), -Math.sin(e)).multiplyScalar(d.fore.length)) };
  }
  const a = (d.restShoulder * Math.PI) / 180;
  const elbow = new THREE.Vector3(0, Math.sin(a), Math.cos(a)).multiplyScalar(d.upper.length);
  return { elbow, wrist: elbow.clone().add(new THREE.Vector3(0, Math.sin(a - e), Math.cos(a - e)).multiplyScalar(d.fore.length)) };
}

/** The side the elbow bends to, square to `way`: the one its rest place is on (up and out), never into the ground. */
function renderRobotArmSolve_side(d: RenderRobotArmDesign, hanging: boolean, way: THREE.Vector3): THREE.Vector3 {
  const pole = renderRobotArmSolve_rest(d, hanging).elbow.normalize();
  const side = pole.clone().addScaledVector(way, -pole.dot(way));
  if (side.lengthSq() < 1e-8) side.set(0, 1, 0).addScaledVector(way, -way.y);
  if (side.lengthSq() < 1e-8) side.set(1, 0, 0);
  return side.normalize();
}

/** The wrist at a point, both prisms stretched alike when it is too far. No limit (user 2026-12-23): an arm always reaches. */
export function renderRobotArmSolve_reach(d: RenderRobotArmDesign, hanging: boolean, wrist: THREE.Vector3): RenderRobotArmSolve {
  const [l1, l2] = [d.upper.length, d.fore.length];
  const far = wrist.length();
  const stretch = Math.max(1, far / (l1 + l2));
  const [a, b] = [l1 * stretch, l2 * stretch];
  const way = far > 1e-6 ? wrist.clone().divideScalar(far) : OUT.clone();
  if (far >= a + b) return { elbow: way.clone().multiplyScalar(a), wrist: way.clone().multiplyScalar(a + b) };
  const near = Math.max(far, Math.abs(a - b) + 1e-6);
  const cos = Math.min(1, Math.max(-1, (a * a + near * near - b * b) / (2 * a * near)));
  const elbow = way.clone().multiplyScalar(a * cos).addScaledVector(renderRobotArmSolve_side(d, hanging, way), a * Math.sqrt(1 - cos * cos));
  return { elbow, wrist: way.clone().multiplyScalar(near) };
}

/**
 * The forearm pointing at `at`: the whole arm in line with it when it is far; nearer, the elbow bends out so the tip (`tip`
 * long) stays short of it (a robot printing a part on its own body).
 */
export function renderRobotArmSolve_aim(d: RenderRobotArmDesign, hanging: boolean, at: THREE.Vector3, tip: number, aim: RenderRobotArmSolveAim): RenderRobotArmSolve {
  const far = Math.max(at.length(), 1e-3);
  const way = at.clone().divideScalar(far);
  const beyond = d.fore.length + tip + GAP; // elbow to point, at least
  let long = d.upper.length;
  let elbowWay = way;
  let foreWay = way;
  if (far < long + beyond) {
    let cos = (far * far + long * long - beyond * beyond) / (2 * far * long);
    if (cos < ROUND) {
      cos = ROUND;
      long = Math.max(long, far * cos + Math.sqrt(Math.max(0, beyond * beyond - far * far * (1 - cos * cos))));
    }
    cos = Math.min(1, cos);
    elbowWay = way.clone().multiplyScalar(cos).addScaledVector(renderRobotArmSolve_side(d, hanging, way), Math.sqrt(1 - cos * cos));
    foreWay = at.clone().addScaledVector(elbowWay, -long).normalize();
  }
  const rest = renderRobotArmSolve_rest(d, hanging);
  const renderRobotArmSolve_way = (still: THREE.Vector3, aimed: THREE.Vector3) => {
    const start = renderRobotArmSolve_turn(still, OUT, aim.straight);
    return renderRobotArmSolve_turn(renderRobotArmSolve_turn(start, aimed, aim.turn), still, aim.back);
  };
  const elbow = renderRobotArmSolve_way(rest.elbow.clone().normalize(), elbowWay).multiplyScalar(d.upper.length + (long - d.upper.length) * aim.turn * (1 - aim.back));
  const fore = renderRobotArmSolve_way(rest.wrist.clone().sub(rest.elbow).normalize(), foreWay);
  return { elbow, wrist: fore.multiplyScalar(d.fore.length).add(elbow) };
}

/** From one direction toward another by `share` of the turn between them. */
function renderRobotArmSolve_turn(from: THREE.Vector3, to: THREE.Vector3, share: number): THREE.Vector3 {
  return from.clone().applyQuaternion(new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(from, to), share));
}
