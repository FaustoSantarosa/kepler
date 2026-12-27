// @file Draws a robot's wheels or helix from its design (renderRobotLocomotion): plates with axles, a guard or a tank track, and one spinning mesh per propeller.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { renderModel_smooth } from './renderModel';
import type { RenderRobotLocomotionDesign } from './renderRobotLocomotion';
import { renderRobotLocomotion_outline, renderRobotLocomotion_WALL } from './renderRobotLocomotion';
import { renderRobotMotion_tag } from './renderRobotMotion';
import { renderRobotTrack_build } from './renderRobotTrack';

const SIDES = 12;

/** How far a track's treads stand out, × the wheels' radius. */
const TREAD = 0.06;

/** One unit, the end of its joint on 0. It moves by renderRobotMotion. `way`: only for the sideways helix, level and still. */
export function renderRobotPropeller_build(d: RenderRobotLocomotionDesign, plate: THREE.Material, propeller: THREE.Material, way?: readonly [number, number, number]): THREE.Group {
  const unit = new THREE.Group();
  const face = new THREE.Group();
  if (way) unit.rotation.y = Math.atan2(way[0], way[2]);
  else if (d.kind === 'helix') face.rotation.x = -Math.PI / 2; // out of the plate = up
  const fixed = new THREE.Mesh(renderRobotPropeller_fixed(d), plate);
  fixed.name = d.guard ? (d.kind === 'wheels' ? 'plate and track' : 'plate and guard') : d.ball ? 'ball and plate' : 'plate';
  face.add(fixed);
  const shape = renderRobotPropeller_one(d);
  // Out of each plate: a second one looks the other way.
  const sides = d.plates.map((at) => at + (at < 0 ? -1 : 1) * (d.lift + d.depth / 2));
  const spinners = sides.flatMap((w) => d.centers.map(([x, y]) => {
    const mesh = new THREE.Mesh(shape, propeller);
    mesh.position.set(x, y, w);
    face.add(mesh);
    return mesh;
  }));
  spinners.forEach((mesh, i) => (mesh.name = `propeller ${i + 1}${d.blades ? ` · ${d.blades} blades` : ''}`));
  let roll: ((distance: number) => void) | undefined;
  if (d.guard && d.kind === 'wheels') {
    const track = renderRobotTrack_build(renderRobotLocomotion_outline(d.centers, d.outer), sides, d.depth, 2 * TREAD * d.radius, d.radius, plate);
    track.mesh.name = 'treads';
    face.add(track.mesh);
    roll = track.roll;
  }
  unit.add(face);
  renderRobotMotion_tag(unit, { kind: way ? 'side' : d.kind, spinners, radius: d.radius, roll });
  return unit;
}

/** Plates (the footprint of the center pieces), the ball a helix tilts on (all the plate a single propeller needs), axles, guard with its arms or the track's band, and the bar between two plates. */
function renderRobotPropeller_fixed(d: RenderRobotLocomotionDesign): THREE.BufferGeometry {
  const wall = renderRobotLocomotion_WALL * d.radius;
  const track = d.kind === 'wheels';
  const all: THREE.BufferGeometry[] = [];
  if (d.ball) all.push(renderRobotPropeller_plain(new THREE.SphereGeometry(d.ball, 20, 14)));
  for (const at of d.plates) {
    const way = at < 0 ? -1 : 1;
    const renderRobotPropeller_span = (from: number, to: number): [number, number] => (way > 0 ? [at + from, at + to] : [at - to, at - from]);
    if (!d.ball || d.level > 1) all.push(renderRobotPropeller_slab(renderRobotLocomotion_outline(d.centers, d.center), null, at - d.plate / 2, at + d.plate / 2));
    if (d.guard) {
      const outer = track ? d.outer - TREAD * d.radius : d.outer;
      all.push(renderRobotPropeller_slab(renderRobotLocomotion_outline(d.centers, outer), renderRobotLocomotion_outline(d.centers, d.outer - wall), ...renderRobotPropeller_span(track ? d.lift : -d.plate / 2, d.lift + d.depth)));
      if (!track) all.push(...renderRobotPropeller_arms(d, wall));
    }
    for (const [x, y] of d.centers) all.push(renderRobotPropeller_disc(Math.min(d.radius * 0.12, d.center * 0.8), ...renderRobotPropeller_span(0, d.lift + d.depth / 2)).translate(x, y, 0));
  }
  if (d.plates.length > 1) all.push(renderRobotPropeller_disc(d.center, d.plates[0], d.plates[1]));
  return mergeGeometries(all);
}

/** Thin arms at the plate's height that hold a helix's guard: outward from each outer propeller, or three from a single one. */
function renderRobotPropeller_arms(d: RenderRobotLocomotionDesign, wall: number): THREE.BufferGeometry[] {
  const outer = d.centers.filter(([x, y]) => Math.abs(Math.hypot(x, y) + d.outer - d.reach) < 1e-6);
  const from = outer.length > 1 ? outer.map(([x, y]) => ({ x, y, angle: Math.atan2(y, x) })) : [0, 1, 2].map((i) => ({ x: 0, y: 0, angle: (i * 2 * Math.PI) / 3 }));
  const length = d.outer - wall / 2;
  return from.map(({ x, y, angle }) => renderRobotPropeller_plain(new THREE.BoxGeometry(length, wall, d.plate * 0.8)).translate(length / 2, 0, 0).rotateZ(angle).translate(x, y, 0));
}

/** One blade along +x, from inside the center piece to its tip. */
function renderRobotPropeller_blade(d: RenderRobotLocomotionDesign): THREE.BufferGeometry {
  const { tilt, root, tip, thick, end } = d.blade;
  const start = d.center * 0.8;
  const box = new THREE.BoxGeometry(end - start, 1, thick);
  const at = box.getAttribute('position');
  for (let i = 0; i < at.count; i++) at.setY(i, at.getY(i) * (at.getX(i) > 0 ? tip : root));
  return renderRobotPropeller_plain(box).rotateX(THREE.MathUtils.degToRad(tilt)).translate((start + end) / 2, 0, 0);
}

function renderRobotPropeller_one(d: RenderRobotLocomotionDesign): THREE.BufferGeometry {
  const wall = renderRobotLocomotion_WALL * d.radius;
  const half = d.depth / 2;
  const all = [renderRobotPropeller_disc(d.center, -half, half)];
  for (let i = 0; i < d.blades; i++) all.push(renderRobotPropeller_blade(d).rotateZ((i * 2 * Math.PI) / d.blades));
  if (d.ring) all.push(renderRobotPropeller_slab(renderRobotLocomotion_outline([[0, 0]], d.radius), renderRobotLocomotion_outline([[0, 0]], d.radius - wall), -half, half));
  return mergeGeometries(all);
}

/** A flat outline from height `from` to `to` along +z. */
export function renderRobotPropeller_slab(outline: [number, number][], hole: [number, number][] | null, from: number, to: number): THREE.BufferGeometry {
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  if (hole) shape.holes.push(new THREE.Path(hole.map(([x, y]) => new THREE.Vector2(x, y))));
  return renderRobotPropeller_plain(new THREE.ExtrudeGeometry(shape, { depth: to - from, bevelEnabled: false })).translate(0, 0, from);
}

function renderRobotPropeller_disc(radius: number, from: number, to: number): THREE.BufferGeometry {
  return renderRobotPropeller_plain(new THREE.CylinderGeometry(radius, radius, to - from, SIDES)).rotateX(Math.PI / 2).translate(0, 0, (from + to) / 2);
}

function renderRobotPropeller_plain(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  geometry.clearGroups();
  return renderModel_smooth(geometry);
}
