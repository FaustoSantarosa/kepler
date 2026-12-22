// @file A generated ship's fins, rules only: from one link's place and a fin's numbers to its 1-5 parallel wings, their sizes and spots. No 3D.
//
// All in the fin's own frame: z points outward from the middle of the face (or from the edge), y up from the middle of
// the vertical face, x sideways. A wing is a pyramid lying on the hull, its tip cut off; it never leaves the outline
// of its base seen from outside, so wings whose bases are apart never touch.

/** One wing's numbers; the left and right wing of a pair share them. */
export interface RenderShipFinsWingNumbers {
  /** % of the link's vertical face. */
  height: number;
  /** % of the segment length, at the thicker end of the base. */
  thickness: number;
  /** Thickness of the base's top edge / its bottom edge. */
  baseRatio: number;
  /** From the hull to the uncut pyramid's tip, % of the segment length. */
  width: number;
  /** Where the tip is along the wing's height: 0 bottom, 100 top. */
  tipAt: number;
  /** % of the width cut off, from the tip. */
  truncation: number;
  /** -100 … 100: 0 = outer end parallel to the height, + = facing up, 100 = the steepest cut that spares the base. */
  cutAngle: number;
}

export interface RenderShipFinsNumbers {
  /** 1 to 5; an odd count has a center wing. */
  wings: number;
  center: RenderShipFinsWingNumbers;
  /** From the middle outward. */
  pairs: RenderShipFinsWingNumbers[];
}

/** What a fin takes from its link. */
export interface RenderShipFinsPlace {
  segments: number;
  /** Length of one side of the link's polygon. */
  side: number;
  faceHeight: number;
  onEdges: boolean;
  /** Width of the link's maneuvering devices, on the other places (0 = none). */
  maneuverWidth: number;
}

/** One end (top or bottom) of a wing's outer edge; `z` from the hull at the wing's axis. */
export interface RenderShipFinsEnd {
  y: number;
  z: number;
  thickness: number;
}

export interface RenderShipFinsWing {
  /** Sideways place of its axis; > 0 stands for a mirrored pair (at x and -x), 0 for the center wing. */
  x: number;
  height: number;
  /** Of the base on the hull. */
  bottomThickness: number;
  topThickness: number;
  width: number;
  cutDegrees: number;
  outerTop: RenderShipFinsEnd;
  outerBottom: RenderShipFinsEnd;
}

export const renderShipFins_MAX_WINGS = 5;
/** Most of its share of the room a wing fills with its thickness; the rest is the gap to the next one. */
const FILL = 0.9;
/** Smallest size of anything, so no number makes a wing flat. */
const MIN_SIZE = 0.005;

/** How fast the hull falls away sideways from the fin's middle (depth per unit of x). */
export function renderShipFins_slope(place: Pick<RenderShipFinsPlace, 'segments' | 'onEdges'>): number {
  return place.onEdges ? Math.tan(Math.PI / place.segments) : 0;
}

/** Sideways room for all wings of one fin, measured across its outward direction. */
export function renderShipFins_room(place: RenderShipFinsPlace): number {
  const lean = Math.cos(Math.PI / place.segments);
  // Fin on an edge: half of each neighboring face, seen at a slant. Fin on a face: a device on an edge covers
  // size / 2 across its own direction, which is more along the slanted face.
  return place.onEdges ? (place.side - place.maneuverWidth) * lean : place.side - place.maneuverWidth / lean;
}

/** The fin's wings from the middle outward, evenly spread over the room. */
export function renderShipFins_wings(place: RenderShipFinsPlace, n: RenderShipFinsNumbers): RenderShipFinsWing[] {
  const count = Math.round(renderShipFins_clamp(n.wings, 1, renderShipFins_MAX_WINGS));
  const share = renderShipFins_room(place) / count;
  const wings = count % 2 ? [renderShipFins_wing(place, n.center, 0, share * FILL)] : [];
  for (let pair = 0; pair < Math.floor(count / 2); pair++) {
    wings.push(renderShipFins_wing(place, n.pairs[pair], (pair + (count % 2 ? 1 : 0.5)) * share, share * FILL));
  }
  return wings;
}

/** How many wings these are: a pair is listed once. */
export function renderShipFins_count(wings: RenderShipFinsWing[]): number {
  return wings.reduce((count, wing) => count + (wing.x > 0 ? 2 : 1), 0);
}

function renderShipFins_wing(place: RenderShipFinsPlace, n: RenderShipFinsWingNumbers, x: number, thickest: number): RenderShipFinsWing {
  const height = place.faceHeight * renderShipFins_clamp(n.height / 100, 0.05, 1);
  const thickness = Math.min(thickest, Math.max(MIN_SIZE, place.side * (n.thickness / 100)));
  const ratio = Math.max(0, n.baseRatio);
  const bottomThickness = thickness / Math.max(1, ratio);
  const topThickness = thickness * Math.min(1, ratio);
  const width = Math.max(MIN_SIZE, place.side * (n.width / 100));
  const tipY = height * (renderShipFins_clamp(n.tipAt / 100, 0, 1) - 0.5);

  // Seen from the side the wing is a triangle; the cut turns about the middle of the straight cut. The steepest line
  // runs from there to a corner of the base, so it always crosses both long sides between the base and the tip.
  const left = 1 - renderShipFins_clamp(n.truncation / 100, 0.001, 0.95);
  const middle = { y: tipY * left, z: width * left };
  const tilt = renderShipFins_clamp(n.cutAngle / 100, -1, 1);
  const angle = tilt * Math.atan(middle.z / (height / 2 - Math.sign(tilt) * middle.y));
  const fall = Math.tan(angle);
  const renderShipFins_end = (from: number, base: number): RenderShipFinsEnd => {
    const at = renderShipFins_clamp((middle.z - fall * (from - middle.y)) / (width + fall * (tipY - from)), 0, 1);
    return { y: from + (tipY - from) * at, z: width * at, thickness: base * (1 - at) };
  };
  return {
    x, height, bottomThickness, topThickness, width, cutDegrees: (angle * 180) / Math.PI,
    outerTop: renderShipFins_end(height / 2, topThickness), outerBottom: renderShipFins_end(-height / 2, bottomThickness),
  };
}

function renderShipFins_clamp(value: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, value));
}
