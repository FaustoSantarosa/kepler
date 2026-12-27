// @file The shape of a parametric ship's link as walls instead of a solid: outside, chamfers, inside and ledges, cut into the door's pieces along the link's edges.
//
// The whole ring is smoothed first and cut afterwards, so a closed door shades like one hull; only the cut faces are flat.
import * as THREE from 'three';
import { renderMaterialGroups_MAX } from './renderMaterialGroups';
import { renderModel_smooth } from './renderModel';
import type { RenderShipPlanLink } from './renderShipPlan';

const NO_CHAMFER = 1e-3;
/** Height of the ledges that close the step to a narrower neighbor. */
const LEDGE = 0.03;

/**
 * One geometry per piece (runs of sides; an empty one gives null), in the link's frame with its foot at y = 0.
 * `holes`: corner radii of the openings at the bottom and top. `paint`: material group of a side; side `segments` = inside, ledges and cuts.
 */
export function renderShipDoorShape_build(link: RenderShipPlanLink, pieces: number[][], holes: [number, number], wall: number, paint: (side: number) => number): (THREE.BufferGeometry | null)[] {
  const { segments, height, radius } = link;
  const lean = Math.cos(Math.PI / segments);
  const bottom = link.chamferBottom > NO_CHAMFER ? link.chamferBottom : 0;
  const top = link.chamferTop > NO_CHAMFER ? link.chamferTop : 0;
  const inner = radius - Math.max(bottom, top) / lean - wall / lean;
  const ledge = Math.min(LEDGE, height / 4);
  // The wall cut through, as (corner radius, y), around it: up the outside, in over the top, down the inside.
  const outside: [number, number][] = [[radius, bottom], [radius, height - top]];
  if (bottom) outside.unshift([radius - bottom / lean, 0]);
  if (top) outside.push([radius - top / lean, height]);
  const outline = [...outside, [Math.min(holes[1], inner), height], [Math.min(holes[1], inner), height - ledge], [inner, height - ledge], [inner, ledge], [Math.min(holes[0], inner), ledge], [Math.min(holes[0], inner), 0]] as [number, number][];
  const profile = outline.filter(([r, y], i) => {
    const [r2, y2] = outline[(i + 1) % outline.length];
    return Math.hypot(r - r2, y - y2) > 1e-5;
  });
  const renderShipDoorShape_corner = ([r, y]: [number, number], i: number): number[] => {
    const a = ((i - 0.5) * 2 * Math.PI) / segments; // side 0 faces +z, as in renderShipStack
    return [Math.sin(a) * r, y, Math.cos(a) * r];
  };

  const points: number[] = [];
  /** Per triangle: its side and material group. */
  const tags: { side: number; group: number }[] = [];
  for (let side = 0; side < segments; side++) {
    profile.forEach((p, k) => {
      const q = profile[(k + 1) % profile.length];
      const group = paint(k < outside.length - 1 ? side : segments);
      const [a, b, c, d] = [renderShipDoorShape_corner(p, side), renderShipDoorShape_corner(p, side + 1), renderShipDoorShape_corner(q, side + 1), renderShipDoorShape_corner(q, side)];
      points.push(...a, ...b, ...c, ...a, ...c, ...d);
      tags.push({ side, group }, { side, group });
    });
  }
  const ring = new THREE.BufferGeometry();
  ring.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  const smooth = renderModel_smooth(ring).toNonIndexed(); // welding keeps the triangles' order

  const cut = THREE.ShapeUtils.triangulateShape(profile.map(([r, y]) => new THREE.Vector2(r, y)), []);
  return pieces.map((sides) => {
    if (!sides.length) return null;
    const byGroup = Array.from({ length: renderMaterialGroups_MAX }, () => ({ position: [] as number[], normal: [] as number[] }));
    tags.forEach(({ side, group }, t) => {
      if (!sides.includes(side)) return;
      byGroup[group].position.push(...smooth.attributes.position.array.slice(t * 9, t * 9 + 9));
      byGroup[group].normal.push(...smooth.attributes.normal.array.slice(t * 9, t * 9 + 9));
    });
    const ends = byGroup[paint(segments)];
    const renderShipDoorShape_cut = (corner: number, way: number): void => {
      const a = ((corner - 0.5) * 2 * Math.PI) / segments;
      for (const [i, j, k] of cut) {
        for (const at of way < 0 ? [i, j, k] : [i, k, j]) {
          ends.position.push(...renderShipDoorShape_corner(profile[at], corner));
          ends.normal.push(way * Math.cos(a), 0, -way * Math.sin(a));
        }
      }
    };
    for (const side of sides) {
      if (!sides.includes((side + segments - 1) % segments)) renderShipDoorShape_cut(side, -1);
      if (!sides.includes((side + 1) % segments)) renderShipDoorShape_cut(side + 1, 1);
    }
    const piece = new THREE.BufferGeometry();
    piece.setAttribute('position', new THREE.Float32BufferAttribute(byGroup.flatMap((g) => g.position), 3));
    piece.setAttribute('normal', new THREE.Float32BufferAttribute(byGroup.flatMap((g) => g.normal), 3));
    let start = 0;
    byGroup.forEach((g, group) => {
      const count = g.position.length / 3;
      if (count) piece.addGroup(start, count, group);
      start += count;
    });
    return piece;
  });
}
