// @file How many thruster cones fit under a ship's plate and where: rings following the polygon or a honeycomb, whichever holds more.
//
// A cone counts as a circle of its widest radius (top or base), so both ends stay inside the plate's footprint. All
// polygons of a ship have a face, not a corner, toward the front (+z).

export interface RenderShipConesSpot {
  x: number;
  z: number;
}

export interface RenderShipConesLayout {
  kind: 'row' | 'rings' | 'honeycomb';
  spots: RenderShipConesSpot[];
}

const EPSILON = 1e-6;

/** Cones of `radius`, `gap` apart, under a plate of corner radius `plateRadius`; 2 segments = one row along x. */
export function renderShipCones_fit(plateRadius: number, segments: number, radius: number, gap: number): RenderShipConesLayout {
  const step = 2 * radius + gap;
  if (segments === 2) {
    const count = Math.max(1, Math.floor((2 * (plateRadius - radius)) / step + EPSILON) + 1);
    return { kind: 'row', spots: Array.from({ length: count }, (_, i) => ({ x: (i - (count - 1) / 2) * step, z: 0 })) };
  }
  const inner = plateRadius * Math.cos(Math.PI / segments) - radius; // how far a cone's center may go toward a side
  const rings = renderShipCones_rings(inner, segments, step);
  const honeycomb = renderShipCones_honeycomb(inner, segments, step);
  return honeycomb.length > rings.length ? { kind: 'honeycomb', spots: honeycomb } : { kind: 'rings', spots: rings };
}

/** From the outside in: each ring has a cone on every corner and as many between as fit; a last one in the center. */
function renderShipCones_rings(inner: number, segments: number, step: number): RenderShipConesSpot[] {
  const spots: RenderShipConesSpot[] = [];
  const turn = (2 * Math.PI) / segments;
  let last = Infinity; // the innermost ring's distance from the center
  for (let apothem = inner; apothem > EPSILON; apothem -= step) {
    const perSide = Math.floor((2 * apothem * Math.tan(turn / 2)) / step + EPSILON);
    if (perSide < 1) break;
    last = apothem;
    const corner = apothem / Math.cos(turn / 2);
    for (let side = 0; side < segments; side++) {
      const [a, b] = [(side - 0.5) * turn, (side + 0.5) * turn];
      for (let i = 0; i < perSide; i++) {
        const t = i / perSide;
        spots.push({ x: corner * (Math.sin(a) * (1 - t) + Math.sin(b) * t), z: corner * (Math.cos(a) * (1 - t) + Math.cos(b) * t) });
      }
    }
  }
  if (last + EPSILON >= step) spots.push({ x: 0, z: 0 });
  return spots;
}

/** The fullest honeycomb centered on a cone or on the gap between three, in two directions. */
function renderShipCones_honeycomb(inner: number, segments: number, step: number): RenderShipConesSpot[] {
  let best: RenderShipConesSpot[] = [];
  const reach = Math.ceil((2 * inner) / Math.cos(Math.PI / segments) / step) + 2;
  for (const shift of [0, 1 / 3]) {
    for (const turned of [false, true]) {
      const spots: RenderShipConesSpot[] = [];
      for (let i = -reach; i <= reach; i++) {
        for (let j = -reach; j <= reach; j++) {
          const u = (i + shift + (j + shift) / 2) * step;
          const v = ((j + shift) * step * Math.sqrt(3)) / 2;
          const spot = turned ? { x: v, z: u } : { x: u, z: v };
          if (renderShipCones_inside(spot, inner, segments)) spots.push(spot);
        }
      }
      if (spots.length > best.length) best = spots;
    }
  }
  return best;
}

function renderShipCones_inside(spot: RenderShipConesSpot, inner: number, segments: number): boolean {
  for (let side = 0; side < segments; side++) {
    const a = (side * 2 * Math.PI) / segments;
    if (spot.x * Math.sin(a) + spot.z * Math.cos(a) > inner + EPSILON) return false;
  }
  return true;
}
