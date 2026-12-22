// @file The light and sky of a frame: on the ground (sky dome, day and night), in space (black, full sun), and blended between while taking off or landing.
import * as THREE from 'three';
import { renderActor_setNight } from './renderActor';
import { renderCaveView_open } from './renderCaveView';
import type { RenderLightRig } from './renderLight';
import { renderLight_daylight, renderLight_surface } from './renderLight';
import { renderSkyDome_update } from './renderSkyDome';

const NIGHT = new THREE.Color(0x0a0e1e);
const SPACE = new THREE.Color(0x02030a);
/** In space whatever faces the star gets its full light, whatever the hour below. */
const SPACE_SUN = 2.4;
const SPACE_AMBIENT = 0.25;

export const renderSkyLight_NIGHT = NIGHT;

/** The planet's day colors. */
export interface RenderSkyLightColors {
  sky: THREE.Color;
  middle: THREE.Color;
}

/** `share`: 0 on the ground … 1 in space (renderCamera_spaceShare). Returns the daylight at `up` (0 night … 1 day). */
export function renderSkyLight_update(rig: RenderLightRig, dome: THREE.Mesh, background: THREE.Color, colors: RenderSkyLightColors, eye: THREE.Vector3, up: THREE.Vector3, sunDir: THREE.Vector3, share: number): number {
  const daylight = renderLight_daylight(up, sunDir);
  // At night the crew's chest lamps are the main lights (renderActorLamp); sky and sun stay faint.
  renderLight_surface(rig, daylight, background, colors.sky, NIGHT, renderCaveView_open());
  renderSkyDome_update(dome, eye, up, sunDir, daylight, colors.sky, colors.middle, NIGHT, rig.sun.color, share);
  if (share <= 0) return daylight;
  background.lerp(SPACE, share);
  rig.sun.intensity += (SPACE_SUN - rig.sun.intensity) * share;
  rig.ambient.intensity += (SPACE_AMBIENT - rig.ambient.intensity) * share;
  renderActor_setNight((1 - daylight) * (1 - share));
  return daylight;
}
