// @file The waiting room's place: a flat plane at night, a few trees behind, the moon, and the coming flight's own ship (shut) and robot, built as the game builds them.
//
// `stage` holds whoever stands or moves (ship, robot, crew). The game's animations at a ship's door (renderThingsDoorway)
// take "up" as "away from the planet's center", so the stage stands on a planet so large that it looks flat: its
// center is LEVEL below. Everything in it stands at y = LEVEL.
import * as THREE from 'three';
import config from './renderWaitingRoom.config.json';
import { renderAssets_set } from './renderAssets';
import { type RenderKindsKind, renderKinds_build } from './renderKinds';
import { renderClouds_setLight } from './renderClouds';
import { renderLight_solidCaster } from './renderLight';
import { renderMerged_make } from './renderMerged';
import { renderPlainShape_use } from './renderPlainShape';
import { renderQuality_on } from './renderQuality';
import type { RenderRobotFirstLeast } from './renderRobotFirst';
import { renderRobotGame_build } from './renderRobotGame';
import { renderShipDoorLight_create } from './renderShipDoorLight';
import { renderShipGame_build } from './renderShipGame';
import { renderStock_shadows } from './renderStock';
import { renderVariation_rand } from './renderVariation';

/** The radius of the planet the stage pretends to stand on (world units). */
export const renderWaitingRoomPlace_LEVEL = 5000;
/** Half the side of the moon's shadow picture, around the ship: the ship, the line and the trees that stand close (`trees` in the config). */
const SHADOW = 10;

export interface RenderWaitingRoomPlace {
  group: THREE.Group;
  stage: THREE.Group;
  /** Its door toward +z, the camera. */
  ship: THREE.Object3D;
  robot: THREE.Object3D;
  /** The robot as built: its widest side and its height. */
  robotSize: { width: number; height: number };
  doorLight: THREE.SpotLight;
  moon: THREE.DirectionalLight;
  trees: THREE.InstancedMesh[];
}

/** The place with the ship and robot of these seeds (the story's `crewShipSeed`, `crewRobotSeed`) and these kinds of trees. */
export function renderWaitingRoomPlace_build(shipSeed: number, robotSeed: number, robotLeast: RenderRobotFirstLeast, trees: readonly RenderKindsKind[]): RenderWaitingRoomPlace {
  const { place, light } = config;
  // No other mission or alien stands here: the flight sets its whole cast when it loads.
  renderAssets_set({ crew: { ship: shipSeed, dome: 1, robot: robotSeed, robotLeast }, ships: [], domes: [], robots: [], species: [] });
  const group = new THREE.Group();
  const ground = new THREE.Mesh(new THREE.CircleGeometry(place.groundRadius, 48).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: place.groundColor }));
  ground.receiveShadow = true;
  const wood = renderWaitingRoomPlace_trees(shipSeed, trees);
  group.add(ground, ...wood);

  const stage = new THREE.Group();
  stage.position.y = -renderWaitingRoomPlace_LEVEL;
  group.add(stage);
  const ship = renderShipGame_build();
  const robot = renderRobotGame_build();
  const size = new THREE.Box3().setFromObject(robot).getSize(new THREE.Vector3());
  ship.userData.size = new THREE.Box3().setFromObject(ship).getSize(new THREE.Vector3()); // before its parts are merged: renderWaitingRoomFar's
  for (const object of [ship, robot]) {
    object.position.y = renderWaitingRoomPlace_LEVEL;
    renderStock_shadows(renderMerged_make(object));
    stage.add(object);
  }

  // Always the same lights, so nothing is compiled again while the place is shown.
  const moon = new THREE.DirectionalLight(light.moonColor, light.moon);
  moon.position.set(config.camera.center + light.moonX, light.moonY, light.moonZ);
  moon.target.position.set(config.camera.center, 0, 0);
  moon.castShadow = true;
  moon.shadow.mapSize.set(1024, 1024);
  moon.shadow.bias = -0.0005;
  moon.shadow.normalBias = 0.03;
  Object.assign(moon.shadow.camera, { left: -SHADOW, right: SHADOW, top: SHADOW, bottom: -SHADOW, near: 0.5, far: 40 });
  // Thruster gas takes the clouds' light, which the last flight left as it was: here it is the moon's. The game sets its own each frame.
  renderClouds_setLight(new THREE.Vector3(light.moonX, light.moonY, light.moonZ), moon.color, new THREE.Color(light.fillColor), new THREE.Color(place.skyColor), 0);
  group.add(moon, moon.target, new THREE.HemisphereLight(light.fillColor, light.bounceColor, light.fill));
  return { group, stage, ship, robot, robotSize: { width: Math.max(size.x, size.z), height: size.y }, doorLight: renderShipDoorLight_create(group), moon, trees: wood };
}

/** Each frame: shadows and whole trees, or not (toaster quality). */
export function renderWaitingRoomPlace_quality({ moon, trees }: RenderWaitingRoomPlace): void {
  moon.castShadow = renderQuality_on('shadowMaps');
  for (const tree of trees) renderPlainShape_use(tree.geometry, !renderQuality_on('fullShapes'));
}

/** Frees one object's own shapes (materials are shared, renderModel). */
export function renderWaitingRoomPlace_free(object: THREE.Object3D): void {
  object.removeFromParent();
  object.traverse((part) => {
    if (part instanceof THREE.InstancedMesh) part.dispose();
    if (part instanceof THREE.Light) part.dispose();
    if (part instanceof THREE.Mesh) part.geometry.dispose();
  });
}

/** The kinds of trees, a few of them, behind the ship: one draw per part of each kind. */
function renderWaitingRoomPlace_trees(seed: number, kinds: readonly RenderKindsKind[]): THREE.InstancedMesh[] {
  const { trees: c, camera, takeOffCamera } = config;
  // As far to the sides as either camera sees.
  const [left, right] = [Math.min(camera.center, takeOffCamera.center), Math.max(camera.center, takeOffCamera.center)];
  const rand = renderVariation_rand(seed);
  const spots = Array.from({ length: c.count }, (_, i) => {
    const far = c.near + (c.far - c.near) * rand();
    const across = (i + 0.2 + rand() * 0.6) / c.count; // spread evenly, so they never all stand on one side
    const size = c.smallest + (c.largest - c.smallest) * rand();
    const side = c.spread * (far + camera.distance);
    const place = new THREE.Vector3(left - side + across * (right - left + 2 * side), 0, -far);
    return new THREE.Matrix4().compose(place, new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, rand() * Math.PI * 2), new THREE.Vector3(size, size, size));
  });
  const meshes: THREE.InstancedMesh[] = [];
  kinds.forEach((kind, k) => {
    const mine = spots.filter((_, i) => i % kinds.length === k);
    const tree = renderKinds_build(kind);
    tree.updateMatrixWorld(true);
    tree.traverse((part) => {
      if (!(part instanceof THREE.Mesh) || !mine.length) return;
      const mesh = new THREE.InstancedMesh(part.geometry, part.material, mine.length);
      mine.forEach((spot, i) => mesh.setMatrixAt(i, new THREE.Matrix4().multiplyMatrices(spot, part.matrixWorld)));
      mesh.castShadow = mesh.receiveShadow = true;
      renderLight_solidCaster(part.material);
      meshes.push(mesh);
    });
  });
  return meshes;
}
