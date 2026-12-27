// @file A robot's sensors (light, magnetism, radiation; at most one of each): many equal volumes packed on a plate, their shape, orientation and stacking, and their sizes. No 3D. Decision 0035.
//
// A sensor is described lying in a plane: u, v across its plate, w out of it, the way it faces. Its joint ends at the
// plate's back (w = 0); it turns about w while it works. Lengths are in part units. Layouts are worked out with volumes
// 1 wide, then scaled so the whole set reaches the sensor's reach: more volumes, smaller volumes.
import type { RenderVariationParam, RenderVariationValues } from './renderVariation';

export const renderRobotSensor_TYPES = ['light', 'magnetism', 'radiation'] as const;
export type RenderRobotSensorType = (typeof renderRobotSensor_TYPES)[number];
export const renderRobotSensor_SHAPES = ['dome', 'prism', 'pyramid'] as const;
export type RenderRobotSensorShape = (typeof renderRobotSensor_SHAPES)[number];
export type RenderRobotSensorOrient = 'standing' | 'leaning' | 'lying';
export type RenderRobotSensorStack = 'grid' | 'hex' | 'ring' | 'layered';
/** The order tried when the asked way has no room. */
export const renderRobotSensor_FACINGS = ['side', 'up', 'down'] as const;
export type RenderRobotSensorFacing = (typeof renderRobotSensor_FACINGS)[number];

export interface RenderRobotSensorConfig {
  sensor: {
    reach: number[];
    count: number[];
    height: number[];
    gap: number[];
    sides: number[];
    lean: number[];
    distance: number[];
    spin: number[];
    /** Thickness of the plate. */
    plate: number;
  };
}

/** One volume: the middle of its base on the plate, its turn about w (a lying one's length looks that way), and its lean outward. */
export interface RenderRobotSensorVolume {
  u: number;
  v: number;
  w: number;
  angle: number;
  /** Radians away from w, toward `toward` (radians in the plate, from u). */
  lean: number;
  toward: number;
}

/** One design per type, as for every part of a robot. */
export interface RenderRobotSensorDesign {
  type: RenderRobotSensorType;
  shape: RenderRobotSensorShape;
  orient: RenderRobotSensorOrient;
  stack: RenderRobotSensorStack;
  /** The way the design asks to face; a placed sensor may face another (renderRobotSensorPlace). */
  facing: RenderRobotSensorFacing;
  /** As many as its stacking packs well, near the asked count. */
  count: number;
  /** Width of one volume. */
  size: number;
  /** Standing: its height; lying: its length. */
  length: number;
  sides: number;
  volumes: RenderRobotSensorVolume[];
  /** The plate's outline (u, v), counterclockwise: the shape of the stacking, around the bases of all volumes on it. */
  plate: [number, number][];
  thick: number;
  /** From the axis to the farthest point of anything that turns. */
  reach: number;
  /** From the plate's back to the highest volume. */
  depth: number;
  distance: number;
  /** Turns a second while it works. */
  spin: number;
}

const ORIENTS: Record<RenderRobotSensorShape, RenderRobotSensorOrient[]> = { dome: ['standing', 'leaning'], prism: ['standing', 'leaning', 'lying'], pyramid: ['standing', 'leaning', 'lying'] };

/** Stackings that pack well: layers only for prisms (flat to stand on), hexagons not for lying ones (they are longer than wide). */
export function renderRobotSensor_stacks(shape: RenderRobotSensorShape, orient: RenderRobotSensorOrient): RenderRobotSensorStack[] {
  const layered: RenderRobotSensorStack[] = shape === 'prism' && orient !== 'leaning' ? ['layered'] : [];
  return [...(orient === 'lying' ? ['grid', 'ring'] as RenderRobotSensorStack[] : ['grid', 'hex', 'ring'] as RenderRobotSensorStack[]), ...layered];
}

export function renderRobotSensor_orients(shape: RenderRobotSensorShape): RenderRobotSensorOrient[] {
  return ORIENTS[shape];
}

/** A pick of 0 … 99 from a list, every item as likely. */
export function renderRobotSensor_pick<T>(list: readonly T[], pick: number): T {
  return list[Math.min(list.length - 1, Math.floor((pick * list.length) / 100))];
}

export function renderRobotSensor_params(c: RenderRobotSensorConfig): RenderVariationParam[] {
  const s = c.sensor;
  return renderRobotSensor_TYPES.flatMap((type): RenderVariationParam[] => {
    const renderRobotSensor_range = (key: string, r: number[], integer: boolean): RenderVariationParam => ({ key: `${type}.${key}`, min: r[0], max: r[1], integer });
    return [
      { key: `has.${type}`, min: 0, max: 1, integer: true, bool: true },
      renderRobotSensor_range('shape', [0, renderRobotSensor_SHAPES.length - 1], true),
      renderRobotSensor_range('orient', [0, 99], true),
      renderRobotSensor_range('stack', [0, 99], true),
      renderRobotSensor_range('count', s.count, true),
      renderRobotSensor_range('reach', s.reach, false),
      renderRobotSensor_range('height', s.height, false),
      renderRobotSensor_range('gap', s.gap, false),
      renderRobotSensor_range('sides', s.sides, true),
      renderRobotSensor_range('lean', s.lean, true),
      renderRobotSensor_range('facing', [0, renderRobotSensor_FACINGS.length - 1], true),
      renderRobotSensor_range('mount', [0, 99], true),
      renderRobotSensor_range('distance', s.distance, false),
      renderRobotSensor_range('spin', s.spin, false),
    ];
  });
}

/** Keys that change nothing on this robot. Every type's design counts even with no such sensor now: the robot may add one. */
export function renderRobotSensor_unused(v: RenderVariationValues): string[] {
  return renderRobotSensor_TYPES.flatMap((type) => {
    const shape = renderRobotSensor_SHAPES[v[`${type}.shape`] ?? 0];
    const orient = renderRobotSensor_pick(ORIENTS[shape], v[`${type}.orient`] ?? 0);
    return [...(shape === 'dome' ? [`${type}.sides`] : []), ...(orient === 'leaning' ? [] : [`${type}.lean`]), ...(ORIENTS[shape].length > 1 ? [] : [`${type}.orient`])];
  });
}

/** `joint`: how far the robot's joint reaches from its axis; the plate always covers it. */
export function renderRobotSensor_design(c: RenderRobotSensorConfig, v: RenderVariationValues, type: RenderRobotSensorType, joint: number): RenderRobotSensorDesign {
  const renderRobotSensor_n = (key: string) => v[`${type}.${key}`];
  const shape = renderRobotSensor_SHAPES[renderRobotSensor_n('shape')];
  const orient = renderRobotSensor_pick(ORIENTS[shape], renderRobotSensor_n('orient'));
  const stack = renderRobotSensor_pick(renderRobotSensor_stacks(shape, orient), renderRobotSensor_n('stack'));
  const lying = orient === 'lying';
  const gap = renderRobotSensor_n('gap');
  const tall = renderRobotSensor_n('height');
  const lean = orient === 'leaning' ? (renderRobotSensor_n('lean') * Math.PI) / 180 : 0;
  const volumes = renderRobotSensor_layout(stack, lying, renderRobotSensor_n('count'), gap, tall);
  // In widths of one volume: the farthest any of them reaches from the axis, and the plate's edge around their bases.
  const renderRobotSensor_cornersOf = (p: RenderRobotSensorVolume) => renderRobotSensor_corners(p, lying ? tall : 0);
  const renderRobotSensor_top = (p: RenderRobotSensorVolume) => (p.lean ? tall * Math.sin(p.lean) : 0);
  for (const p of volumes) if (lean && Math.hypot(p.u, p.v) > 1e-6) [p.lean, p.toward] = [lean, Math.atan2(p.v, p.u)];
  const farthest = Math.max(...volumes.map((p) => Math.max(...renderRobotSensor_cornersOf(p).map(([u, v]) => Math.hypot(u, v))) + renderRobotSensor_top(p)));
  const base = volumes.filter((p) => p.w === 0);
  const margin = gap / 2;
  const bases = base.flatMap(renderRobotSensor_cornersOf);
  const edge = Math.max(farthest + margin, ...renderRobotSensor_plate(stack, volumes.length, bases, margin, 0).map(([u, v]) => Math.hypot(u, v)));
  const scale = Math.max(renderRobotSensor_n('reach'), joint * 1.5) / edge;
  const plate = renderRobotSensor_plate(stack, volumes.length, bases.map(([u, v]): [number, number] => [u * scale, v * scale]), margin * scale, joint);
  const high = Math.max(...volumes.map((p) => p.w + (lying ? 1 : tall * Math.cos(p.lean) + (p.lean ? 0.5 * Math.sin(p.lean) : 0))));
  const thick = c.sensor.plate;
  // A leaning one's base sinks into the plate on one side: never out of its back.
  const raise = Math.max(0, (Math.sin(lean) * scale) / 2 - thick / 2);
  for (const p of volumes) [p.u, p.v, p.w] = [p.u * scale, p.v * scale, thick + p.w * scale + (p.lean ? raise : 0)];
  return {
    type, shape, orient, stack, facing: renderRobotSensor_FACINGS[renderRobotSensor_n('facing')], count: volumes.length,
    size: scale, length: tall * scale, sides: renderRobotSensor_n('sides'), volumes,
    plate, thick, reach: Math.max(edge * scale, ...plate.map(([u, v]) => Math.hypot(u, v))), depth: thick + high * scale + raise, distance: renderRobotSensor_n('distance'), spin: renderRobotSensor_n('spin'),
  };
}

/** Positions in widths of one volume (w in layers). `long`: a lying volume's length. */
function renderRobotSensor_layout(stack: RenderRobotSensorStack, lying: boolean, asked: number, gap: number, long: number): RenderRobotSensorVolume[] {
  const s = 1 + gap;
  const renderRobotSensor_at = (u: number, v: number, w = 0, angle = 0): RenderRobotSensorVolume => ({ u, v, w, angle, lean: 0, toward: 0 });
  const renderRobotSensor_grid = (cols: number, rows: number, du: number, dv: number, w = 0) => Array.from({ length: cols * rows }, (_, i) => renderRobotSensor_at((i % cols - (cols - 1) / 2) * du, (Math.floor(i / cols) - (rows - 1) / 2) * dv, w));
  if (stack === 'grid') {
    // Lying ones are longer one way: as many rows and columns as keep the set about as long as wide.
    const along = lying ? long + gap : s;
    const cols = Math.max(1, Math.round(Math.sqrt((asked * s) / along)));
    return renderRobotSensor_grid(cols, Math.max(1, Math.round(asked / cols)), along, s);
  }
  if (stack === 'hex') {
    // A hexagon of rings: 7, 19, 37 …
    const rings = Math.max(1, Math.round((-3 + Math.sqrt(12 * asked - 3)) / 6));
    const all: RenderRobotSensorVolume[] = [];
    for (let q = -rings; q <= rings; q++) {
      for (let r = Math.max(-rings, -q - rings); r <= Math.min(rings, -q + rings); r++) all.push(renderRobotSensor_at(s * (q + r / 2), s * ((r * Math.sqrt(3)) / 2)));
    }
    return all;
  }
  if (stack === 'ring') {
    // Neighbors just apart; lying ones point outward, their inner ends just apart.
    const count = Math.max(3, asked);
    const radius = s / (2 * Math.sin(Math.PI / count)) + (lying ? long / 2 : 0);
    return Array.from({ length: count }, (_, i) => {
      const angle = (i * 2 * Math.PI) / count;
      return renderRobotSensor_at(Math.cos(angle) * radius, Math.sin(angle) * radius, 0, angle);
    });
  }
  if (lying) {
    // A pile of logs: k, k − 1 … 1, each row in the hollows of the one under it.
    const k = renderRobotSensor_nearest(asked, (n) => (n * (n + 1)) / 2);
    return Array.from({ length: k }, (_, row) => Array.from({ length: k - row }, (_, i) => renderRobotSensor_at(0, (i - (k - row - 1) / 2) * s, row * s * (Math.sqrt(3) / 2)))).flat();
  }
  // A step pyramid: k × k, then (k − 1)², each layer on the hollows of the one under it.
  const k = renderRobotSensor_nearest(asked, (n) => (n * (n + 1) * (2 * n + 1)) / 6);
  return Array.from({ length: k }, (_, layer) => renderRobotSensor_grid(k - layer, k - layer, s, s, layer * long)).flat();
}

/** The n ≥ 1 whose total is nearest the asked count. */
function renderRobotSensor_nearest(asked: number, total: (n: number) => number): number {
  let n = 1;
  while (Math.abs(total(n + 1) - asked) < Math.abs(total(n) - asked)) n++;
  return n;
}

/** The corners of a volume's footprint: a lying one's rectangle `long` × 1, a standing one's circle of 1 (as 12 points). */
function renderRobotSensor_corners(p: RenderRobotSensorVolume, long: number): [number, number][] {
  const [cos, sin] = [Math.cos(p.angle), Math.sin(p.angle)];
  if (!long) return Array.from({ length: 12 }, (_, i): [number, number] => [p.u + 0.5 * Math.cos((i * Math.PI) / 6), p.v + 0.5 * Math.sin((i * Math.PI) / 6)]);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]): [number, number] => {
    const [x, y] = [(a * long) / 2, b / 2];
    return [p.u + x * cos - y * sin, p.v + x * sin + y * cos];
  });
}

/**
 * The stacking's own shape, `margin` beyond these points and never narrower than the joint: a rectangle for rows and layers,
 * a hexagon for hexagons, a corner at each volume for a ring.
 */
function renderRobotSensor_plate(stack: RenderRobotSensorStack, count: number, points: readonly [number, number][], margin: number, joint: number): [number, number][] {
  if (stack === 'grid' || stack === 'layered') {
    const [a, b] = [0, 1].map((k) => Math.max(joint, Math.max(...points.map((p) => Math.abs(p[k]))) + margin));
    return [[-a, -b], [a, -b], [a, b], [-a, b]];
  }
  const sides = stack === 'hex' ? 6 : count;
  const renderRobotSensor_angle = (i: number) => (i * 2 * Math.PI) / sides;
  // From the middle to a side, then to a corner.
  const near = Math.max(joint, margin + Math.max(...Array.from({ length: sides }, (_, i) => renderRobotSensor_angle(i + 0.5)).map((angle) => Math.max(...points.map(([u, v]) => u * Math.cos(angle) + v * Math.sin(angle))))));
  const far = near / Math.cos(Math.PI / sides);
  return Array.from({ length: sides }, (_, i): [number, number] => [Math.cos(renderRobotSensor_angle(i)) * far, Math.sin(renderRobotSensor_angle(i)) * far]);
}
