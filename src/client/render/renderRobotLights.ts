// @file Where a robot part's lights go: one evenly spaced line (straight, curved or a full circle) of as many lights as its level, on an outer face, and how much bigger the solid must be for it. No 3D.
//
// The array's size and gap ratio, and what the lights stand on, are the type's (renderRobotLightsLook); each light's size and
// gap follow from them and the line. The lights come first (user): their count (the level), line, angle and face are as the
// dice say, always on an outer face (user), one no joint leaves from when there is one; then the solid, its shape and
// proportions as asked, grows until the line fits there. It never gets plainer. No joint of the robot's design plan, nor a
// growth half joint, may come out through the lights.
import type { RenderRobotDesignPlan, RenderRobotDesignType } from './renderRobotDesign';
import type { RenderRobotLightsLook, RenderRobotLightsLookSized } from './renderRobotLightsLook';
import { renderRobotLightsLook_pitch, renderRobotLightsLook_sized } from './renderRobotLightsLook';
import { renderRobotLocomotion_outline } from './renderRobotLocomotion';
import type { RenderRobotPartFace, RenderRobotPartNumbers, RenderRobotPartVector } from './renderRobotPart';
import { renderRobotPart_dot, renderRobotPart_faces } from './renderRobotPart';

export interface RenderRobotLightsNumbers {
  /** The part's level. */
  count: number;
  /** 0 … 99: which of the outer faces is tried first. */
  face: number;
  /** 0 straight, 1 curved, 2 circle. */
  kind: number;
  /** Degrees from horizontal. */
  angle: number;
  /** Curved: degrees the line turns from its first light to its last. */
  bend: number;
}

export interface RenderRobotLightsLine {
  look: RenderRobotLightsLookSized;
  /** On the face, under what the lights stand on. */
  spots: RenderRobotPartVector[];
  normal: RenderRobotPartVector;
  /** 0 straight, 1 curved, 2 circle (always straight under 3 lights). */
  kind: number;
  angle: number;
}

/** A joint leaving the part from its center: its direction, and how far from its middle line it reaches. */
interface RenderRobotLightsRay {
  direction: RenderRobotPartVector;
  reach: number;
}

type RenderRobotLightsPoint = [number, number];
/** Places tried across a face, each way. */
const GRID = 14;

/** How much a solid grows each try, and at most. */
const GROW = 1.04;
const MOST = 4;
/** A face no joint leaves from is kept if it needs the solid grown at most this much more than a face with one. */
const FREE_BONUS = 1.25;
/** An outer face that looks at most this much up or down (its normal's height) is kept if it needs the solid grown at most STEEP_BONUS times more than a steeper one. */
const LEVEL = 0.7;
const STEEP_BONUS = 1.6;

/**
 * The line of lights on `shape` grown by `scale` (at least 1, as little as it takes), or null if even the biggest has no
 * room. The line (count, kind, angle, bend) is as the dice say and never gives way. The face: the first, from the one the
 * dice pick, where it fits as it is, else the one that needs the solid grown least; an outer face no joint leaves from comes
 * before one with a joint (unless that needs FREE_BONUS times less growth), and both before the steep outer ones (STEEP_BONUS). Never on another side.
 */
export function renderRobotLights_fit(shape: RenderRobotPartNumbers, n: RenderRobotLightsNumbers, typeLook: RenderRobotLightsLook, plan: RenderRobotDesignPlan, type: RenderRobotDesignType, jointReach: number, growth: readonly RenderRobotPartVector[]): { scale: number; lights: RenderRobotLightsLine } | null {
  const planned = renderRobotLights_rays(plan, type, jointReach);
  const rays = [...planned, ...growth.map((direction) => ({ direction, reach: jointReach }))];
  const faces = renderRobotPart_faces(shape);
  const used = new Set(rays.map((ray) => renderRobotLights_exit(faces, ray.direction)));
  const indexed = faces.map((face, i) => ({ face, i }));
  const half = renderRobotLights_outer(planned);
  const outer = indexed.filter(({ face }) => face.normal[2] > 0.2 && renderRobotLights_turned(face.normal) < half);
  const level = outer.filter(({ face }) => Math.abs(face.normal[1]) <= LEVEL);
  const groups = [level.filter(({ face }) => !used.has(face)), level.filter(({ face }) => used.has(face)), outer.filter(({ face }) => Math.abs(face.normal[1]) > LEVEL)];
  const kind = n.count < 3 ? 0 : n.kind;
  const angle = n.count === 1 ? 0 : n.angle;
  const steps = renderRobotLights_line(n.count, kind, angle, n.bend, 1);
  const look = renderRobotLightsLook_sized(typeLook, Math.max(...steps.flatMap((p) => steps.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1])))));
  const pitch = renderRobotLightsLook_pitch(look);
  const line = steps.map(([x, y]): RenderRobotLightsPoint => [x * pitch, y * pitch]);
  const grown = new Map<number, RenderRobotPartFace[]>();
  const renderRobotLights_grown = (scale: number) => {
    if (!grown.has(scale)) grown.set(scale, renderRobotPart_faces({ ...shape, x: shape.x * scale, y: shape.y * scale, z: shape.z * scale }));
    return grown.get(scale) as RenderRobotPartFace[];
  };
  let best: { scale: number; lights: RenderRobotLightsLine } | null = null;
  for (const [g, group] of groups.entries()) {
    // A later group must beat the best so far by its bonus.
    const beat = !best ? 1 : g === 1 ? FREE_BONUS : g === 2 ? STEEP_BONUS : 1;
    const first = Math.floor((n.face * group.length) / 100);
    for (const { i } of [...group.slice(first), ...group.slice(0, first)]) {
      // Each face is tried only up to the growth the best one so far needs.
      for (let scale = 1; scale <= (best ? best.scale / beat / GROW + 1e-9 : MOST); scale *= GROW) {
        const face = renderRobotLights_grown(scale)[i];
        const spots = renderRobotLights_onFace(face, line, look, rays, half);
        if (spots) {
          best = { scale, lights: { look, spots, normal: face.normal, kind, angle: ((angle % 180) + 180) % 180 } };
          break;
        }
      }
      if (best?.scale === 1) return best;
    }
  }
  return best;
}

/** The face a line from the part's center along `way` leaves through. */
function renderRobotLights_exit(faces: readonly RenderRobotPartFace[], way: RenderRobotPartVector): RenderRobotPartFace | undefined {
  let best: { face: RenderRobotPartFace; at: number } | undefined;
  for (const face of faces) {
    const toward = renderRobotPart_dot(face.normal, way);
    if (toward <= 1e-9) continue;
    const at = renderRobotPart_dot(face.normal, face.corners[0]) / toward;
    if (!best || at < best.at) best = { face, at };
  }
  return best?.face;
}

/** Every direction a joint can leave this type of part, by the design plan. */
function renderRobotLights_rays(plan: RenderRobotDesignPlan, type: RenderRobotDesignType, reach: number): RenderRobotLightsRay[] {
  return plan.joins.filter((j) => j.a === type || j.b === type).flatMap((join): RenderRobotLightsRay[] => {
    if (join.kind === 'none') return [];
    if (join.kind === 'line') {
      // A joint is the ring's chord, to where the other type stands on it.
      const turn = (join.angle * Math.PI) / 180;
      const other = plan.radius[join.a === type ? join.b : join.a];
      return [1, -1].map((side) => ({ direction: [(side * other * Math.sin(turn)) / join.distance, 0, (other * Math.cos(turn) - plan.radius[type]) / join.distance], reach }));
    }
    const up: RenderRobotLightsRay = { direction: [0, 1, 0], reach };
    const down: RenderRobotLightsRay = { direction: [0, -1, 0], reach };
    if (join.a === join.b) return [up, down];
    return [join.top === type ? down : up];
  });
}

/** Degrees a direction (or a place) is turned from the part's front, seen from above, either way. */
function renderRobotLights_turned([x, , z]: RenderRobotPartVector): number {
  return (Math.atan2(Math.abs(x), z) * 180) / Math.PI;
}

/**
 * How far the part's outer side reaches from its front, each way, in degrees. Two joints of a ring divide the room around a
 * part in two angles: the outer side is the larger one, away from the ring's middle. Every part of a type and level is the
 * same, so this is the room left by any joints of its plan. No ring: its front half.
 */
function renderRobotLights_outer(planned: readonly RenderRobotLightsRay[]): number {
  return Math.min(180, ...planned.filter((ray) => !ray.direction[1]).map((ray) => renderRobotLights_turned(ray.direction)), ...(planned.some((ray) => !ray.direction[1]) ? [] : [90]));
}

/** The lights' places around the line's middle, `pitch` apart. */
function renderRobotLights_line(count: number, kind: number, angle: number, bend: number, pitch: number): RenderRobotLightsPoint[] {
  const turn = (angle * Math.PI) / 180;
  let points = Array.from({ length: count }, (_, i): RenderRobotLightsPoint => [(i - (count - 1) / 2) * pitch, 0]);
  if (kind > 0 && count > 2) {
    // At most the full circle, where the last light is one step from the first.
    const step = Math.min((2 * Math.PI) / count, kind === 2 ? Infinity : (bend * Math.PI) / 180 / (count - 1));
    const radius = pitch / (2 * Math.sin(step / 2));
    points = points.map((_, i): RenderRobotLightsPoint => {
      const at = (i - (count - 1) / 2) * step;
      return [radius * Math.sin(at), radius * Math.cos(at)];
    });
    const middle = (Math.min(...points.map((p) => p[1])) + Math.max(...points.map((p) => p[1]))) / 2;
    points = points.map(([x, y]): RenderRobotLightsPoint => [x, y - middle]);
  }
  return points.map(([x, y]) => [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)]);
}

/** The line moved to where it has the most room on a face, or null. */
function renderRobotLights_onFace(face: RenderRobotPartFace, line: RenderRobotLightsPoint[], look: RenderRobotLightsLookSized, rays: RenderRobotLightsRay[], half: number): RenderRobotPartVector[] | null {
  const n = face.normal;
  // On the face: "up" is the world's up (or away from the front, on a face looking up), "right" as seen from outside.
  const guide: RenderRobotPartVector = Math.abs(n[1]) > 0.95 ? [0, 0, -1] : [0, 1, 0];
  const lean = renderRobotPart_dot(guide, n);
  const long = Math.hypot(...guide.map((g, k) => g - lean * n[k]));
  const up = guide.map((g, k) => (g - lean * n[k]) / long);
  const right = [up[1] * n[2] - up[2] * n[1], up[2] * n[0] - up[0] * n[2], up[0] * n[1] - up[1] * n[0]];
  const corners = face.corners.map((p): RenderRobotLightsPoint => [renderRobotPart_dot(p, right), renderRobotPart_dot(p, up)]);
  const away = renderRobotPart_dot(face.corners[0], n);

  const margin = look.radius + look.offset + look.edge;
  const edges = corners.map((p, i) => {
    const q = corners[(i + 1) % corners.length];
    const length = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const out = [(q[1] - p[1]) / length, -(q[0] - p[0]) / length];
    // How far the line's middle may go toward this edge.
    return { out, limit: out[0] * p[0] + out[1] * p[1] - margin - Math.max(...line.map((l) => l[0] * out[0] + l[1] * out[1])) };
  });
  const renderRobotLights_at = (x: number, y: number) => n.map((q, k) => right[k] * x + up[k] * y + q * away) as RenderRobotPartVector;
  /** How far a light is clear of a joint. A joint only comes out of faces turned its way; it runs inside behind the others. */
  const renderRobotLights_clear = (ray: RenderRobotLightsRay, spot: RenderRobotPartVector) => {
    const along = renderRobotPart_dot(spot, ray.direction);
    const facing = renderRobotPart_dot(n, ray.direction);
    return along <= 0 || facing <= 0 ? Infinity : Math.hypot(...spot.map((q, k) => q - along * ray.direction[k])) - ray.reach - margin * facing;
  };
  // One plate fills the room between its lights too: no joint may come out there.
  const plate = look.enhance === 1 && line.length > 1 ? renderRobotLocomotion_outline(line, 0, 1) : [];
  const links = plate.map((p, i): [RenderRobotLightsPoint, RenderRobotLightsPoint] => [p, plate[(i + 1) % plate.length]]);
  const renderRobotLights_clearPlate = (ray: RenderRobotLightsRay, x: number, y: number) => {
    const facing = renderRobotPart_dot(n, ray.direction);
    if (!links.length || facing <= 0) return Infinity;
    // Where the joint's middle line comes out, seen from the plate's middle.
    const [px, py] = [(renderRobotPart_dot(right, ray.direction) * away) / facing - x, (renderRobotPart_dot(up, ray.direction) * away) / facing - y];
    if (links.length > 2 && links.every(([a, b]) => (b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0]) >= 0)) return -1;
    return Math.min(...links.map(([a, b]) => renderRobotLights_apart(ray.direction, renderRobotLights_at(x + a[0], y + a[1]), renderRobotLights_at(x + b[0], y + b[1])))) - ray.reach - margin * facing;
  };

  const [xs, ys] = [corners.map((p) => p[0]), corners.map((p) => p[1])];
  const renderRobotLights_across = (values: number[], i: number) => Math.min(...values) + ((Math.max(...values) - Math.min(...values)) * i) / GRID;
  let best: { x: number; y: number; room: number } | null = null;
  for (let i = 0; i <= GRID; i++) {
    for (let j = 0; j <= GRID; j++) {
      const [x, y] = [renderRobotLights_across(xs, i), renderRobotLights_across(ys, j)];
      let room = Math.min(...edges.map((e) => e.limit - e.out[0] * x - e.out[1] * y));
      if (room < 0 || (best && room <= best.room)) continue;
      const spots = line.map((l) => renderRobotLights_at(x + l[0], y + l[1]));
      if (spots.some((spot) => renderRobotLights_turned(spot) > half)) continue;
      for (const spot of spots) for (const ray of rays) room = Math.min(room, renderRobotLights_clear(ray, spot));
      for (const ray of rays) room = Math.min(room, renderRobotLights_clearPlate(ray, x, y));
      if (room >= 0 && (!best || room > best.room)) best = { x, y, room };
    }
  }
  if (!best) return null;
  const { x, y } = best;
  return line.map((l) => renderRobotLights_at(x + l[0], y + l[1]));
}

/** How near the segment a – b comes to the line through the part's center along `way` (a unit vector). */
function renderRobotLights_apart(way: RenderRobotPartVector, a: RenderRobotPartVector, b: RenderRobotPartVector): number {
  const renderRobotLights_across = (p: RenderRobotPartVector) => p.map((q, k) => q - renderRobotPart_dot(p, way) * way[k]);
  const [from, to] = [renderRobotLights_across(a), renderRobotLights_across(b)];
  const step = to.map((q, k) => q - from[k]);
  const at = Math.min(1, Math.max(0, -renderRobotPart_dot(from, step) / (renderRobotPart_dot(step, step) || 1)));
  return Math.hypot(...from.map((q, k) => q + step[k] * at));
}
