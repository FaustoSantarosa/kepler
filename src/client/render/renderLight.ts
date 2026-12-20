// @file The sunlight on a planet's surface: one shadow-casting sun plus a sky fill, dimmed by how high the sun stands.
//
// Shared by the game (renderWorld) and the labs, so a model lit in a lab looks as it will in the game.
import * as THREE from 'three';
import { renderActor_setNight } from './renderActor';

export interface RenderLightRig {
  sun: THREE.DirectionalLight;
  ambient: THREE.HemisphereLight;
}

/** The sun (shadows in a square of ±halfSize around its target) and the sky fill, not yet added to a scene. */
export function renderLight_create(halfSize: number): RenderLightRig {
  const ambient = new THREE.HemisphereLight(0xbfd8ff, 0x203040, 0.9);
  const sun = new THREE.DirectionalLight(0xfff4e0, 2.2);
  sun.position.set(30, 40, 20);
  // One shadow-casting light (shadows are the expensive part): a box that follows the viewer.
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = sun.shadow.camera.bottom = -halfSize;
  sun.shadow.camera.right = sun.shadow.camera.top = halfSize;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 140;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  return { sun, ambient };
}

/** Places the sun far up its direction from `focus` and sizes its shadow box. */
export function renderLight_aim(rig: RenderLightRig, sunDir: THREE.Vector3, focus: THREE.Vector3, halfSize: number): void {
  const shadowCamera = rig.sun.shadow.camera;
  if (shadowCamera.right !== halfSize) {
    shadowCamera.left = shadowCamera.bottom = -halfSize;
    shadowCamera.right = shadowCamera.top = halfSize;
    shadowCamera.updateProjectionMatrix();
  }
  rig.sun.target.position.copy(focus);
  rig.sun.position.copy(focus).addScaledVector(sunDir, 70);
}

/** 0 night … 1 day where "up" points, from the sun's direction (both unit vectors). */
export function renderLight_daylight(up: THREE.Vector3, sunDir: THREE.Vector3): number {
  return THREE.MathUtils.clamp(up.dot(sunDir) * 3 + 0.3, 0, 1);
}

/** Inside the air: sky color, sun and fill by daylight; at night the chest lamps take over (renderActorLamp). */
export function renderLight_surface(rig: RenderLightRig, daylight: number, background: THREE.Color, skyColor: THREE.Color, nightColor: THREE.Color): void {
  background.copy(nightColor).lerp(skyColor, daylight);
  rig.sun.intensity = 0.05 + 2.3 * daylight;
  rig.ambient.intensity = 0.3 + 0.65 * daylight;
  renderActor_setNight(1 - daylight);
}
