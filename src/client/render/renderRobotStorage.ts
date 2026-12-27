// @file A generated robot's storage systems: shells open at the top (prism, pyramid with its tip down, dome as the lower half of a ball), their capacity and the level it gives. No 3D. Decision 0034.
//
// Shape and segments are the robot's own; each storage has its two radii. Its middle (0, 0, 0) is the middle of its volume,
// so a pyramid or a dome reaches farther down than up.
import type { RenderRobotPartFace, RenderRobotPartVector } from './renderRobotPart';
import type { RenderVariationParam, RenderVariationValues } from './renderVariation';

export interface RenderRobotStorageConfig {
  count: { storage: number[] };
  storage: {
    /** Outside, sideways. */
    radiusX: number[];
    /** Up and down: a prism or pyramid is twice this tall, a dome (half a ball) once. */
    radiusY: number[];
    segments: number[];
    /** Thickness of the shell. */
    wall: number;
    /** One level more for each of these (cubic part units inside). */
    capacityPerLevel: number;
  };
}

export const renderRobotStorage_SHAPES = ['prism', 'pyramid', 'dome'] as const;

export interface RenderRobotStorageShell {
  shape: (typeof renderRobotStorage_SHAPES)[number];
  segments: number;
  radius: number;
  height: number;
  /** From the middle of its volume to its opening, and to its lowest point. */
  up: number;
  down: number;
  /** What fits inside, filled to the brim. */
  capacity: number;
  level: number;
  /** Outside, rim and inside. */
  faces: RenderRobotPartFace[];
  /** The outside with the opening closed: where joints stop. */
  hull: RenderRobotPartFace[];
}

/** Radius, and height over the lowest point. */
type RenderRobotStorageRing = [number, number];

export function renderRobotStorage_key(number: number): string {
  return `storage${number}`;
}

export function renderRobotStorage_params(c: RenderRobotStorageConfig): RenderVariationParam[] {
  const { radiusX, radiusY, segments } = c.storage;
  return [
    { key: 'storage.shape', min: 0, max: renderRobotStorage_SHAPES.length - 1, integer: true },
    { key: 'storage.segments', min: segments[0], max: segments[1], integer: true },
    ...Array.from({ length: c.count.storage[1] }, (_, i) => renderRobotStorage_key(i + 1)).flatMap((at): RenderVariationParam[] => [
      { key: `${at}.radiusX`, min: radiusX[0], max: radiusX[1], integer: false },
      { key: `${at}.radiusY`, min: radiusY[0], max: radiusY[1], integer: false },
    ]),
  ];
}

/** Keys that change nothing on this robot. */
export function renderRobotStorage_unused(c: RenderRobotStorageConfig, v: RenderVariationValues): string[] {
  const count = v['count.storage'] ?? 0;
  return renderRobotStorage_params(c).map((p) => p.key).filter((key) => (/^storage\d/.test(key) ? parseInt(key.slice(7), 10) > count : !count));
}

export function renderRobotStorage_make(c: RenderRobotStorageConfig, v: RenderVariationValues, number: number): RenderRobotStorageShell {
  const { wall, capacityPerLevel } = c.storage;
  const at = renderRobotStorage_key(number);
  const shape = renderRobotStorage_SHAPES[v['storage.shape'] ?? 0];
  const segments = v['storage.segments'] ?? c.storage.segments[0];
  const radius = v[`${at}.radiusX`] ?? c.storage.radiusX[0];
  const height = (v[`${at}.radiusY`] ?? c.storage.radiusY[0]) * (shape === 'dome' ? 1 : 2);
  const outside = renderRobotStorage_profile(shape, segments, radius, height);
  const inside = outside.map(([r, y]): RenderRobotStorageRing => [(r * (radius - wall)) / radius, height - ((height - y) * (height - wall)) / height]);
  const down = renderRobotStorage_volume(outside, segments).middle;
  const capacity = renderRobotStorage_volume(inside, segments).volume;
  const renderRobotStorage_ring = ([r, y]: RenderRobotStorageRing) => Array.from({ length: segments }, (_, i): RenderRobotPartVector => {
    const angle = (i * 2 * Math.PI) / segments;
    return [r * Math.sin(angle), y - down, r * Math.cos(angle)];
  });
  const [outer, inner] = [outside.map(renderRobotStorage_ring), inside.map(renderRobotStorage_ring)];
  const walls = renderRobotStorage_skin(outer);
  const [brim, lip] = [outer[outer.length - 1], inner[inner.length - 1]];
  const rim = brim.map((p, i) => renderRobotStorage_face([p, brim[(i + 1) % segments], lip[(i + 1) % segments], lip[i]]));
  const hollow = renderRobotStorage_skin(inner).map((face) => renderRobotStorage_face(face.corners.slice().reverse()));
  return {
    shape, segments, radius, height, up: height - down, down, capacity, level: 1 + Math.floor(capacity / capacityPerLevel),
    faces: [...walls, ...rim, ...hollow], hull: [...walls, renderRobotStorage_face(brim)],
  };
}

/** From the lowest point up to the opening. */
function renderRobotStorage_profile(shape: RenderRobotStorageShell['shape'], segments: number, radius: number, height: number): RenderRobotStorageRing[] {
  if (shape === 'prism') return [[radius, 0], [radius, height]];
  if (shape === 'pyramid') return [[0, 0], [radius, height]];
  const rows = Math.max(2, Math.ceil(segments / 2));
  return Array.from({ length: rows + 1 }, (_, i): RenderRobotStorageRing => {
    const angle = (i * Math.PI) / 2 / rows;
    return [radius * Math.sin(angle), height * (1 - Math.cos(angle))];
  });
}

/** Volume, and how high the middle of it is. */
function renderRobotStorage_volume(rings: readonly RenderRobotStorageRing[], segments: number): { volume: number; middle: number } {
  const area = (segments / 2) * Math.sin((2 * Math.PI) / segments);
  let [volume, moment] = [0, 0];
  for (let i = 1; i < rings.length; i++) {
    const [[r, y], [s, z]] = [rings[i - 1], rings[i]];
    const slice = (area * (z - y) * (r * r + r * s + s * s)) / 3;
    volume += slice;
    moment += slice * y + (area * (z - y) ** 2 * (r * r + 2 * r * s + 3 * s * s)) / 12;
  }
  return { volume, middle: moment / volume };
}

/** Bottom and sides, seen from outside. */
function renderRobotStorage_skin(rings: RenderRobotPartVector[][]): RenderRobotPartFace[] {
  const renderRobotStorage_isPoint = (ring: RenderRobotPartVector[]) => Math.hypot(ring[0][0], ring[0][2]) < 1e-9;
  const bottom = renderRobotStorage_isPoint(rings[0]) ? [] : [renderRobotStorage_face(rings[0].slice().reverse())];
  return [...bottom, ...rings.slice(1).flatMap((high, k) => high.map((p, i) => {
    const [low, next] = [rings[k], (i + 1) % high.length];
    return renderRobotStorage_face(renderRobotStorage_isPoint(low) ? [low[0], high[next], p] : [low[i], low[next], high[next], p]);
  }))];
}

/** Corners counterclockwise from the side it is seen from. */
function renderRobotStorage_face(corners: RenderRobotPartVector[]): RenderRobotPartFace {
  const [a, b, c] = corners;
  const [u, w] = [b.map((q, k) => q - a[k]), c.map((q, k) => q - a[k])];
  const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
  const length = Math.hypot(...n);
  return { corners, normal: [n[0] / length, n[1] / length, n[2] / length] };
}
