// @file Other ships taking off far behind the waiting room's trees, now and then: the crew's own ship again (its shapes and paint, not built anew), always firing, at random times and places.
//
// They start below the ground, so nobody sees them appear, and leave by the top of the picture. Drawing only
// (Math.random): each browser sees its own.
import * as THREE from 'three';
import config from './renderWaitingRoom.config.json';
import { renderClouds_gasMaterial } from './renderClouds';
import { renderGas_puff } from './renderGas';
import type { RenderParticles } from './renderParticles';
import { renderParticles_create, renderParticles_dispose, renderParticles_KINDS, renderParticles_update } from './renderParticles';
import { type RenderWaitingRoomPlace, renderWaitingRoomPlace_LEVEL as LEVEL } from './renderWaitingRoomPlace';

interface RenderWaitingRoomFarShip {
  object: THREE.Group;
  discs: THREE.Object3D[];
  /** Seconds since it set off; null: waiting for its turn. */
  time: number | null;
}

/** Of the free picture's width kept clear at each side, so a whole ship is in it. */
const SIDE = 0.06;
/** Tries at a place the crew's ship does not hide. */
const TRIES = 12;

let ships: RenderWaitingRoomFarShip[] = [];
let gas: RenderParticles | null = null;
let size = new THREE.Vector3();
/** Seconds to the next one. */
let rest = 0;
const point = new THREE.Vector3();

export function renderWaitingRoomFar_clear(): void {
  if (gas) renderParticles_dispose(gas);
  for (const { object } of ships) {
    object.traverse((part) => part instanceof THREE.InstancedMesh && part.dispose()); // shapes and paint are the crew ship's
    object.removeFromParent();
  }
  gas = null;
  ships = [];
}

/** The place has just been built, its ship standing shut. */
export function renderWaitingRoomFar_build({ ship, stage }: RenderWaitingRoomPlace): void {
  renderWaitingRoomFar_clear();
  size = ship.userData.size as THREE.Vector3; // as built (renderWaitingRoomPlace)
  ships = Array.from({ length: Math.round(config.distant.most) }, () => renderWaitingRoomFar_copy(ship));
  for (const { object } of ships) stage.add(object);
  gas = renderParticles_create(stage, renderParticles_KINDS.shipGas, renderClouds_gasMaterial());
  rest = renderWaitingRoomFar_between(0, config.distant.restMin);
}

/** Each frame, once the camera stands. `launches`: new ones may set off; those in the air fly on. `covers`: pixels under a dialog. */
export function renderWaitingRoomFar_update({ stage }: RenderWaitingRoomPlace, camera: THREE.PerspectiveCamera, covers: { left: number; right: number }, width: number, launches: boolean, dt: number): void {
  if (!gas) return;
  const { restMin, restMax, acceleration } = config.distant;
  camera.updateMatrixWorld();
  rest -= dt;
  const next = launches && rest <= 0 ? ships.find((ship) => ship.time === null) : undefined;
  if (next) {
    renderWaitingRoomFar_place(next.object, camera, covers, width);
    next.time = 0;
    next.object.visible = true;
    rest = renderWaitingRoomFar_between(restMin, restMax);
  }
  for (const ship of ships) {
    if (ship.time === null) continue;
    const before = ship.time;
    ship.time += dt;
    ship.object.position.y = LEVEL - size.y * 1.05 + (acceleration * ship.time * ship.time) / 2;
    for (const disc of ship.discs) renderGas_puff(gas, stage, disc, before, dt);
    if (stage.localToWorld(point.copy(ship.object.position)).project(camera).y < 1.1) continue;
    ship.time = null; // out by the top
    ship.object.visible = false;
  }
  renderParticles_update(gas, dt);
}

/** Somewhere behind the trees, in the part of the picture no dialog and not the crew's own ship covers. */
function renderWaitingRoomFar_place(object: THREE.Object3D, camera: THREE.PerspectiveCamera, covers: { left: number; right: number }, width: number): void {
  const { near, far } = config.distant;
  const z = -renderWaitingRoomFar_between(near, far);
  const free = Math.max(0, width - covers.left - covers.right);
  let x = 0;
  for (let i = 0; i < TRIES; i++) {
    const pixel = covers.left + free * renderWaitingRoomFar_between(SIDE, 1 - SIDE);
    const ray = point.set((pixel / width) * 2 - 1, 0, 0.5).unproject(camera).sub(camera.position);
    const slope = ray.x / ray.z;
    x = camera.position.x + slope * (z - camera.position.z);
    const atShip = camera.position.x - slope * camera.position.z; // where the look there passes the crew's ship
    if (Math.abs(atShip) > size.x * 0.65) break;
  }
  object.position.set(x, LEVEL - size.y * 1.05, z);
  object.rotation.y = Math.random() * 2 * Math.PI;
}

/** The ship's meshes once more, sharing shapes and paint; its thrusters lit. */
function renderWaitingRoomFar_copy(ship: THREE.Object3D): RenderWaitingRoomFarShip {
  const object = new THREE.Group();
  object.visible = false;
  const discs: THREE.Object3D[] = [];
  ship.updateWorldMatrix(true, true);
  const inverse = ship.matrixWorld.clone().invert();
  const renderWaitingRoomFar_add = (copy: THREE.Object3D, from: THREE.Object3D): void => {
    copy.matrixAutoUpdate = false;
    copy.matrix.multiplyMatrices(inverse, from.matrixWorld);
    object.add(copy);
  };
  ship.traverseVisible((part) => {
    if (!(part instanceof THREE.Mesh)) return;
    const light = part.userData.light as { on: THREE.Material } | undefined;
    const material = (light?.on ?? part.material) as THREE.Material | THREE.Material[];
    if ((Array.isArray(material) ? material : [material]).some((m) => m.transparent)) return; // the light inside, dark while shut
    let copy: THREE.Mesh;
    if (part instanceof THREE.InstancedMesh) {
      const many = new THREE.InstancedMesh(part.geometry, material, part.count);
      many.instanceMatrix.copy(part.instanceMatrix);
      copy = many;
    } else copy = new THREE.Mesh(part.geometry, material);
    renderWaitingRoomFar_add(copy, part);
    if (!part.userData.gas) return;
    discs.push(copy);
    const halo = part.userData.halo as THREE.Sprite;
    renderWaitingRoomFar_add(new THREE.Sprite(halo.material), halo);
  });
  return { object, discs, time: null };
}

function renderWaitingRoomFar_between(low: number, high: number): number {
  return low + Math.random() * (high - low);
}
