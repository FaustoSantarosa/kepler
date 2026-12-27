// @file The sunlight on a planet's surface: one shadow-casting sun plus a sky fill, dimmed by how high the sun stands.
//
// Shared by the game (renderWorld) and the labs, so a model lit in a lab looks as it will in the game.
import * as THREE from 'three';
import { renderActor_setNight } from './renderActor';
import { renderCaveLight_fill } from './renderCaveLight';
import { renderQuality_on } from './renderQuality';

export interface RenderLightRig {
  sun: THREE.DirectionalLight;
  ambient: THREE.HemisphereLight;
}

/** Layer seen only by the sun's shadow camera: not by the view camera, not by the chest lamps' shadows. */
export const renderLight_SUN_ONLY_LAYER = 1;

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
  // Objects only on this layer are drawn into the sun's shadow map and nowhere else (the grass casters).
  sun.shadow.camera.layers.enable(renderLight_SUN_ONLY_LAYER);
  return { sun, ambient };
}

/**
 * A solid thing's materials write their sun-facing (front) faces into shadow maps. three.js writes back faces by
 * default: then the ground under a rock's overhang compares against the rock's bottom, a hair above it, and shows a
 * lit sliver between the rock and its shadow. The terrain keeps back faces (front faces would speckle every slope);
 * two-sided materials (thin parts, grass) are left as they are.
 */
export function renderLight_solidCaster(materials: THREE.Material | THREE.Material[]): void {
  for (const m of Array.isArray(materials) ? materials : [materials]) if (m.side === THREE.FrontSide) m.shadowSide = THREE.FrontSide;
}

/** At night the sun's shadows are redrawn this often only (seconds). */
const NIGHT_SHADOW_SECONDS = 0.15;
let sinceShadow = Infinity;

/**
 * Each frame: the sun's shadow map: 2048² or, not `fine`, 1024²; redrawn every frame by day, a few times a second at
 * `night` (the sun is all but off there: no one sees the difference, and its shadows cost as much as by day).
 */
export function renderLight_sunShadow(sun: THREE.DirectionalLight, fine: boolean, night: boolean, dt: number): void {
  sun.castShadow = renderQuality_on('shadowMaps');
  if (!sun.castShadow) return;
  const shadow = sun.shadow;
  const size = fine ? 2048 : 1024;
  sinceShadow += dt;
  if (shadow.mapSize.x !== size) {
    shadow.mapSize.set(size, size);
    shadow.map?.dispose();
    shadow.map = null; // made again at the new size
    sinceShadow = Infinity;
  }
  shadow.autoUpdate = !night;
  if (!night || sinceShadow < NIGHT_SHADOW_SECONDS) return;
  shadow.needsUpdate = true;
  sinceShadow = 0;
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

/**
 * Inside the air: sky color, sun and fill by daylight; at night the chest lamps take over (renderActorLamp). `open`: the
 * daylight reaching the viewer (0 deep in a cave … 1 outside, renderCaveLight): less fill there, and the lamps on.
 */
export function renderLight_surface(rig: RenderLightRig, daylight: number, background: THREE.Color, skyColor: THREE.Color, nightColor: THREE.Color, open = 1): void {
  background.copy(nightColor).lerp(skyColor, daylight);
  rig.sun.intensity = 0.05 + 2.3 * daylight;
  rig.ambient.intensity = (0.3 + 0.65 * daylight) * renderCaveLight_fill(open);
  renderActor_setNight(1 - daylight * open);
}
