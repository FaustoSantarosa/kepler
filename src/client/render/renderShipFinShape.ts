// @file The shape of a generated ship's fin: one mesh of all its wings (renderShipFins), each reaching down to the hull.
import * as THREE from 'three';
import { renderModel_smooth } from './renderModel';
import type { RenderShipFinsWing } from './renderShipFins';

type Point = [number, number, number];
/** How far wings go into the hull, so no line of light shows at their foot. */
const SUNK = 0.01;

/** Facing +z, z = 0 on the face's middle or on the edge; `slope`: how fast the hull falls away sideways. */
export function renderShipFinShape_build(wings: RenderShipFinsWing[], slope: number): THREE.BufferGeometry {
  const points: number[] = [];
  for (const wing of wings) {
    const triangles = renderShipFinShape_wing(wing, slope);
    points.push(...triangles.flat(2));
    // Mirrored point by point (and turned right side out again), so both wings of a pair are exactly alike.
    if (wing.x > 0) points.push(...triangles.flatMap(([a, b, c]) => [a, c, b]).flatMap(([x, y, z]) => [-x, y, z]));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  return renderModel_smooth(geometry);
}

/** Three outlines of four corners (foot in the hull, base, outer end), joined by walls and closed at both ends. */
function renderShipFinShape_wing(wing: RenderShipFinsWing, slope: number): Point[][] {
  const { outerTop, outerBottom } = wing;
  const axis = -wing.x * slope; // the hull at the wing's middle
  const half = wing.height / 2;
  const renderShipFinShape_outline = (corner: (side: number, top: boolean) => Point): Point[] => [corner(-1, false), corner(1, false), corner(1, true), corner(-1, true)];
  const renderShipFinShape_baseX = (side: number, top: boolean) => wing.x + (side * (top ? wing.topThickness : wing.bottomThickness)) / 2;
  // The base is level at the axis; from there each corner goes straight in until it meets its own spot of the hull
  // (or stays, where the hull is already higher).
  const foot = renderShipFinShape_outline((side, top) => {
    const x = renderShipFinShape_baseX(side, top);
    return [x, top ? half : -half, Math.min(axis, -Math.abs(x) * slope) - SUNK];
  });
  const base = renderShipFinShape_outline((side, top) => [renderShipFinShape_baseX(side, top), top ? half : -half, axis]);
  const outer = renderShipFinShape_outline((side, top) => {
    const end = top ? outerTop : outerBottom;
    return [wing.x + (side * end.thickness) / 2, end.y, axis + end.z];
  });
  const triangles: Point[][] = [[outer[0], outer[1], outer[2]], [outer[0], outer[2], outer[3]], [foot[0], foot[2], foot[1]], [foot[0], foot[3], foot[2]]];
  for (const [low, high] of [[foot, base], [base, outer]]) {
    for (let i = 0; i < 4; i++) {
      const next = (i + 1) % 4;
      triangles.push([low[i], low[next], high[next]], [low[i], high[next], high[i]]);
    }
  }
  return triangles;
}
