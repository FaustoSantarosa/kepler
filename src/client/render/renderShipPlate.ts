// @file The plate over a ship's thrusters as a place to stand: its radius, the height of its top face and where the hull's wall starts, in world units. Every ship in the game carries it (userData.plate), so whoever boards or leaves any ship is drawn on the real plate.
import type { RenderShipPlanShip } from './renderShipPlan';

/** Sizes in world units, from the ship's axis and its foot (y = 0). */
export interface RenderShipPlatePlate {
  /** To its corners. */
  radius: number;
  /** Side 0 faces the door (+z). 2 = a rectangle `width` deep there, as long as its diameter. */
  segments: number;
  width: number;
  /** Height of its top face: the floor of the way in. */
  top: number;
  /** The hull's wall at the door. */
  hull: number;
}

/** `scale`: how much larger the ship is drawn than its plan. `turn`: the lowest link's turn about the axis (its doors, renderShipDoor). */
export function renderShipPlate_of(plan: RenderShipPlanShip, scale: number, turn = 0): RenderShipPlatePlate {
  const { plate, links } = plan;
  return {
    radius: plate.radius * scale, segments: plate.segments, width: plate.width * scale, top: (plate.y + plate.height) * scale,
    hull: renderShipPlate_polygon(links[0].radius, links[0].segments, turn) * scale,
  };
}

/** How far the plate reaches `angle` radians to the side of the door. */
export function renderShipPlate_reach(plate: RenderShipPlatePlate, angle = 0): number {
  if (plate.segments > 2) return renderShipPlate_polygon(plate.radius, plate.segments, angle);
  return Math.min(plate.radius / Math.max(1e-6, Math.abs(Math.sin(angle))), plate.width / 2 / Math.max(1e-6, Math.abs(Math.cos(angle))));
}

/** The outermost of plate and hull at the door: where one steps off, or grabs hold. */
export function renderShipPlate_edge(plate: RenderShipPlatePlate): number {
  return Math.max(plate.hull, renderShipPlate_reach(plate));
}

/** From the middle of a regular polygon (side 0 faces angle 0) to its outline. */
function renderShipPlate_polygon(radius: number, segments: number, angle: number): number {
  const side = (2 * Math.PI) / segments;
  const off = angle - Math.round(angle / side) * side; // from the middle of the nearest side
  return (radius * Math.cos(side / 2)) / Math.cos(off);
}
