// @file The light that comes out of the open ship door: one spot light with shadows, kept in the scene even while the door is shut (dark, its shadow map not redrawn).
//
// three.js compiles every material again when the number of lights changes, so the light is always there and only its
// strength follows the door (decision 0065); renderWarm counts it. The lab gives each model its own.
import * as THREE from 'three';
import { renderQuality_on } from './renderQuality';
import config from './renderShipDoor.config.json';

/** Set by the drawn door (ship.userData.doorLamp): its color, its place on the ship's axis and the height it points at 1 in front (the ship's own units), how open the door is. */
export interface RenderShipDoorLightLamp {
  color: THREE.Color;
  y: number;
  targetY: number;
  share: number;
  /** How much of the column and its halo is seen, 0..1. */
  glow: (seen: number) => void;
  seen: number;
  /** Its brightness, 0..1: weak and jittering while the reactor is broken (renderShipState). */
  flicker: number;
}

/** Half-angle: it leaves by the door and lies on the ground in front. */
const BEAM = 1.2;
const place = new THREE.Vector3();
let inGame = false;

/** Adds the light to a scene. `game`: the game's own (renderWarm then counts it). */
export function renderShipDoorLight_create(scene: THREE.Object3D, game = false): THREE.SpotLight {
  const light = new THREE.SpotLight(0xffffff, 0, config.light.reach, BEAM, 0.5);
  light.name = 'door light';
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  light.shadow.camera.near = 0.02;
  light.shadow.bias = -0.002;
  light.shadow.autoUpdate = false;
  light.shadow.needsUpdate = true;
  scene.add(light, light.target);
  inGame ||= game;
  return light;
}

/** Whether the game's scene holds the light. */
export function renderShipDoorLight_shines(): boolean {
  return inGame;
}

/** Each frame, once the ship stands: `ship` = the scaled model holding the lamp (null: none here); `camera`: from behind the ship the column is not seen, or it would shine through the see-through hull over the astronaut. */
export function renderShipDoorLight_update(light: THREE.SpotLight, ship: THREE.Object3D | null, camera?: THREE.Camera): void {
  const lamp = ship?.userData.doorLamp as RenderShipDoorLightLamp | undefined;
  const share = lamp?.share ?? 0;
  light.intensity = config.light.strength * share * (lamp?.flicker ?? 1);
  light.castShadow = renderQuality_on('lampShadows');
  light.shadow.autoUpdate = share > 0;
  if (!ship || !lamp || share <= 0) return;
  light.color.copy(lamp.color);
  light.distance = config.light.reach;
  ship.updateWorldMatrix(true, false);
  if (camera) {
    ship.worldToLocal(place.copy(camera.position));
    lamp.glow(THREE.MathUtils.smoothstep(place.z / Math.hypot(place.x, place.z), -0.15, 0.3));
  }
  for (const [object, y, z] of [[light, lamp.y, 0], [light.target, lamp.targetY, 1]] as const) {
    ship.localToWorld(place.set(0, y, z));
    object.position.copy(object.parent ? object.parent.worldToLocal(place) : place);
    object.updateMatrixWorld();
  }
}
