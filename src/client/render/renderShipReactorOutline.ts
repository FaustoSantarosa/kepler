// @file The shapes a ship's reactor light can have, rules only: outlines (circle, rectangle, polygon, star, cross, half disc, chevron, gear, arc), leaned, rounded, holed or split into bars, and the border of the base round them. No 3D.
//
// Outlines are counterclockwise as seen from outside, x across and y up the ship, round the middle of their box.

export type RenderShipReactorOutlinePoint = [number, number];
type Point = RenderShipReactorOutlinePoint;

/** What a ship rolls for its light's shape. */
export interface RenderShipReactorOutlineNumbers {
  /** Index in renderShipReactorOutline_SHAPES. */
  shape: number;
  /** Polygon, star: how many corners; gear: teeth. */
  sides: number;
  /** Quarter turns. */
  turn: number;
  /** Width / height (a circle and a gear stay round). */
  ratio: number;
  /** How deep the star, cross, chevron, gear and arc are cut in, 0 … 1. */
  depth: number;
  /** How far corners are rounded, 0 … 1. */
  round: number;
  /** 0, 1 = none, 2 = narrower toward the tip, 3 = slanted; by `lean`. */
  leaning: number;
  lean: number;
  /** 0, 1 = whole, 2 = a hole in the middle, 3 = split into bars. */
  cut: number;
  /** The hole's size, × the light's. */
  hole: number;
  bars: number;
  /** The gap between two bars, × the light's length. */
  gap: number;
}

/** One lit piece. */
export interface RenderShipReactorOutlinePart {
  outline: Point[];
  hole?: Point[];
}

export const renderShipReactorOutline_SHAPES = ['circle', 'rectangle', 'polygon', 'star', 'cross', 'half disc', 'chevron', 'gear', 'arc'] as const;
export type RenderShipReactorOutlineShape = (typeof renderShipReactorOutline_SHAPES)[number];
/** Shapes a straight cut leaves in one piece: only these are split into bars. */
const SPLIT: readonly RenderShipReactorOutlineShape[] = ['circle', 'rectangle', 'polygon', 'half disc'];
/** Shapes with nothing at their middle, or cut in too close to it: they get no hole. */
const NO_HOLE: readonly RenderShipReactorOutlineShape[] = ['chevron', 'arc', 'half disc'];
/** Shapes that keep their width / height. */
const FIXED: readonly RenderShipReactorOutlineShape[] = ['circle', 'gear'];
/** Shapes with curves of their own: their corners are not rounded. */
const CURVED: readonly RenderShipReactorOutlineShape[] = ['circle', 'half disc', 'arc'];
const CIRCLE_POINTS = 32;
const CORNER_POINTS = 5;

export function renderShipReactorOutline_shape(n: RenderShipReactorOutlineNumbers): RenderShipReactorOutlineShape {
  return renderShipReactorOutline_SHAPES[Math.min(renderShipReactorOutline_SHAPES.length - 1, Math.max(0, Math.round(n.shape)))];
}

/** Which numbers change this shape (for the lab, and for a variation of the ship). */
export function renderShipReactorOutline_uses(n: RenderShipReactorOutlineNumbers): Record<'sides' | 'turn' | 'ratio' | 'depth' | 'round' | 'lean' | 'hole' | 'bars', boolean> {
  const shape = renderShipReactorOutline_shape(n);
  return {
    sides: shape === 'polygon' || shape === 'star' || shape === 'gear', turn: shape !== 'circle', ratio: !FIXED.includes(shape),
    depth: ['star', 'cross', 'chevron', 'gear', 'arc'].includes(shape), round: !CURVED.includes(shape), lean: n.leaning > 1,
    hole: n.cut === 2 && !NO_HOLE.includes(shape), bars: n.cut === 3 && SPLIT.includes(shape),
  };
}

/** The whole outline, 1 high. */
export function renderShipReactorOutline_make(n: RenderShipReactorOutlineNumbers): Point[] {
  const uses = renderShipReactorOutline_uses(n);
  let points = renderShipReactorOutline_plain(renderShipReactorOutline_shape(n), n);
  if (uses.turn) for (let i = 0; i < n.turn; i++) points = points.map(([x, y]) => [-y, x]);
  points = renderShipReactorOutline_box(points, uses.ratio ? n.ratio : null);
  if (n.leaning === 2) points = points.map(([x, y]) => [x * (1 - n.lean * (y + 0.5)), y]);
  if (n.leaning === 3) points = points.map(([x, y]) => [x + n.lean * y * 0.7, y]);
  if (uses.round && n.round > 0) points = renderShipReactorOutline_rounded(points, n.round);
  return renderShipReactorOutline_box(points, null);
}

/** What of the outline is lit: all, all but a hole, or bars across its longer side. */
export function renderShipReactorOutline_parts(outline: Point[], n: RenderShipReactorOutlineNumbers): RenderShipReactorOutlinePart[] {
  const uses = renderShipReactorOutline_uses(n);
  if (uses.hole) return [{ outline, hole: outline.map(([x, y]) => [x * n.hole, y * n.hole]) }];
  if (!uses.bars) return [{ outline }];
  const [width, height] = [renderShipReactorOutline_span(outline, 0), renderShipReactorOutline_span(outline, 1)];
  const axis = width >= height ? 0 : 1;
  const long = Math.max(width, height);
  const bar = (long * (1 - n.gap * (n.bars - 1))) / n.bars;
  return Array.from({ length: n.bars }, (_, i) => {
    const from = -long / 2 + i * (bar + n.gap * long);
    return { outline: renderShipReactorOutline_clip(renderShipReactorOutline_clip(outline, axis, from, 1), axis, from + bar, -1) };
  }).filter((part) => part.outline.length > 2);
}

export function renderShipReactorOutline_span(points: readonly Point[], k: 0 | 1): number {
  return Math.max(...points.map((p) => p[k])) - Math.min(...points.map((p) => p[k]));
}

/** The outline with every side moved out by `by` (less where its notches are too narrow for it); sharp corners are cut flat, so they do not run far out. */
export function renderShipReactorOutline_offset(points: Point[], by: number): Point[] {
  for (let tries = 0; tries < 12; tries++, by *= 0.75) {
    const around = renderShipReactorOutline_moved(points, by);
    if (renderShipReactorOutline_simple(around)) return around;
  }
  return points;
}

function renderShipReactorOutline_plain(shape: RenderShipReactorOutlineShape, { sides, depth }: RenderShipReactorOutlineNumbers): Point[] {
  const renderShipReactorOutline_round = (count: number, radius: (i: number) => number, first = Math.PI / 2, turn = 2 * Math.PI, steps = count): Point[] =>
    Array.from({ length: count }, (_, i) => {
      const angle = first + (i * turn) / steps;
      return [Math.cos(angle) * radius(i), Math.sin(angle) * radius(i)];
    });
  if (shape === 'circle') return renderShipReactorOutline_round(CIRCLE_POINTS, () => 1);
  if (shape === 'polygon') return renderShipReactorOutline_round(Math.max(3, sides), () => 1);
  // A star of 3 is deeper: cut in less, it would be a hexagon.
  if (shape === 'star') return renderShipReactorOutline_round(2 * Math.max(3, sides), (i) => (i % 2 ? Math.min(Math.cos(Math.PI / Math.max(3, sides)) * 0.85, 1 - depth) : 1));
  if (shape === 'gear') return renderShipReactorOutline_round(4 * Math.max(4, sides), (i) => (i % 4 < 2 ? 1 : 1 - depth * 0.45));
  if (shape === 'half disc') return renderShipReactorOutline_round(CIRCLE_POINTS / 2 + 1, () => 1, 0, Math.PI, CIRCLE_POINTS / 2);
  if (shape === 'cross') {
    const arm = 1 - depth * 0.85;
    return [[-arm, -1], [arm, -1], [arm, -arm], [1, -arm], [1, arm], [arm, arm], [arm, 1], [-arm, 1], [-arm, arm], [-1, arm], [-1, -arm], [-arm, -arm]];
  }
  if (shape === 'chevron') return [[-1, -1], [0, -1 + depth], [1, -1], [1, 1 - depth], [0, 1], [-1, 1 - depth]];
  if (shape === 'arc') {
    const steps = CIRCLE_POINTS / 2;
    const [from, turn] = [-Math.PI * 0.05, Math.PI * 1.1];
    const outer = renderShipReactorOutline_round(steps + 1, () => 1, from, turn, steps);
    return [...outer, ...renderShipReactorOutline_round(steps + 1, () => 0.25 + depth * 0.45, from, turn, steps).reverse()];
  }
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]];
}

/** Moved to the middle of its box and made 1 high, and `ratio` wide unless null. */
function renderShipReactorOutline_box(points: readonly Point[], ratio: number | null): Point[] {
  const [width, height] = [renderShipReactorOutline_span(points, 0), renderShipReactorOutline_span(points, 1)];
  const [x, y] = [Math.min(...points.map((p) => p[0])) + width / 2, Math.min(...points.map((p) => p[1])) + height / 2];
  return points.map((p) => [((p[0] - x) / (ratio === null ? height : width)) * (ratio ?? 1), (p[1] - y) / height]);
}

/** Corners that point out become curves, at most to the middle of their shorter side. */
function renderShipReactorOutline_rounded(points: readonly Point[], round: number): Point[] {
  return points.flatMap((corner, i): Point[] => {
    const [before, after] = [points[(i + points.length - 1) % points.length], points[(i + 1) % points.length]];
    if (renderShipReactorOutline_turn(before, corner, after) <= 1e-9) return [corner];
    const [a, b] = [Math.hypot(before[0] - corner[0], before[1] - corner[1]), Math.hypot(after[0] - corner[0], after[1] - corner[1])];
    const cut = Math.min(a, b) * 0.48 * round;
    return Array.from({ length: CORNER_POINTS }, (_, k): Point => {
      const t = k / (CORNER_POINTS - 1);
      const [p, q] = [((1 - t) ** 2 * cut) / a, (t ** 2 * cut) / b];
      return [corner[0] + (before[0] - corner[0]) * p + (after[0] - corner[0]) * q, corner[1] + (before[1] - corner[1]) * p + (after[1] - corner[1]) * q];
    });
  });
}

/** What lies on one side (`way` 1: above, -1: below) of a line across `axis`. */
function renderShipReactorOutline_clip(points: readonly Point[], axis: 0 | 1, at: number, way: 1 | -1): Point[] {
  return points.flatMap((p, i): Point[] => {
    const q = points[(i + 1) % points.length];
    const [a, b] = [(p[axis] - at) * way, (q[axis] - at) * way];
    const kept: Point[] = a >= 0 ? [p] : [];
    if (a * b < 0) kept.push([p[0] + ((q[0] - p[0]) * a) / (a - b), p[1] + ((q[1] - p[1]) * a) / (a - b)]);
    return kept;
  });
}

function renderShipReactorOutline_moved(points: Point[], by: number): Point[] {
  const normals = points.map(([x, y], i): Point => {
    const [x2, y2] = points[(i + 1) % points.length];
    const long = Math.hypot(x2 - x, y2 - y);
    return [(y2 - y) / long, (x - x2) / long];
  });
  return points.flatMap(([x, y], i): Point[] => {
    const [a, b] = [normals[(i + points.length - 1) % points.length], normals[i]];
    const cos = a[0] * b[0] + a[1] * b[1];
    const inward = a[0] * b[1] - a[1] * b[0] < 0;
    const miter = by / (1 + cos);
    if (cos > -0.55 || inward) return [[x + (a[0] + b[0]) * miter, y + (a[1] + b[1]) * miter]];
    // Cut at `by` from the corner, straight across it.
    const long = Math.hypot(a[0] + b[0], a[1] + b[1]);
    const [mx, my] = [(a[0] + b[0]) / long, (a[1] + b[1]) / long];
    const half = Math.sqrt((1 + cos) / 2); // cosine between a side's normal and the middle one
    const along = (by - by * half) / Math.sqrt(1 - half * half);
    return [[x + mx * by + my * along, y + my * by - mx * along], [x + mx * by - my * along, y + my * by + mx * along]];
  });
}

/** Whether no two sides of an outline cross. */
function renderShipReactorOutline_simple(points: readonly Point[]): boolean {
  const count = points.length;
  return !points.some((a, i) => {
    const b = points[(i + 1) % count];
    return points.some((c, k) => {
      if (k <= i + 1 || (k + 1) % count === i) return false;
      const d = points[(k + 1) % count];
      return renderShipReactorOutline_turn(a, b, c) * renderShipReactorOutline_turn(a, b, d) < 0 && renderShipReactorOutline_turn(c, d, a) * renderShipReactorOutline_turn(c, d, b) < 0;
    });
  });
}

/** > 0 where a → b → c turns left. */
function renderShipReactorOutline_turn(a: Point, b: Point, c: Point): number {
  return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
}
