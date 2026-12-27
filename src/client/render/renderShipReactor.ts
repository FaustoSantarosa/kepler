// @file A generated ship's reactor light, rules only: the roomiest spot on the whole column (a free face, a face between fins or tanks on its edges, or over a maneuvering device) and one flat light on its base fitted to it. No 3D.
//
// Its shape: renderShipReactorOutline. Over a device it is as close to it as it can without touching it; on a free face
// it is in the middle. Of equal spots round its link it takes the one closest to the ship's front.
import type { RenderShipPlanLink, RenderShipPlanShip } from './renderShipPlan';
import type { RenderShipReactorOutlineNumbers, RenderShipReactorOutlinePart, RenderShipReactorOutlinePoint } from './renderShipReactorOutline';
import { renderShipReactorOutline_make, renderShipReactorOutline_offset, renderShipReactorOutline_parts, renderShipReactorOutline_shape, renderShipReactorOutline_span } from './renderShipReactorOutline';

/** A ship's own numbers for its reactor light. */
export interface RenderShipReactorNumbers extends RenderShipReactorOutlineNumbers {
  /** The base's size, × what fits. */
  size: number;
  /** How far the base goes out round the light on every side, × the light's shorter half. */
  border: number;
  /** The base's height out of the hull, and how far the light stands out of the base. */
  height: number;
  rise: number;
}

/** Somewhere the light may stand. */
export interface RenderShipReactorSpot {
  /** The link, from 0. */
  link: number;
  /** Over a device on an edge: its place in the maneuvering ring. Else the face, from 0. */
  onEdge: boolean;
  place: number;
  /** About the ship's axis, and how far from it. */
  angle: number;
  distance: number;
  /** The free room: its lower edge in the ship, its width and height. */
  low: number;
  wide: number;
  tall: number;
  overDevice: boolean;
}

export interface RenderShipReactorLight {
  /** Equal spots of one link, any of which it fits. */
  spots: RenderShipReactorSpot[];
  /** Height of its middle. */
  y: number;
  parts: RenderShipReactorOutlinePart[];
  base: RenderShipReactorOutlinePoint[];
  /** The light's own width and height. */
  width: number;
  tall: number;
  /** How deep the base goes into the hull (on an edge the hull falls away on both sides). */
  foot: number;
  height: number;
  rise: number;
}

/** Room left at each end of a spot, × its size: over a device, and on a free face. */
const GAP = { device: 0.06, face: 0.09 };
/** The biggest base, and the thinnest light that keeps its asked shape. */
const BIGGEST = { width: 0.75, tall: 0.6 };
const THINNEST = 0.09;
/** The longest light made for a low spot: a rectangle, and shapes that may be stretched. */
const LONGEST = 5;
const STRETCHED = 2.6;
/** A spot longer than this × its shorter side counts as no roomier. */
const USEFUL = 3;
const SUNK = 0.01;

/** Every spot on the column. There is always one: over the devices. */
export function renderShipReactor_spots(plan: RenderShipPlanShip): RenderShipReactorSpot[] {
  const { device } = plan;
  return plan.links.flatMap((link, i): RenderShipReactorSpot[] => {
    const { segments, maneuver, fins, tanks, radius, faceHeight } = link;
    const turn = (2 * Math.PI) / segments;
    const foot = link.y + link.chamferBottom;
    const over = { low: foot + (faceHeight + device.tall) / 2, tall: (faceHeight - device.tall) / 2, overDevice: true };
    const faces = Array.from({ length: segments }, (_, face) => face).filter((face) => ![fins, tanks].some((ring) => ring && !ring.onEdges && ring.set.includes(face))).map((face): RenderShipReactorSpot => {
      const under = maneuver && !maneuver.onEdges && renderShipReactor_has(link, maneuver.angles, face);
      const wide = 2 * (radius * Math.sin(turn / 2) - Math.max(renderShipReactor_taken(plan, link, face), renderShipReactor_taken(plan, link, face - 1)));
      return { link: i, onEdge: false, place: face, angle: face * turn, distance: radius * Math.cos(turn / 2), wide, ...(under ? over : { low: foot, tall: faceHeight, overDevice: false }) };
    });
    // Over a device on an edge two walls meet: it keeps to the device's own width, which the fins leave free.
    const edges = maneuver?.onEdges ? maneuver.angles.map((angle, place): RenderShipReactorSpot => ({ link: i, onEdge: true, place, angle, distance: radius, wide: device.width, ...over })) : [];
    return [...faces, ...edges].filter((spot) => spot.wide > 0);
  });
}

export function renderShipReactor_make(plan: RenderShipPlanShip, n: RenderShipReactorNumbers): RenderShipReactorLight {
  const spots = renderShipReactor_spots(plan);
  // The roomiest; of equal ones the closest to the tip.
  const best = spots.reduce((most, spot) => (renderShipReactor_room(spot) >= renderShipReactor_room(most) - 1e-6 ? spot : most));
  const equal = spots.filter((s) => s.link === best.link && s.onEdge === best.onEdge && s.overDevice === best.overDevice && Math.abs(s.wide - best.wide) < 1e-6);
  const gap = best.overDevice ? GAP.device : GAP.face;
  const wide = Math.min(BIGGEST.width, best.wide * (1 - 2 * GAP.face));
  const tall = Math.min(BIGGEST.tall, best.tall * (1 - 2 * gap));
  let made = renderShipReactor_fit(n, wide, tall);
  if (Math.min(made.width, made.tall) < THINNEST) {
    // Too thin to see as asked: as big and as long as the spot allows, whole.
    const stretches = ['rectangle', 'polygon', 'star', 'cross'].includes(renderShipReactorOutline_shape(n));
    const most = stretches && n.shape !== 1 ? STRETCHED : LONGEST;
    made = renderShipReactor_fit({ ...n, shape: stretches ? n.shape : 1, ratio: Math.min(most, Math.max(1 / most, wide / tall)), leaning: 0, cut: 0, size: 1 }, wide, tall);
  }
  const [low, high] = [Math.min(...made.base.map((p) => p[1])), Math.max(...made.base.map((p) => p[1]))];
  const reach = Math.max(...made.base.map((p) => Math.abs(p[0])));
  return {
    ...made, spots: equal, y: best.overDevice ? best.low + best.tall * gap - low : best.low + best.tall / 2 - (low + high) / 2,
    foot: SUNK + (best.onEdge ? reach * Math.tan(Math.PI / plan.links[best.link].segments) : 0), height: n.height, rise: n.rise,
  };
}

/** Of its equal spots, the one closest to the ship's front (+z) once its link is turned. */
export function renderShipReactor_front(spots: readonly RenderShipReactorSpot[], turn = 0): RenderShipReactorSpot {
  return spots.reduce((best, spot) => (Math.cos(spot.angle + turn) > Math.cos(best.angle + turn) + 1e-6 ? spot : best));
}

/** How much room a spot has for a light: its area, a long strip counted only as far as it helps. */
export function renderShipReactor_room({ wide, tall }: RenderShipReactorSpot): number {
  return Math.min(wide, USEFUL * tall) * Math.min(tall, USEFUL * wide);
}

/** How far along a face the things on one of its edges reach (edge i lies between faces i and i + 1). */
function renderShipReactor_taken(plan: RenderShipPlanShip, link: RenderShipPlanLink, edge: number): number {
  const { segments, maneuver, fins, tanks } = link;
  const at = (edge + segments) % segments;
  let half = 0;
  if (maneuver?.onEdges && renderShipReactor_has(link, maneuver.angles, at + 0.5)) half = plan.device.width / 2;
  if (fins?.onEdges && fins.set.includes(at)) half = Math.max(half, ...fins.wings.map((w) => w.x + Math.max(w.bottomThickness, w.topThickness) / 2));
  if (tanks?.onEdges && tanks.set.includes(at)) half = Math.max(half, tanks.half);
  return half / Math.cos(Math.PI / segments); // measured across the edge's own direction, the face is slanted to it
}

function renderShipReactor_has(link: RenderShipPlanLink, angles: readonly number[], place: number): boolean {
  return angles.some((angle) => Math.abs(angle - (place * 2 * Math.PI) / link.segments) < 1e-6);
}

/** The light and its border as big as asked of what fits `wide` × `tall`. */
function renderShipReactor_fit(n: RenderShipReactorNumbers, wide: number, tall: number) {
  const outline = renderShipReactorOutline_make(n);
  const [width, height] = [renderShipReactorOutline_span(outline, 0), renderShipReactorOutline_span(outline, 1)];
  const around = renderShipReactorOutline_offset(outline, (n.border * Math.min(width, height)) / 2);
  const scale = n.size * Math.min(wide / 2 / Math.max(...around.map((p) => Math.abs(p[0]))), tall / renderShipReactorOutline_span(around, 1));
  const renderShipReactor_scaled = (points: RenderShipReactorOutlinePoint[]) => points.map(([x, y]): RenderShipReactorOutlinePoint => [x * scale, y * scale]);
  const parts = renderShipReactorOutline_parts(outline, n).map((part) => ({ outline: renderShipReactor_scaled(part.outline), ...(part.hole && { hole: renderShipReactor_scaled(part.hole) }) }));
  return { parts, base: renderShipReactor_scaled(around), width: width * scale, tall: height * scale };
}
