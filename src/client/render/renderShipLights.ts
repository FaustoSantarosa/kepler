// @file A generated ship's thruster discs: one under every cone, facing down, lit and puffing gas while the ship fires (renderLights key `firing`, renderGas kind `shipGas`).
//
// Each disc is a light part like the jetpack's (renderLights_set switches it, its halo shows while lit). Its geometry
// has the jetpack disc's radius and the mesh is scaled up to its cone: renderGas sizes a plume by the disc's world
// scale, so a wide cone puffs a wide plume.
import * as THREE from 'three';
import { renderHalo_create } from './renderHalo';
import { renderModel_material } from './renderModel';
import type { RenderShipPlanShip } from './renderShipPlan';

/** The jetpack disc's radius (renderModels.config.json `flameL`): the size the gas settings are made for. */
const DISC_RADIUS = 0.06;
/** Of the cone's bottom corner radius the disc covers. */
const COVER = 0.8;
/** Just under the cone's bottom face, so it is not hidden in it. */
const BELOW = 0.002;
/** The jetpack's thrust colors (renderModels.config.json `thrustLight`, `lightOff`). */
const LIT = 0xffb35a;
const GLOW = 0xff7a1a;
const OFF = 0x15171a;

/** One disc per cone, off; `segments`: the cones' sides, so a disc has the cone's outline. */
export function renderShipLights_build(cones: RenderShipPlanShip['cones'], segments: number): THREE.Object3D[] {
  // A circle's corners start at +x in its plane; turned to face down they must sit where the cone's do (side 0 faces +z).
  const geometry = new THREE.CircleGeometry(DISC_RADIUS, segments, Math.PI / 2 + Math.PI / segments);
  const on = renderModel_material(LIT, { emissive: GLOW });
  const off = renderModel_material(OFF);
  const scale = (cones.baseRadius * COVER) / DISC_RADIUS;
  return cones.spots.map((spot, i) => {
    const disc = new THREE.Mesh(geometry, off);
    disc.name = `thrust ${i + 1}`;
    disc.position.set(spot.x, -BELOW, spot.z);
    disc.rotation.x = Math.PI / 2; // +z (out of the thruster) points down
    disc.scale.setScalar(scale);
    disc.userData.light = { key: 'firing', on, off };
    disc.userData.halo = renderHalo_create(GLOW, DISC_RADIUS);
    disc.userData.halo.visible = false;
    disc.userData.gas = 'shipGas';
    disc.userData.noShadowCast = true;
    disc.add(disc.userData.halo);
    return disc;
  });
}
