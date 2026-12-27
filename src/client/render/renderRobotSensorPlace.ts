// @file Where a robot's sensors go: one joint from a body part, facing up, down or to a side, clear of every part, joint and other sensor while it turns. No 3D. Decision 0035.
//
// Every type gets its place whether the robot has it or not, in a fixed order, so adding or losing a sensor moves no
// other. Never under a part that may get wheels (a robot can always add them), never over the most central top part
// (it keeps one helix); wheels and helices then go beyond the sensors too (renderRobotPlan).
import type { RenderRobotSensorDesign, RenderRobotSensorFacing, RenderRobotSensorType } from './renderRobotSensor';
import { renderRobotSensor_FACINGS, renderRobotSensor_pick } from './renderRobotSensor';

/** A body part as the sensors see it: its box (half sizes, `mid` over its center), turned about the vertical (degrees). */
export interface RenderRobotSensorPlaceBody {
  x: number;
  y: number;
  z: number;
  turn: number;
  box: { x: number; y: number; z: number; mid: number };
  /** Nothing joined above (below) it, and not open at the top. */
  freeTop: boolean;
  freeBottom: boolean;
  /** How many more joints it may have to its sides. */
  freeSides: number;
}

/** A placed sensor: its joint from part `host`'s center to (x, y, z), the plate's back, then out along `way`. */
export interface RenderRobotSensorPlaceUnit {
  type: RenderRobotSensorType;
  host: number;
  facing: RenderRobotSensorFacing;
  x: number;
  y: number;
  z: number;
  way: [number, number, number];
  /** The room it takes while turning (renderRobotSensorPlace_crosses). */
  box: RenderRobotSensorPlaceBox;
}

/** A box turned about the vertical: its middle, half sizes and turn in radians. */
export interface RenderRobotSensorPlaceBox {
  x: number;
  y: number;
  z: number;
  hx: number;
  hy: number;
  hz: number;
  turn: number;
}

interface RenderRobotSensorPlacePoint {
  x: number;
  y: number;
  z: number;
}

/** Sideways: the part's front, its two sides and its back, in its own degrees. */
const SIDES = [0, 90, 270, 180];

/**
 * `designs` in renderRobotSensor_TYPES order. `joints`: the body's joints (indexes of the parts they join). `wheels`:
 * parts that may get wheels; `helix`: the one that keeps its helix. A type with no room anywhere gets no place.
 */
export function renderRobotSensorPlace_make(designs: readonly RenderRobotSensorDesign[], picks: readonly number[], body: readonly RenderRobotSensorPlaceBody[], joints: readonly [number, number][], wheels: readonly number[], helix: number | undefined, clearance: number): RenderRobotSensorPlaceUnit[] {
  const placed: RenderRobotSensorPlaceUnit[] = [];
  const parts = body.map((p) => renderRobotSensorPlace_partBox(p));
  designs.forEach((d, i) => {
    for (const facing of [d.facing, ...renderRobotSensor_FACINGS.filter((f) => f !== d.facing)]) {
      const fits = renderRobotSensorPlace_mounts(d, facing, body, wheels, helix, clearance).filter((unit) => {
        const center = body[unit.host];
        if (facing === 'side' && placed.filter((other) => other.facing === 'side' && other.host === unit.host).length >= center.freeSides) return false;
        if (placed.some((other) => other.facing === facing && facing !== 'side' && other.host === unit.host)) return false;
        if (parts.some((box) => renderRobotSensorPlace_overlap(box, unit.box, clearance / 2))) return false;
        if (placed.some((other) => renderRobotSensorPlace_overlap(other.box, unit.box, clearance / 2))) return false;
        if (joints.some(([a, b]) => renderRobotSensorPlace_crosses(unit.box, body[a], body[b]))) return false;
        if (parts.some((box, j) => j !== unit.host && renderRobotSensorPlace_crosses(box, center, unit))) return false;
        return !placed.some((other) => renderRobotSensorPlace_crosses(other.box, center, unit) || renderRobotSensorPlace_crosses(unit.box, body[other.host], other));
      });
      if (!fits.length) continue;
      placed.push(renderRobotSensor_pick(fits, picks[i]));
      return;
    }
  });
  return placed;
}

/** Every place this facing offers, just past the host's box. */
function renderRobotSensorPlace_mounts(d: RenderRobotSensorDesign, facing: RenderRobotSensorFacing, body: readonly RenderRobotSensorPlaceBody[], wheels: readonly number[], helix: number | undefined, clearance: number): RenderRobotSensorPlaceUnit[] {
  const out = clearance + d.distance;
  return body.flatMap((p, host): RenderRobotSensorPlaceUnit[] => {
    const renderRobotSensorPlace_unit = (x: number, y: number, z: number, way: [number, number, number]): RenderRobotSensorPlaceUnit => ({ type: d.type, host, facing, x, y, z, way, box: renderRobotSensorPlace_box(d, { x, y, z }, way) });
    if (facing === 'up') return p.freeTop && host !== helix ? [renderRobotSensorPlace_unit(p.x, p.y + p.box.mid + p.box.y + out, p.z, [0, 1, 0])] : [];
    if (facing === 'down') return p.freeBottom && !wheels.includes(host) ? [renderRobotSensorPlace_unit(p.x, p.y + p.box.mid - p.box.y - out, p.z, [0, -1, 0])] : [];
    return SIDES.map((side) => {
      const turn = ((p.turn + side) * Math.PI) / 180;
      const way: [number, number, number] = [Math.sin(turn), 0, Math.cos(turn)];
      const far = (side % 180 ? p.box.x : p.box.z) + out;
      return renderRobotSensorPlace_unit(p.x + way[0] * far, p.y, p.z + way[2] * far, way);
    });
  });
}

export function renderRobotSensorPlace_partBox(p: Pick<RenderRobotSensorPlaceBody, 'x' | 'y' | 'z' | 'turn' | 'box'>): RenderRobotSensorPlaceBox {
  return { x: p.x, y: p.y + p.box.mid, z: p.z, hx: p.box.x, hy: p.box.y, hz: p.box.z, turn: (p.turn * Math.PI) / 180 };
}

/** What a sensor sweeps as it turns about its way: a cylinder, here its box. */
export function renderRobotSensorPlace_box(d: RenderRobotSensorDesign, at: RenderRobotSensorPlacePoint, way: [number, number, number]): RenderRobotSensorPlaceBox {
  const [x, y, z] = [at.x + (way[0] * d.depth) / 2, at.y + (way[1] * d.depth) / 2, at.z + (way[2] * d.depth) / 2];
  if (way[1]) return { x, y, z, hx: d.reach, hy: d.depth / 2, hz: d.reach, turn: 0 };
  return { x, y, z, hx: d.reach, hy: d.reach, hz: d.depth / 2, turn: Math.atan2(way[0], way[2]) };
}

/** Two boxes nearer than `gap`: their heights, then their outlines from above (separating axes). */
export function renderRobotSensorPlace_overlap(a: RenderRobotSensorPlaceBox, b: RenderRobotSensorPlaceBox, gap: number): boolean {
  if (Math.abs(a.y - b.y) >= a.hy + b.hy + gap) return false;
  const [dx, dz] = [b.x - a.x, b.z - a.z];
  for (const turn of [a.turn, a.turn + Math.PI / 2, b.turn, b.turn + Math.PI / 2]) {
    const [ux, uz] = [Math.cos(turn), -Math.sin(turn)];
    const renderRobotSensorPlace_half = (box: RenderRobotSensorPlaceBox) => Math.abs(box.hx * (ux * Math.cos(box.turn) - uz * Math.sin(box.turn))) + Math.abs(box.hz * (ux * Math.sin(box.turn) + uz * Math.cos(box.turn)));
    if (Math.abs(dx * ux + dz * uz) >= renderRobotSensorPlace_half(a) + renderRobotSensorPlace_half(b) + gap) return false;
  }
  return true;
}

/** Whether the line from `from` to `to` goes through the box. */
export function renderRobotSensorPlace_crosses(box: RenderRobotSensorPlaceBox, from: RenderRobotSensorPlacePoint, to: RenderRobotSensorPlacePoint): boolean {
  const renderRobotSensorPlace_local = (p: RenderRobotSensorPlacePoint) => {
    const [dx, dz] = [p.x - box.x, p.z - box.z];
    return [dx * Math.cos(box.turn) - dz * Math.sin(box.turn), p.y - box.y, dx * Math.sin(box.turn) + dz * Math.cos(box.turn)];
  };
  const [start, end] = [renderRobotSensorPlace_local(from), renderRobotSensorPlace_local(to)];
  let [enter, leave] = [0, 1];
  [box.hx, box.hy, box.hz].forEach((half, axis) => {
    const step = end[axis] - start[axis];
    if (Math.abs(step) < 1e-9) {
      if (Math.abs(start[axis]) >= half) leave = -1;
      return;
    }
    const [t1, t2] = [(-half - start[axis]) / step, (half - start[axis]) / step];
    enter = Math.max(enter, Math.min(t1, t2));
    leave = Math.min(leave, Math.max(t1, t2));
  });
  return enter < leave;
}
