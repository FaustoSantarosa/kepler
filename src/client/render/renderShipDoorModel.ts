// @file The parametric ship with doors, drawn: swaps a built ship's solid links for walls in hinged pieces, adds the light column inside and moves it all by one number (0 closed … 1 open).
import * as THREE from 'three';
import { renderHalo_texture } from './renderHalo';
import { renderMaterialGroups_pick } from './renderMaterialGroups';
import type { RenderShipLightsOf } from './renderShip';
import { renderShip_PAINT } from './renderShip';
import type { RenderShipDoorLightLamp } from './renderShipDoorLight';
import type { RenderShipPlanRing, RenderShipPlanShip } from './renderShipPlan';
import type { RenderShipDoorConfig, RenderShipDoorPlan } from './renderShipDoor';
import { renderShipDoor_ease, renderShipDoor_ledges } from './renderShipDoor';
import { renderShipDoorShape_build } from './renderShipDoorShape';
import { renderShipReactorLight_NAME } from './renderShipReactorLight';
import { renderShipTankShape_NAMES, renderShipTankShape_count } from './renderShipTankShape';

const COLUMN_SIDES = 24;
/** How much thinner the column is when its light is out (it shakes as it jitters). */
const THIN = 0.35;

/** Puts the doors into `ship` (from renderShip_build). Returns what opens them: seconds since the start of the opening. */
export function renderShipDoorModel_add(ship: THREE.Group, plan: RenderShipPlanShip, doors: RenderShipDoorPlan, paintSeed: number, light: { hue: number; sat: number; light: number }, c: RenderShipDoorConfig): (seconds: number) => void {
  const hinged: { pivot: THREE.Group; link: number; angle: number }[] = [];
  const spot = (ship.userData.lights as RenderShipLightsOf).face(doors.links.map((l) => l.turn));
  plan.links.forEach((link, i) => {
    const part = ship.getObjectByName(`link ${i + 1}`) as THREE.Group;
    const door = doors.links[i];
    const old = new Map(part.children.map((child) => [child.name, child as THREE.Mesh]));
    const hull = old.get('hull') as THREE.Mesh;
    part.clear();
    // The link turns as a whole, so its door meets the crew's way in (+z).
    part.rotation.y = door.turn;
    const shapes = renderShipDoorShape_build(link, door.pieces.map((p) => p.sides), renderShipDoor_ledges(plan, i, c.wall), c.wall, (side) => renderMaterialGroups_pick(paintSeed, renderShip_PAINT.link + i, side));
    door.pieces.forEach((piece, k) => {
      const pivot = new THREE.Group();
      pivot.name = piece.hinge ? `door ${k}` : 'walls';
      // Hinges are given as the crew sees them, after the link's turn.
      const hinge = new THREE.Vector3(piece.hinge?.[0] ?? 0, 0, piece.hinge?.[1] ?? 0).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -door.turn);
      pivot.position.copy(hinge);
      part.add(pivot);
      const shape = shapes[k];
      if (shape) {
        const mesh = new THREE.Mesh(shape.translate(-hinge.x, link.y, -hinge.z), hull.material);
        mesh.name = 'hull';
        mesh.userData.groupNames = hull.userData.groupNames;
        pivot.add(mesh);
      }
      for (const [name, ring, carried] of [['maneuvering', link.maneuver, door.devicePieces], ['fins', link.fins, door.finPieces], ...Object.values(renderShipTankShape_NAMES).map((part) => [part, link.tanks, door.tankPieces] as const)] as const) {
        const model = old.get(name);
        if (ring && model) renderShipDoorModel_carry(pivot, name, model, ring, ring.angles.map((_, at) => at).filter((at) => carried[at] === k), hinge);
      }
      // The reactor's light goes with the wall, or the device on an edge, it stands by.
      const reactor = old.get(renderShipReactorLight_NAME);
      if (reactor && (spot.onEdge ? door.devicePieces[spot.place] === k : piece.sides.includes(spot.place))) {
        reactor.position.sub(hinge);
        pivot.add(reactor);
      }
      if (piece.hinge) hinged.push({ pivot, link: i, angle: piece.angle });
    });
  });

  const glow = renderShipDoorModel_light(ship, plan, doors, light, c);
  return (seconds) => {
    const open = doors.links.map((l) => (l.kind ? renderShipDoor_ease(l.ease, (seconds - l.start) / l.seconds) : 0));
    for (const { pivot, link, angle } of hinged) pivot.rotation.y = angle * open[link];
    glow(open.slice(0, doors.opening));
  };
}

/** The fins, devices or tanks one piece carries, still where they stood on the link. */
function renderShipDoorModel_carry(pivot: THREE.Group, name: string, model: THREE.Mesh, ring: RenderShipPlanRing, places: number[], hinge: THREE.Vector3): void {
  if (!places.length) return;
  const mesh = new THREE.InstancedMesh(model.geometry, model.material, places.length);
  mesh.name = name;
  mesh.userData = { ...model.userData };
  Object.assign(mesh, { visible: model.visible, frustumCulled: model.frustumCulled, raycast: model.raycast });
  places.map((at) => ring.angles[at]).forEach((angle, i) => {
    mesh.setMatrixAt(i, new THREE.Matrix4().makeRotationY(angle).setPosition(Math.sin(angle) * ring.distance - hinge.x, ring.y, Math.cos(angle) * ring.distance - hinge.z));
  });
  if (model.userData.places) {
    mesh.userData.places = places;
    renderShipTankShape_count(mesh, (place) => (model as THREE.InstancedMesh).instanceColor?.getX(place) ?? 0); // as lit as they were
  }
  pivot.add(mesh);
}

/** The column and its glow, and where the light that comes out of the door stands (renderShipDoorLight). Returns what sets them by how far each opening link is open. */
function renderShipDoorModel_light(ship: THREE.Group, plan: RenderShipPlanShip, doors: RenderShipDoorPlan, light: { hue: number; sat: number; light: number }, c: RenderShipDoorConfig): (open: number[]) => void {
  const { radius, from, to } = doors.column;
  const color = new THREE.Color().setHSL(light.hue / 360, light.sat / 100, light.light / 100);
  const group = new THREE.Group();
  group.name = 'light column';
  group.userData.part = true;
  ship.add(group);

  // No light falls on it: it is the light, nearly white with some of its color left.
  const shape = new THREE.CylinderGeometry(radius, radius, to - from, COLUMN_SIDES).translate(0, (from + to) / 2, 0);
  const column = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ color: color.clone().lerp(new THREE.Color(1, 1, 1), c.light.whiten), transparent: true, depthWrite: false }));
  column.renderOrder = 1; // after the hull and before its glow, leaving no depth: the glow is not cut by it
  column.name = 'column';
  Object.assign(column.userData, { noShadowCast: true, overlay: true });
  group.add(column);

  const last = plan.links[doors.opening - 1];
  const middle = (from + last.y + last.height) / 2;
  const tall = last.y + last.height - from;
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: renderHalo_texture(), color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.name = 'halo';
  halo.renderOrder = 2;
  halo.raycast = () => {};
  halo.userData.noBounds = true;
  halo.position.set(0, middle, radius);
  group.add(halo);

  const lamp: RenderShipDoorLightLamp = {
    color, y: middle, targetY: middle - tall * 0.35, share: 0, seen: 1, flicker: 1,
    glow: (seen) => {
      lamp.seen = seen;
      column.material.opacity = halo.material.opacity = seen * lamp.flicker;
      column.scale.x = column.scale.z = 1 - THIN * (1 - lamp.flicker);
      column.visible = halo.visible = lamp.share > 0 && seen > 0;
    },
  };
  ship.userData.doorLamp = lamp;
  return (open) => {
    const share = open.reduce((sum, o) => sum + o, 0) / open.length;
    column.visible = halo.visible = share > 0;
    halo.scale.set(1, 1, 1).multiplyScalar(Math.max(0.001, c.light.halo * (tall + radius * 2) * Math.min(1, share * 1.5)));
    lamp.share = share;
  };
}
