// @file Draws a generated ship from its plan (renderShipPlan): meshes per part, faces painted with at most renderMaterialGroups_MAX materials.
//
// A link's vertical face and its chamfers are one face group and share one material, picked per face from the paint
// seed. Fins: renderShipFinShape. Oxygen tanks: renderShipTankShape. Maneuvering devices: renderShipManeuverShape.
import * as THREE from 'three';
import { renderMaterialGroups_MAX, renderMaterialGroups_pick } from './renderMaterialGroups';
import { renderModel_material, renderModel_smooth } from './renderModel';
import type shipConfig from './renderShip.config.json';
import { renderShipFinShape_build } from './renderShipFinShape';
import { renderShipFins_slope } from './renderShipFins';
import { renderShipLights_build } from './renderShipLights';
import { renderShipManeuverShape_build } from './renderShipManeuverShape';
import type { RenderShipPlanLink, RenderShipPlanRing, RenderShipPlanShip } from './renderShipPlan';
import type { RenderShipReactorNumbers, RenderShipReactorSpot } from './renderShipReactor';
import { renderShipReactor_front, renderShipReactor_make } from './renderShipReactor';
import { renderShipReactorLight_build, renderShipReactorLight_stand } from './renderShipReactorLight';
import type { RenderShipStackLevel } from './renderShipStack';
import { renderShipStack_build } from './renderShipStack';
import type { RenderShipTipNumbers } from './renderShipTip';
import { renderShipTankShape_build, renderShipTankShape_show } from './renderShipTankShape';
import { renderShipTanksCount_of } from './renderShipTanksCount';
import type { RenderShipTanksLights } from './renderShipTanks';
import { renderShipTip_facing, renderShipTip_levels } from './renderShipTip';
import { renderShipTipLights_build } from './renderShipTipLights';

/** The ranges a ship's numbers are drawn from (renderShip.config.json). */
export type RenderShipConfig = typeof shipConfig;

/** What the plan does not say: segments of the small shapes, the tip's kind, the paint. */
export interface RenderShipLook {
  paintSeed: number;
  /** One color per material group (degrees, %, %). */
  colors: { hue: number; sat: number; light: number }[];
  coneSegments: number;
  tipIsDome: boolean;
  /** The battery's lights on the tip, and the reactor's on the column. */
  lights: RenderShipTipNumbers;
  reactor: RenderShipReactorNumbers;
  /** The oxygen tanks'. */
  tankLights: RenderShipTanksLights;
}

/** What a ship's lights show (its userData.lights); by default all of it (labs, the waiting room). The yellow ones on the tip are the negative energy systems': dark when broken, or with an empty battery. */
export interface RenderShipLightsOf {
  show(battery: number, reactor: boolean, oxygen: number, negativeEnergy: boolean): void;
  /** The yellow ones while the ship charges a robot: `on` as many lit as it has battery (one at least), with big halos, else all dark (renderCharging). show() ends it. */
  flash(on: boolean): void;
  /** Puts both on the side closest to the front, with the links turned by `turns` (none by default). Returns the reactor light's spot. */
  face(turns?: readonly number[]): RenderShipReactorSpot;
}

/** Part numbers for the paint seed; links count on from `link`, their fins from `fins`, tanks from `tanks`. */
export const renderShip_PAINT = { cones: 0, plate: 1, tip: 2, device: 3, nozzle: 4, link: 100, fins: 200, tanks: 300 };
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
  const coneMesh = new THREE.InstancedMesh(cone, materials[renderShip_paint(renderShip_PAINT.cones)], cones.spots.length);
  coneMesh.name = 'cones';
  cones.spots.forEach((s, i) => coneMesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(s.x, 0, s.z)));
  thrusters.add(coneMesh, ...renderShipLights_build(cones, look.coneSegments));
  const plateGroup = renderShip_paint(renderShip_PAINT.plate);
  const plateShape = plate.segments === 2
    ? renderShip_box(plate.radius * 2, plate.height, plate.width, plateGroup)
    : renderShipStack_build([{ y: 0, radius: plate.radius }, { y: plate.height, radius: plate.radius }], plate.segments, () => plateGroup);
  renderShip_mesh(thrusters, 'plate', plateShape, plate.y);

  // The same shape and paint on every ring: all its links have the same segments.
  const firstRing = plan.links[plan.maneuverLinks[0]];
  const deviceSlope = renderShipFins_slope({ segments: firstRing.segments, onEdges: firstRing.maneuver?.onEdges ?? false });
  const device = renderShipManeuverShape_build(plan.device, deviceSlope, [renderShip_paint(renderShip_PAINT.device), renderShip_paint(renderShip_PAINT.nozzle)]);
  plan.links.forEach((link, i) => {
    const part = renderShip_part(`link ${i + 1}`);
    renderShip_mesh(part, 'hull', renderShip_linkShape(link, (face) => renderShip_paint(renderShip_PAINT.link + i, face)), link.y);
    if (link.maneuver) part.add(renderShip_ring('maneuvering', device, materials, link.maneuver));
    if (link.fins) part.add(renderShip_ring('fins', renderShipFinShape_build(link.fins.wings, link.fins.slope), materials[renderShip_paint(renderShip_PAINT.fins + i)], link.fins));
    if (link.tanks) part.add(...renderShipTankShape_build(link.tanks, look.tankLights, materials[renderShip_paint(renderShip_PAINT.tanks + i)], renderShip_places(link.tanks), i));
  });

  const tipGroup = renderShip_paint(renderShip_PAINT.tip);
  const tipShape = renderShipStack_build(renderShipTip_levels(tip, look.tipIsDome), tip.segments, () => tipGroup);
  renderShip_mesh(renderShip_part('tip'), look.tipIsDome ? 'dome' : 'pyramid', tipShape, tip.y);
  const lights = renderShipTipLights_build(tip, look.tipIsDome, look.lights, materials[renderShip_paint(renderShip_PAINT.device)]);
  lights.position.y = tip.y;
  ship.add(lights);

  const reactor = renderShipReactor_make(plan, look.reactor);
  const reactorLight = renderShipReactorLight_build(reactor, materials[renderShip_paint(renderShip_PAINT.device)]);
  ship.getObjectByName(`link ${reactor.spots[0].link + 1}`)?.add(reactorLight);
  const cyan = renderShipTanksCount_of(plan.links);
  let breathes = cyan;
  let charge = 1;
  const all: RenderShipLightsOf = {
    show: (battery, works, oxygen, negativeEnergy) => {
      lights.userData.show((charge = negativeEnergy ? battery : 0));
      reactorLight.userData.show(works);
      const lit = Math.ceil(oxygen * cyan - 1e-6);
      if (lit !== breathes) renderShipTankShape_show(ship, (breathes = lit) / cyan);
    },
    flash: (on) => lights.userData.show(on ? charge : 0, on),
    face: (turns) => {
      const turn = turns?.[reactor.spots[0].link] ?? 0;
      const spot = renderShipReactor_front(reactor.spots, turn);
      renderShipReactorLight_stand(reactorLight, spot, reactor.y);
      lights.rotation.y = renderShipTip_facing(tip.segments, spot.angle + turn);
      return spot;
    },
  };
  all.show(1, true, 1, true);
  all.face();
  ship.userData.lights = all;
  return ship;
}

/** Copies of one shape (made facing +z, its foot at z = 0) standing around a link, pointing outward. */
function renderShip_ring(name: string, shape: THREE.BufferGeometry, material: THREE.Material | THREE.Material[], ring: RenderShipPlanRing): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(shape, material, ring.angles.length);
  mesh.name = name;
  renderShip_places(ring).forEach((place, i) => mesh.setMatrixAt(i, place));
  return mesh;
}

function renderShip_places(ring: RenderShipPlanRing): THREE.Matrix4[] {
  return ring.angles.map((angle) => new THREE.Matrix4().makeRotationY(angle).setPosition(Math.sin(angle) * ring.distance, ring.y, Math.cos(angle) * ring.distance));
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

function renderShip_box(width: number, height: number, depth: number, group: number): THREE.BufferGeometry {
  const box = renderModel_smooth(new THREE.BoxGeometry(width, height, depth).translate(0, height / 2, 0));
  box.clearGroups();
  box.addGroup(0, box.index?.count ?? 0, group);
  return box;
}
