// @file Where a thing's data puts it: a cell, height and facing on the planet, or a flying ship's place in the solar system.
import * as THREE from 'three';
import { type RenderTerrainInput, renderTerrain_cellDirection } from './renderTerrain';
import type { RenderThingsThing } from './renderThings';

export interface RenderThingsPlacePose {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
}

const ON_ITS_SIDE = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 1.2); // a sleeping animal
let world: RenderTerrainInput;
let firstNeighbors: Int32Array | null = null;

export function renderThingsPlace_setTerrain(terrain: RenderTerrainInput): void {
  world = terrain;
}

export function renderThingsPlace_setFirstNeighbors(list: Int32Array): void {
  firstNeighbors = list;
}

/** The flying ship's target in the system frame: position (z units) and its turn (+X to its nose, +Y to its top). */
export function renderThingsPlace_system(thing: RenderThingsThing): RenderThingsPlacePose {
  const [x, y, z] = thing.spaceSystem ?? [0, 0, 0];
  const [w, qx, qy, qz] = thing.spaceTurn ?? [1, 0, 0, 0];
  return { position: new THREE.Vector3(x, y, z), quaternion: new THREE.Quaternion(qx, qy, qz, w).normalize() };
}

/** Distance from the middle of the CB of a height (z units; every layer's z is in the surface's frame). */
export const renderThingsPlace_floor = (z: number): number => world.radius + z * world.zUnitSize;

/** Target position and rotation of a thing lying in the world. */
export function renderThingsPlace_ground(thing: Pick<RenderThingsThing, 'cell' | 'layer' | 'z' | 'facing'> & Partial<Pick<RenderThingsThing, 'asleep' | 'typeKey'>>): RenderThingsPlacePose {
  const up = renderTerrain_cellDirection(world, thing.cell);
  const toNeighbor = renderTerrain_cellDirection(world, firstNeighbors ? firstNeighbors[thing.cell] : thing.cell);
  const t0 = toNeighbor.sub(up.clone().multiplyScalar(toNeighbor.dot(up))).normalize();
  const angle = (thing.facing * Math.PI * 2) / 24;
  const left = new THREE.Vector3().crossVectors(up, t0);
  const forward = t0.multiplyScalar(Math.cos(angle)).addScaledVector(left, Math.sin(angle)).normalize();
  const xAxis = new THREE.Vector3().crossVectors(up, forward);
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, up, forward));
  if (thing.asleep && thing.typeKey !== 'astronaut') quaternion.multiply(ON_ITS_SIDE); // animals; astronauts lie down in renderActor
  return { position: up.clone().multiplyScalar(renderThingsPlace_floor(thing.z)), quaternion };
}

/** Two lists' words on a thing put it in the same place (renderThingsPlace_ground). The same object twice may have been written over: not known, so false. */
export function renderThingsPlace_same(was: RenderThingsThing, now: RenderThingsThing): boolean {
  return was !== now && was.cell === now.cell && was.layer === now.layer && was.z === now.z && was.facing === now.facing && !was.asleep === !now.asleep;
}
