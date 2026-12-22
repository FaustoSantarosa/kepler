// @file A closed solid of regular polygons over each other: the shape behind a generated ship's cones, plate, links, tip and maneuvering devices.
import * as THREE from 'three';
import { renderMaterialGroups_MAX } from './renderMaterialGroups';
import { renderModel_smooth } from './renderModel';

/** One level of a stack of polygons: its height and corner radius (0 = a point). */
export interface RenderShipStackLevel {
  y: number;
  radius: number;
}

/** A closed solid of polygons over each other; `paint` gives each side's material group, side `segments` = both flat ends. */
export function renderShipStack_build(levels: RenderShipStackLevel[], segments: number, paint: (side: number) => number): THREE.BufferGeometry {
  const byGroup: number[][] = Array.from({ length: renderMaterialGroups_MAX }, () => []);
  const renderShipStack_corner = (level: RenderShipStackLevel, i: number): number[] => {
    const a = ((i - 0.5) * 2 * Math.PI) / segments; // side 0 faces +z
    return [Math.sin(a) * level.radius, level.y, Math.cos(a) * level.radius];
  };
  const [low, high] = [levels[0], levels[levels.length - 1]];
  const ends = byGroup[paint(segments)];
  for (let i = 0; i < segments; i++) {
    const side = byGroup[paint(i)];
    for (let k = 0; k + 1 < levels.length; k++) {
      const [a, b] = [renderShipStack_corner(levels[k], i), renderShipStack_corner(levels[k], i + 1)];
      const [c, d] = [renderShipStack_corner(levels[k + 1], i + 1), renderShipStack_corner(levels[k + 1], i)];
      side.push(...a, ...b, ...c);
      if (levels[k + 1].radius > 1e-4) side.push(...a, ...c, ...d);
    }
    ends.push(0, low.y, 0, ...renderShipStack_corner(low, i + 1), ...renderShipStack_corner(low, i));
    if (high.radius > 1e-4) ends.push(0, high.y, 0, ...renderShipStack_corner(high, i), ...renderShipStack_corner(high, i + 1));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(byGroup.flat(), 3));
  let start = 0;
  byGroup.forEach((points, group) => {
    if (points.length) geometry.addGroup(start, points.length / 3, group);
    start += points.length / 3;
  });
  return renderModel_smooth(geometry);
}
