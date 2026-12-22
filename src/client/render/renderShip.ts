// @file Draws a generated ship from its plan (renderShipPlan): meshes per part, faces painted with at most renderMaterialGroups_MAX materials.
//
// A link's vertical face and its chamfers are one face group and share one material, picked per face from the paint
// seed. Fins: renderShipFinShape. Maneuvering devices: renderShipManeuverShape.
import * as THREE from 'three';
import { renderMaterialGroups_MAX, renderMaterialGroups_pick } from './renderMaterialGroups';
import { renderModel_material, renderModel_smooth } from './renderModel';
import type shipConfig from './renderShip.config.json';
import { renderShipFinShape_build } from './renderShipFinShape';
import { renderShipFins_slope } from './renderShipFins';
import { renderShipLights_build } from './renderShipLights';
import { renderShipManeuverShape_build } from './renderShipManeuverShape';
import type { RenderShipPlanLink, RenderShipPlanRing, RenderShipPlanShip } from './renderShipPlan';
import type { RenderShipStackLevel } from './renderShipStack';
import { renderShipStack_build } from './renderShipStack';

/** The ranges a ship's numbers are drawn from (renderShip.config.json). */
export type RenderShipConfig = typeof shipConfig;

/** What the plan does not say: segments of the small shapes, the tip's kind, the paint. */
export interface RenderShipLook {
  paintSeed: number;
  /** One color per material group (degrees, %, %). */
  colors: { hue: number; sat: number; light: number }[];
  coneSegments: number;
  tipIsDome: boolean;
}

/** Part numbers for the paint seed; links count on from `link`, their fins from `fins`. */
const PAINT = { cones: 0, plate: 1, tip: 2, device: 3, nozzle: 4, link: 100, fins: 200 };
const DOME_LEVELS = 6;
/** Chamfers smaller than this are left out. */
const NO_CHAMFER = 1e-3;
const GROUP_NAMES = Array.from({ length: renderMaterialGroups_MAX }, (_, i) => `material ${i + 1}`);

/** A new ship: +y is its direction, the thrusters' cones stand on y = 0, a disc light under each (renderShipLights). */
export function renderShip_build(plan: RenderShipPlanShip, look: RenderShipLook): THREE.Group {
  const materials = GROUP_NAMES.map((_, i) => {
    const c = look.colors[i];
    return renderModel_material(new THREE.Color().setHSL(c.hue / 360, c.sat / 100, c.light / 100).getHex());
  });
  const ship = new THREE.Group();
  ship.name = 'ship';
  const renderShip_part = (name: string): THREE.Group => {
    const group = new THREE.Group();
    group.name = name;
    group.userData.part = true;
    ship.add(group);
    return group;
  };
  const renderShip_mesh = (parent: THREE.Group, name: string, geometry: THREE.BufferGeometry, y: number): void => {
    const mesh = new THREE.Mesh(geometry, materials);
    mesh.name = name;
    mesh.position.y = y;
    mesh.userData.groupNames = GROUP_NAMES;
    parent.add(mesh);
  };
  const renderShip_paint = (part: number, face = 0) => renderMaterialGroups_pick(look.paintSeed, part, face);

  const thrusters = renderShip_part('thrusters');
  const { cones, plate, tip } = plan;
  const cone = renderShipStack_build([{ y: 0, radius: cones.baseRadius }, { y: cones.height, radius: cones.topRadius }], look.coneSegments, () => 0);
  const coneMesh = new THREE.InstancedMesh(cone, materials[renderShip_paint(PAINT.cones)], cones.spots.length);
  coneMesh.name = 'cones';
  cones.spots.forEach((s, i) => coneMesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(s.x, 0, s.z)));
  thrusters.add(coneMesh, ...renderShipLights_build(cones, look.coneSegments));
  const plateGroup = renderShip_paint(PAINT.plate);
  const plateShape = plate.segments === 2
    ? renderShip_box(plate.radius * 2, plate.height, plate.width, plateGroup)
    : renderShipStack_build([{ y: 0, radius: plate.radius }, { y: plate.height, radius: plate.radius }], plate.segments, () => plateGroup);
  renderShip_mesh(thrusters, 'plate', plateShape, plate.y);

  // The same shape and paint on every ring: all its links have the same segments.
  const firstRing = plan.links[plan.maneuverLinks[0]];
  const deviceSlope = renderShipFins_slope({ segments: firstRing.segments, onEdges: firstRing.maneuver?.onEdges ?? false });
  const device = renderShipManeuverShape_build(plan.device, deviceSlope, [renderShip_paint(PAINT.device), renderShip_paint(PAINT.nozzle)]);
  plan.links.forEach((link, i) => {
    const part = renderShip_part(`link ${i + 1}`);
    renderShip_mesh(part, 'hull', renderShip_linkShape(link, (face) => renderShip_paint(PAINT.link + i, face)), link.y);
    if (link.maneuver) part.add(renderShip_ring('maneuvering', device, materials, link.maneuver));
    if (link.fins) part.add(renderShip_ring('fins', renderShipFinShape_build(link.fins.wings, link.fins.slope), materials[renderShip_paint(PAINT.fins + i)], link.fins));
  });

  const tipGroup = renderShip_paint(PAINT.tip);
  const tipShape = renderShipStack_build(renderShip_tipLevels(tip, look.tipIsDome), tip.segments, () => tipGroup);
  renderShip_mesh(renderShip_part('tip'), look.tipIsDome ? 'dome' : 'pyramid', tipShape, tip.y);
  return ship;
}

/** Copies of one shape (made facing +z, its foot at z = 0) standing around a link, pointing outward. */
function renderShip_ring(name: string, shape: THREE.BufferGeometry, material: THREE.Material | THREE.Material[], ring: RenderShipPlanRing): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(shape, material, ring.angles.length);
  mesh.name = name;
  ring.angles.forEach((angle, i) => {
    mesh.setMatrixAt(i, new THREE.Matrix4().makeRotationY(angle).setPosition(Math.sin(angle) * ring.distance, ring.y, Math.cos(angle) * ring.distance));
  });
  return mesh;
}

function renderShip_linkShape(link: RenderShipPlanLink, paint: (face: number) => number): THREE.BufferGeometry {
  const lean = Math.cos(Math.PI / link.segments); // cutting c off the faces moves the corners by c / lean
  const bottom = link.chamferBottom > NO_CHAMFER ? link.chamferBottom : 0;
  const top = link.chamferTop > NO_CHAMFER ? link.chamferTop : 0;
  const levels: RenderShipStackLevel[] = [{ y: bottom, radius: link.radius }, { y: link.height - top, radius: link.radius }];
  if (bottom) levels.unshift({ y: 0, radius: link.radius - bottom / lean });
  if (top) levels.push({ y: link.height, radius: link.radius - top / lean });
  return renderShipStack_build(levels, link.segments, paint);
}

function renderShip_tipLevels(tip: RenderShipPlanShip['tip'], dome: boolean): RenderShipStackLevel[] {
  const top = 1 - tip.cut; // share of the whole height that is left
  const count = dome ? DOME_LEVELS : 1;
  return Array.from({ length: count + 1 }, (_, i) => {
    // Dome levels at even angles, so they are closer where it curves over.
    const at = dome ? Math.sin((i / count) * Math.asin(top)) : (i / count) * top;
    return { y: at * tip.height, radius: tip.radius * (dome ? Math.sqrt(Math.max(0, 1 - at * at)) : 1 - at) };
  });
}

function renderShip_box(width: number, height: number, depth: number, group: number): THREE.BufferGeometry {
  const box = renderModel_smooth(new THREE.BoxGeometry(width, height, depth).translate(0, height / 2, 0));
  box.clearGroups();
  box.addGroup(0, box.index?.count ?? 0, group);
  return box;
}
