// @file A ship's thrusters drawn firing (discs lit, gas puffing: renderLights, renderGas) while it takes off and while it lands near the ground, and its maneuvering devices puffing in flight (renderThingsManeuver). Appearance only: the ship's motion is renderThingsLift's.
//
// Take-off (L): firing the whole rise, from its first frame, so the gas starts with renderGas's burst. Landing: firing
// once the drawn ship is within LAND_HEIGHT of the spot it settles on, until it stands there.
import type * as THREE from 'three';
import { renderLights_set } from './renderLights';
import type { RenderThingsLift } from './renderThingsLift';
import { renderThingsManeuver_update } from './renderThingsManeuver';

/** Landing: how far above its resting spot (world units) the thrusters start firing. */
const LAND_HEIGHT = 8;

/**
 * Each frame a ship with thrusters (`userData.thrusters`) is drawn moving, after its glide step: `lift` the glide (null
 * or done: not firing), `rest` where it will stand (planet frame), `maneuver` its maneuvering puffs now (0 when not flying), `falling` another
 * mission's ship on its way down (the game moves it: gameArrival), firing all the way.
 */
export function renderThingsThrust_update(object: THREE.Object3D, lift: RenderThingsLift | null, rest: THREE.Vector3, maneuver: number, falling = false): void {
  renderThingsManeuver_update(object, maneuver);
  const firing = falling || (!!lift && (!lift.land || object.position.distanceTo(rest) < LAND_HEIGHT));
  if (firing === !!object.userData.thrusting) return;
  object.userData.thrusting = firing;
  renderLights_set(object, { firing }); // no level: full strength
}
