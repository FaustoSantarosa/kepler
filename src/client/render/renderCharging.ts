// @file The hard blink of the yellow battery lights while a robot charges, the robot's and the ship's together (user 2026-12-27): all lit with a big strong halo, then all dark. A crafting robot's purple lights blink the same way (renderRobotThink).
import * as THREE from 'three';
import type { RenderGlowSpot } from './renderGlow';
import { renderGlow_build, renderGlow_make } from './renderGlow';
import { renderLightColors_MEANING } from './renderLightColors';

/** Seconds on and off again. Not under 0.34: more than three flashes a second can set off seizures. */
const PERIOD = 0.36;
/** The big halo: per kind of light its color, its size, × a light's usual one (a robot's battery lights are far smaller than a ship's), and its strength, × the usual (charging: both 60 % of what they were, user 2026-12-27); and how far it stands toward the camera, × its size, so the parts round a light do not cut it. */
const HALO = {
  kinds: {
    ship: { color: renderLightColors_MEANING.power.glow, size: 9.6, strength: 0.72 },
    battery: { color: renderLightColors_MEANING.power.glow, size: 28.8, strength: 0.72 },
    computation: { color: renderLightColors_MEANING.computation.glow, size: 14, strength: 1.2 },
    suitBattery: { color: renderLightColors_MEANING.power.glow, size: 8, strength: 0.2 },
    suitOxygen: { color: renderLightColors_MEANING.oxygen.glow, size: 10, strength: 0.25 }, // close together: their halos add up
  },
  toward: 0.3,
};
const SPREAD = 'seen.xy += vAt';

let clock = 0;
let material: THREE.ShaderMaterial | null = null;

/** Every frame, before the lights are set (renderRobotGame_update). */
export function renderCharging_update(dt: number): void {
  clock = (clock + dt) % PERIOD;
}

/** Whether charging lights are in their lit half now: one clock, so robot and ship blink together. */
export function renderCharging_lit(): boolean {
  return clock < PERIOD / 2;
}

/** The lights of a robot's part, from their halos' places (each with its sprite inside): in the part's space. */
export function renderCharging_lights(halos: readonly THREE.Object3D[]): Omit<RenderGlowSpot, 'color'>[] {
  return halos.map((place) => {
    const [sprite] = place.children;
    place.updateMatrix();
    return { at: sprite.position.clone().applyMatrix4(place.matrix), radius: sprite.userData.haloRadius as number };
  });
}

/** The big halos of these lights as one hidden mesh, to add to their thing and show in the lit half. */
export function renderCharging_glow(lights: readonly Omit<RenderGlowSpot, 'color'>[], kind: keyof typeof HALO.kinds): THREE.Mesh {
  const color = new THREE.Color(HALO.kinds[kind].color).multiplyScalar(HALO.kinds[kind].strength);
  if (!material) {
    material = renderGlow_make();
    material.vertexShader = material.vertexShader.replace(SPREAD, `seen.xyz -= normalize(seen.xyz) * corner.z * ${HALO.toward.toFixed(2)} * length(place[0].xyz);\n  ${SPREAD}`);
  }
  const glow = renderGlow_build(lights.map(({ at, radius }) => ({ at, radius: radius * HALO.kinds[kind].size, color })));
  glow.material = material;
  glow.name = 'charging glow';
  glow.visible = false;
  return glow;
}
