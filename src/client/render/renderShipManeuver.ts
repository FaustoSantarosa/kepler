// @file A generated ship's maneuvering devices, rules only: the one device's two tapered objects fitted to their place, and the vector of every device. No 3D.
//
// A device points straight out from its link: a low, wide base on the hull, then a longer, narrower nozzle centered on
// the base's outer end. Radii are corner radii of the objects' polygons, whose first side always faces down (-y).

/** One tapered extrusion's own numbers. */
export interface RenderShipManeuverNumbers {
  /** Corner radius of the end closer to the ship. */
  radius: number;
  height: number;
  segments: number;
  /** Radius of the end closer to the ship / radius of the outer end. */
  baseToTip: number;
}

/** One object after fitting. */
export interface RenderShipManeuverObject {
  baseRadius: number;
  tipRadius: number;
  height: number;
  segments: number;
}

/** The one device of a whole ship. */
export interface RenderShipManeuverDevice {
  base: RenderShipManeuverObject;
  nozzle: RenderShipManeuverObject;
  /** Widest sideways extent of the whole device, wherever along it that is: what fins keep clear of. */
  width: number;
  /** Tallest vertical extent, counted evenly about its axis. */
  tall: number;
}

/**
 * One device's place and direction in ship coordinates (+y = the ship's direction). The device blows along `direction`,
 * so it pushes the ship the opposite way.
 */
export interface RenderShipManeuverVector {
  /** The link it stands on, from 0. */
  link: number;
  /** Its place in the ring, from 0; the same place on every ring is in line. */
  place: number;
  /** The middle of the nozzle's outer end. */
  position: [number, number, number];
  /** Unit vector pointing straight away from the ship, perpendicular to +y. */
  direction: [number, number, number];
}

const MIN_SIZE = 0.005;
const MIN_SEGMENTS = 3;
const MAX_SEGMENTS = 8;
const MAX_RATIO = 10;

/** The device, shrunk (keeping each object's taper) until its widest ends fit `maxWidth` sideways and `maxTall` up and down. */
export function renderShipManeuver_fit(base: RenderShipManeuverNumbers, nozzle: RenderShipManeuverNumbers, maxWidth: number, maxTall: number): RenderShipManeuverDevice {
  const foot = renderShipManeuver_object(base, Infinity, maxWidth, maxTall);
  // Inside the circle that touches the sides of the base's outer end, whatever the two polygons are.
  const seat = foot.tipRadius * Math.cos(Math.PI / foot.segments);
  const mouth = renderShipManeuver_object(nozzle, seat, maxWidth, maxTall);
  const extents = [foot, mouth].map((o) => {
    const reach = renderShipManeuver_reach(o.segments);
    const widest = Math.max(o.baseRadius, o.tipRadius);
    return { width: 2 * widest * reach.side, tall: 2 * widest * reach.up };
  });
  return { base: foot, nozzle: mouth, width: Math.max(...extents.map((e) => e.width)), tall: Math.max(...extents.map((e) => e.tall)) };
}

/** Every device of one ring; `distance`: from the ship's axis to the device's foot. */
export function renderShipManeuver_vectors(link: number, ring: { angles: number[]; distance: number; y: number }, device: RenderShipManeuverDevice): RenderShipManeuverVector[] {
  const out = ring.distance + device.base.height + device.nozzle.height;
  return ring.angles.map((angle, place) => {
    const [x, z] = [Math.sin(angle), Math.cos(angle)];
    return { link, place, position: [x * out, ring.y, z * out], direction: [x, 0, z] };
  });
}

function renderShipManeuver_object(n: RenderShipManeuverNumbers, maxBase: number, maxWidth: number, maxTall: number): RenderShipManeuverObject {
  const segments = renderShipManeuver_clamp(Math.round(n.segments), MIN_SEGMENTS, MAX_SEGMENTS);
  const ratio = renderShipManeuver_clamp(n.baseToTip, 1 / MAX_RATIO, MAX_RATIO);
  const reach = renderShipManeuver_reach(segments);
  const widest = Math.min(maxWidth / 2 / reach.side, maxTall / 2 / reach.up);
  const baseRadius = Math.min(Math.max(MIN_SIZE, n.radius), maxBase, widest / Math.max(1, 1 / ratio));
  return { baseRadius, tipRadius: baseRadius / ratio, height: Math.max(MIN_SIZE, n.height), segments };
}

/** How far a polygon of corner radius 1 with a side facing down reaches from its middle, sideways and up or down. */
function renderShipManeuver_reach(segments: number): { side: number; up: number } {
  const corners = Array.from({ length: segments }, (_, i) => ((i + 0.5) * 2 * Math.PI) / segments);
  return { side: Math.max(...corners.map((a) => Math.abs(Math.sin(a)))), up: Math.max(...corners.map((a) => Math.abs(Math.cos(a)))) };
}

function renderShipManeuver_clamp(value: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, value));
}
