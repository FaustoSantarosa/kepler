// @file Where a robot's laser burns while it repairs a ship (gameRobotMend) or a suit on its astronaut (gameRobotSuit): on the drawn part of what is broken, wandering over it a little.
//
// Reactor = the green light on the column; negative energy = the yellow lights of the tip; life support = the lights of
// the nearest oxygen tanks; thrusters = the nearest cone. A suit's comm devices = the box on the helmet; its sensors =
// the medallion on the chest or, from behind, the torso. The laser, beam and smoke are renderRobotCut's.
import * as THREE from 'three';
import { renderShipTankShape_NAMES } from './renderShipTankShape';

const COMMS = ['antennaBox', 'neckRing'];
const SENSORS = ['disc', 'torso'];
/** The meshes of each system (renderShip_build) or instrument (renderActor, renderModels.config.json): the nearest of them. */
const MESHES: Record<string, string[]> = {
  reactor: ['reactor light'], negativeEnergy: ['battery lights'], lifeSupport: [renderShipTankShape_NAMES.lights], thrusters: ['cones'],
  emitter: COMMS, receiver: COMMS, translator: COMMS, ambient: SENSORS, gps: SENSORS, battery: SENSORS,
};
/** How far over the part it wanders (1 = to its edge), times a second across and up, and how fast it follows (a second). */
const WANDER = 0.55;
const ACROSS = 0.9;
const UP = 0.37;
const FOLLOW = 14;

/** Part of a ship or a suit to burn: its points and size in its mesh's own space, and that space in the ship's. */
interface RenderRobotMendPart {
  mesh: THREE.Object3D;
  place: THREE.Matrix4;
  points: THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
  sphere: THREE.Sphere;
}

/** Where the laser burns `clock` seconds in (world). `laser`: where it stands (world). */
export function renderRobotMend_aim(ship: THREE.Object3D, system: string, laser: THREE.Vector3): (clock: number, dt: number) => THREE.Vector3 {
  ship.updateWorldMatrix(true, true);
  const part = renderRobotMend_nearest(ship, MESHES[system] ?? [], laser);
  if (!part) return () => ship.getWorldPosition(new THREE.Vector3());
  const at = new THREE.Matrix4();
  const point = new THREE.Vector3();
  const best = new THREE.Vector3();
  let hit: THREE.Vector3 | null = null;
  return (clock, dt) => {
    at.multiplyMatrices(part.mesh.matrixWorld, part.place);
    const { center, radius } = part.sphere;
    const toward = laser.clone().applyMatrix4(at.clone().invert()).sub(center).normalize();
    const side = new THREE.Vector3(toward.z, 0, -toward.x).normalize();
    const goal = center.clone().addScaledVector(toward, radius)
      .addScaledVector(side, WANDER * radius * Math.sin(clock * ACROSS * 2 * Math.PI))
      .addScaledVector(new THREE.Vector3(0, 1, 0), WANDER * radius * Math.sin(clock * UP * 2 * Math.PI));
    let least = Infinity;
    for (let i = 0; i < part.points.count; i++) {
      const far = point.fromBufferAttribute(part.points, i).distanceToSquared(goal);
      if (far < least) (least = far), best.copy(point);
    }
    if (hit) hit.lerp(best, 1 - Math.exp(-FOLLOW * dt));
    else hit = best.clone();
    return hit.clone().applyMatrix4(at);
  };
}

/** Of the meshes of those names, copies too, the one nearest to the laser. */
function renderRobotMend_nearest(ship: THREE.Object3D, names: readonly string[], laser: THREE.Vector3): RenderRobotMendPart | null {
  let found: RenderRobotMendPart | null = null;
  let least = Infinity;
  ship.traverse((object) => {
    if (!names.includes(object.name) || !(object as THREE.Mesh).isMesh) return;
    const mesh = object as THREE.Mesh;
    const copies = (mesh as THREE.InstancedMesh).isInstancedMesh ? (mesh as THREE.InstancedMesh) : null;
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    for (let i = 0; i < (copies ? copies.count : 1); i++) {
      const place = new THREE.Matrix4();
      copies?.getMatrixAt(i, place);
      const far = mesh.geometry.boundingSphere!.center.clone().applyMatrix4(place).applyMatrix4(mesh.matrixWorld).distanceTo(laser);
      if (far >= least) continue;
      least = far;
      found = { mesh, place, points: mesh.geometry.getAttribute('position'), sphere: mesh.geometry.boundingSphere! };
    }
  });
  return found;
}
