// @file Draws the battery's yellow lights on one side of a ship's tip (renderShipTip), regular polygons of 3 to 8 sides, each on a short prism of the same sides, as many lit as there is charge.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { renderCharging_glow } from './renderCharging';
import { renderGlow_build, renderGlow_CORNERS } from './renderGlow';
import { renderLightColors_MEANING } from './renderLightColors';
import { renderModel_material } from './renderModel';
import { renderSeeThrough_add } from './renderSeeThrough';
import type { RenderShipPlanShip } from './renderShipPlan';
import type { RenderShipTipNumbers } from './renderShipTip';
import { renderShipTip_lights } from './renderShipTip';

/** A light's prism: how much wider than it and how high, × its radius; the lit disc's thickness on it. */
const MOUNT = { wide: 1.2, high: 0.55, disc: 0.12 };
const POWER = renderSeeThrough_add(new THREE.MeshBasicMaterial({ color: renderLightColors_MEANING.power.color }));
/** As a robot's dead lights. */
const DARK = 0x0d0f12;

/** The lights as a part of the ship, their place 0 at the tip's foot; `mounts`: the prisms' material. On the side facing +z; its userData.show(share, big) sets how many are lit, and whether with the big halos of charging (renderCharging). */
export function renderShipTipLights_build(tip: RenderShipPlanShip['tip'], dome: boolean, numbers: RenderShipTipNumbers, mounts: THREE.Material): THREE.Group {
  const { radius, line: order } = renderShipTip_lights(tip, dome, numbers);
  const group = new THREE.Group();
  group.name = 'lights';
  group.userData.part = true;
  const up = new THREE.Vector3(0, 1, 0);
  const renderShipTipLights_at = (geometry: THREE.BufferGeometry, { at, normal }: (typeof order)[number], out: number) => {
    const way = new THREE.Vector3(...normal);
    return geometry.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at).addScaledVector(way, out), new THREE.Quaternion().setFromUnitVectors(up, way), new THREE.Vector3(1, 1, 1)));
  };
  // A corner toward the nose.
  const renderShipTipLights_prism = (wide: number, tall: number) => new THREE.CylinderGeometry(wide, wide, tall, numbers.sides).rotateY(Math.PI);
  let renderShipTipLights_battery = (_share: number, _big = false): void => undefined;
  if (order.length > 0) {
    const high = MOUNT.high * radius;
    const stands = new THREE.Mesh(mergeGeometries(order.map((spot) => renderShipTipLights_at(renderShipTipLights_prism(radius * MOUNT.wide, high * 2), spot, 0))), mounts);
    stands.name = 'light mounts';
    const discs = mergeGeometries(order.map((spot) => renderShipTipLights_at(renderShipTipLights_prism(radius, MOUNT.disc * radius), spot, high)));
    const each = discs.getIndex()!.count / order.length;
    const lit = new THREE.Mesh(discs, POWER);
    const dark = new THREE.Mesh(discs.clone(), renderModel_material(DARK));
    const spots = order.map(({ at, normal }) => ({ at: new THREE.Vector3(...at).addScaledVector(new THREE.Vector3(...normal), high * 1.4), radius }));
    const glow = renderGlow_build(spots.map((spot) => ({ ...spot, color: renderLightColors_MEANING.power.glow })));
    const charging = renderCharging_glow(spots, 'ship');
    lit.name = 'battery lights';
    dark.name = 'battery lights off';
    lit.userData.noShadowCast = dark.userData.noShadowCast = true;
    group.add(stands, lit, dark, glow, charging);
    renderShipTipLights_battery = (share, big = false) => {
      charging.visible = big;
      // Rounded down: half of them lit is always enough for a warp.
      const on = Math.max(big ? 1 : 0, Math.floor(Math.min(1, Math.max(0, share)) * numbers.count + 1e-6));
      charging.geometry.setDrawRange(0, on * renderGlow_CORNERS);
      lit.geometry.setDrawRange(0, on * each);
      dark.geometry.setDrawRange(on * each, Infinity);
      glow.geometry.setDrawRange(0, on * renderGlow_CORNERS);
      lit.visible = glow.visible = on > 0;
      dark.visible = on < order.length;
    };
  }
  renderShipTipLights_battery(1);
  group.userData.show = renderShipTipLights_battery;
  return group;
}
