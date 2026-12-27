// @file The chest lamp's bounce: a second, fainter spot light per crew astronaut that fakes the lamp's light bouncing
// off the ground ahead, so at night the astronaut casts a shadow behind itself. A separate feature: switch it off with
// renderActorBounce_ON below, or with the `&nobounce` test flag (appSession calls renderActorBounce_setOn).
//
// Placed in the astronaut's own frame (origin at its feet, +Z forward): at the medallion's height, AHEAD in front,
// aimed at the ground BEHIND the feet. Costs one more shadow map (512²) per lit astronaut at night; off by day.
import * as THREE from 'three';
import { renderActorLamp_HURT, renderActorLamp_INTENSITY } from './renderActorLamp';
import { renderQuality_on } from './renderQuality';

/** On or off for astronauts built from now on (the flag sets it before the first flight). */
export const renderActorBounce_ON = true;
let on = renderActorBounce_ON;
/** How far in front of the feet the light sits, and how far behind them it aims at the ground. */
const AHEAD = 1.5;
const BEHIND = 1.5;
/** Its brightness: this share of the chest lamp's. */
const SHARE = 0.5;
/** Half-angle (radians) wide enough to take in the whole astronaut and its shadow, soft edge, reach. */
const ANGLE = 0.7;
const PENUMBRA = 0.8;
const REACH = 8;
const COLOR = 0xfff2dc;

const medallionAt = new THREE.Vector3();

/** Turns the bounce on or off for astronauts built after this call. */
export function renderActorBounce_setOn(value: boolean): void {
  on = value;
}

/** Whether a lit astronaut has its bounce light too (built, and the quality keeps it). */
export function renderActorBounce_shines(): boolean {
  return on && renderQuality_on('bounce');
}

/** A new bounce light for an astronaut (add it to the astronaut's root), or null when the feature is off. */
export function renderActorBounce_build(): THREE.SpotLight | null {
  if (!on) return null;
  const light = new THREE.SpotLight(COLOR, 0, REACH, ANGLE, PENUMBRA, 1.2);
  light.name = 'bounce';
  light.position.set(0, 0.7, AHEAD); // height follows the medallion each frame
  light.target.position.set(0, 0, -BEHIND);
  light.castShadow = true;
  light.shadow.mapSize.set(512, 512);
  light.shadow.camera.near = 0.2;
  light.shadow.camera.far = REACH;
  light.shadow.bias = -0.0006;
  light.shadow.normalBias = 0.02;
  light.visible = false; // its target goes in the same parent (the astronaut's root) as the light
  return light;
}

/** Each frame: on at night like the chest lamp, at half its brightness, at the medallion's height in `root`'s frame; red when it is hurt. */
export function renderActorBounce_update(light: THREE.SpotLight | undefined, root: THREE.Object3D, medallion: THREE.Object3D | undefined, night: number, hurt = false): void {
  if (!light) return;
  const lit = night > 0.02 && renderQuality_on('bounce');
  light.visible = lit;
  if (!lit) return;
  light.color.setHex(hurt ? renderActorLamp_HURT : COLOR);
  light.intensity = night * renderActorLamp_INTENSITY * SHARE;
  if (medallion) {
    medallion.updateWorldMatrix(true, false); // this frame's pose, root included
    medallionAt.setFromMatrixPosition(medallion.matrixWorld);
    light.position.y = root.worldToLocal(medallionAt).y;
  }
}
