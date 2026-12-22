// @file The shape of a generated ship's maneuvering device: its base and its nozzle (renderShipManeuver) as one mesh, the base reaching in to the hull.
import type * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { RenderShipManeuverDevice } from './renderShipManeuver';
import { renderShipStack_build } from './renderShipStack';

/** How far the base goes into the hull, so no line of light shows at its foot. */
const SUNK = 0.01;

/**
 * Facing +z, z = 0 on the face's middle or on the edge, first side down. `slope`: how fast the hull falls away
 * sideways (0 on a face). `groups`: material group of the base and of the nozzle.
 */
export function renderShipManeuverShape_build(device: RenderShipManeuverDevice, slope: number, groups: [number, number]): THREE.BufferGeometry {
  const { base, nozzle } = device;
  // On an edge the hull falls away on both sides: the base goes straight in until its outermost corners meet it.
  const foot = base.baseRadius * slope + SUNK;
  const levels = [{ y: -foot, radius: base.baseRadius }, { y: 0, radius: base.baseRadius }, { y: base.height, radius: base.tipRadius }];
  const parts = [
    renderShipStack_build(levels, base.segments, () => 0),
    renderShipStack_build([{ y: 0, radius: nozzle.baseRadius }, { y: nozzle.height, radius: nozzle.tipRadius }], nozzle.segments, () => 0).translate(0, base.height, 0),
  ];
  const [first, second] = parts.map((p) => p.index?.count ?? p.attributes.position.count);
  const shape = mergeGeometries(parts).rotateX(Math.PI / 2);
  shape.clearGroups();
  // One group when both wear the same material: one draw call less.
  if (groups[0] === groups[1]) shape.addGroup(0, first + second, groups[0]);
  else {
    shape.addGroup(0, first, groups[0]);
    shape.addGroup(first, second, groups[1]);
  }
  return shape;
}
