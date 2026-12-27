// @file Puts a robot's parts together by its design plan: each part takes a random allowed place on the parts already there; a ring never passes 360° and closes when it reaches it. No 3D.
//
// A part has four places to join: top, bottom, left, right. Its front (+z) looks away from its ring's center.
import type { RenderRobotDesignPlan, RenderRobotDesignType } from './renderRobotDesign';
import { renderRobotDesign_isFinal, renderRobotDesign_join } from './renderRobotDesign';
import { renderRobotOutline_clear, renderRobotOutline_needs } from './renderRobotOutline';
import { renderVariation_rand } from './renderVariation';

export interface RenderRobotAssemblyWanted {
  type: RenderRobotDesignType;
  /** 0: a type without levels yet. */
  level: number;
  /** Its model (renderRobotPlan). */
  key: string;
}

export type RenderRobotAssemblySide = 'top' | 'bottom' | 'left' | 'right';
const OPPOSITE: Record<RenderRobotAssemblySide, RenderRobotAssemblySide> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };
const EPS = 1e-3;

/** A placed part: its center, and its turn about the vertical in degrees. */
export interface RenderRobotAssemblyPart extends RenderRobotAssemblyWanted {
  x: number;
  y: number;
  z: number;
  turn: number;
  /** Which places are taken, and by which part (index). */
  joined: Partial<Record<RenderRobotAssemblySide, number>>;
}

/** From part `from` to part `to` (indexes), center to center. A stack goes up, a line to the right. */
export interface RenderRobotAssemblyJoint {
  from: number;
  to: number;
  kind: 'stack' | 'line';
}

interface RenderRobotAssemblyPoint {
  x: number;
  y: number;
  z: number;
}

interface RenderRobotAssemblyNear {
  part: RenderRobotAssemblyPart;
  angle: number;
}

export interface RenderRobotAssemblyRobot {
  parts: RenderRobotAssemblyPart[];
  joints: RenderRobotAssemblyJoint[];
  /** Parts the design plan leaves no room for. */
  left: RenderRobotAssemblyWanted[];
  /** Rings that close (their angles add up to 360°). */
  rings: number;
}

/** `wanted` starts with the two parts every robot has (energy, computation); the rest is placed in random order. */
export function renderRobotAssembly_make(plan: RenderRobotDesignPlan, wanted: readonly RenderRobotAssemblyWanted[], seed: number): RenderRobotAssemblyRobot {
  const rand = renderVariation_rand(seed);
  const robot: RenderRobotAssemblyRobot = { parts: [{ ...wanted[0], x: 0, y: 0, z: 0, turn: 0, joined: {} }], joints: [], left: [], rings: 0 };
  const rest = wanted.slice(2);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  let waiting = [wanted[1], ...rest];
  // Again for those that found no place: a part placed since may offer one.
  for (let before = -1; waiting.length && waiting.length !== before; ) {
    before = waiting.length;
    waiting = waiting.filter((part) => !renderRobotAssembly_add(plan, robot, part, rand));
  }
  robot.left = waiting;
  robot.rings = renderRobotAssembly_closed(robot);
  return robot;
}

function renderRobotAssembly_add(plan: RenderRobotDesignPlan, robot: RenderRobotAssemblyRobot, part: RenderRobotAssemblyWanted, rand: () => number): boolean {
  const places: { at: RenderRobotAssemblyPart; joints: RenderRobotAssemblyJoint[] }[] = [];
  robot.parts.forEach((host, i) => {
    if (renderRobotDesign_isFinal(host.type)) return;
    for (const side of renderRobotAssembly_sides(plan, host, part.type)) {
      if (host.joined[side] !== undefined) continue;
      const at = renderRobotAssembly_place(plan, host, part, side);
      const joints = renderRobotAssembly_joints(plan, robot.parts, at, i, side);
      if (renderRobotAssembly_fits(plan, robot, at, joints)) places.push({ at, joints });
    }
  });
  if (!places.length) return false;
  const { at, joints } = places[Math.floor(rand() * places.length)];
  robot.parts.push(at);
  for (const joint of joints) {
    robot.joints.push(joint);
    robot.parts[joint.from].joined[joint.kind === 'stack' ? 'top' : 'right'] = joint.to;
    robot.parts[joint.to].joined[joint.kind === 'stack' ? 'bottom' : 'left'] = joint.from;
  }
  return true;
}

/** Where on `host` a part of this type may go. */
export function renderRobotAssembly_sides(plan: RenderRobotDesignPlan, host: Pick<RenderRobotAssemblyPart, 'type'>, type: RenderRobotDesignType): RenderRobotAssemblySide[] {
  const join = renderRobotDesign_join(plan, host.type, type);
  if (join.kind === 'none') return [];
  if (join.kind === 'line') return ['left', 'right'];
  if (host.type === type) return ['top', 'bottom'];
  return [join.top === type ? 'top' : 'bottom'];
}

export function renderRobotAssembly_place(plan: RenderRobotDesignPlan, host: Pick<RenderRobotAssemblyPart, 'type' | 'x' | 'y' | 'z' | 'turn'>, part: RenderRobotAssemblyWanted, side: RenderRobotAssemblySide): RenderRobotAssemblyPart {
  const join = renderRobotDesign_join(plan, host.type, part.type);
  const sign = side === 'top' || side === 'right' ? 1 : -1;
  const turn = renderRobotAssembly_turned(host.turn + sign * join.angle);
  const { type, level, key } = part;
  if (join.kind === 'stack') return { type, level, key, x: host.x, y: host.y + sign * join.distance, z: host.z, turn, joined: {} };
  const [cx, cz] = renderRobotAssembly_center(plan, host);
  const around = renderRobotAssembly_rad(turn);
  return { type, level, key, x: cx + plan.radius[type] * Math.sin(around), y: host.y, z: cz + plan.radius[type] * Math.cos(around), turn, joined: {} };
}

/** The joint to the host, and to every other part the new one meets exactly as the plan says (a ring closing). */
function renderRobotAssembly_joints(plan: RenderRobotDesignPlan, parts: RenderRobotAssemblyPart[], at: RenderRobotAssemblyPart, host: number, side: RenderRobotAssemblySide): RenderRobotAssemblyJoint[] {
  const self = parts.length;
  const joints: RenderRobotAssemblyJoint[] = [];
  const taken = new Set<RenderRobotAssemblySide>();
  const renderRobotAssembly_link = (other: number, otherSide: RenderRobotAssemblySide) => {
    const kind = otherSide === 'top' || otherSide === 'bottom' ? 'stack' : 'line';
    const forward = otherSide === 'top' || otherSide === 'right';
    joints.push(forward ? { from: other, to: self, kind } : { from: self, to: other, kind });
    taken.add(OPPOSITE[otherSide]);
  };
  renderRobotAssembly_link(host, side);
  parts.forEach((other, i) => {
    // A final part has one joint only.
    if (i === host || renderRobotDesign_isFinal(at.type) || renderRobotDesign_isFinal(other.type)) return;
    for (const otherSide of renderRobotAssembly_sides(plan, other, at.type)) {
      if (other.joined[otherSide] !== undefined || taken.has(OPPOSITE[otherSide])) continue;
      const there = renderRobotAssembly_place(plan, other, at, otherSide);
      if (Math.hypot(there.x - at.x, there.y - at.y, there.z - at.z) > EPS || !renderRobotAssembly_same(there.turn, at.turn)) continue;
      renderRobotAssembly_link(i, otherSide);
      return;
    }
  });
  return joints;
}

function renderRobotAssembly_fits(plan: RenderRobotDesignPlan, robot: RenderRobotAssemblyRobot, at: RenderRobotAssemblyPart, joints: RenderRobotAssemblyJoint[]): boolean {
  if (robot.parts.some((other) => renderRobotAssembly_overlap(plan, other, at))) return false;
  if (renderRobotAssembly_column(robot.parts, joints, robot.parts.length) > plan.maxStack) return false;
  // The next part each way round the ring is never nearer than the pair's own angle, so what is left of the 360° is enough.
  const self = robot.parts.length;
  const near = renderRobotAssembly_neighbors(plan, robot.parts, at);
  if (near) {
    for (const { part, angle } of [near.right, near.left]) {
      const join = renderRobotDesign_join(plan, part.type, at.type);
      if (join.kind === 'line' && angle < join.angle - EPS) return false;
    }
    // Joints only link neighbors: none may span over a part of the ring.
    if (robot.parts.indexOf(near.right.part) === near.left.part.joined.right && near.left.part !== near.right.part) return false;
    for (const joint of joints) {
      if (joint.kind !== 'line') continue;
      const [side, other] = joint.from === self ? [near.right, joint.to] : [near.left, joint.from];
      if (robot.parts[other] !== side.part) return false;
    }
  }
  // No joint may run through a part it does not join.
  const all = [...robot.parts, at];
  if (robot.joints.some((j) => renderRobotAssembly_crosses(plan, all[j.from], all[j.to], at))) return false;
  return !joints.some((j) => all.some((part, i) => i !== j.from && i !== j.to && renderRobotAssembly_crosses(plan, all[j.from], all[j.to], part)));
}

/** How many parts would stand one on another with the new part (index `self`) among them. */
function renderRobotAssembly_column(parts: RenderRobotAssemblyPart[], joints: RenderRobotAssemblyJoint[], self: number): number {
  let count = 1;
  for (const joint of joints) {
    if (joint.kind !== 'stack') continue;
    const [side, first]: ['top' | 'bottom', number] = joint.from === self ? ['top', joint.to] : ['bottom', joint.from];
    for (let i: number | undefined = first; i !== undefined; i = parts[i].joined[side]) count++;
  }
  return count;
}

/** The nearest part each way round on the same ring, and how many degrees away (null: alone on it). */
function renderRobotAssembly_neighbors(plan: RenderRobotDesignPlan, parts: RenderRobotAssemblyPart[], at: RenderRobotAssemblyPart): { right: RenderRobotAssemblyNear; left: RenderRobotAssemblyNear } | null {
  const [cx, cz] = renderRobotAssembly_center(plan, at);
  const mates = parts.filter((p) => {
    const [x, z] = renderRobotAssembly_center(plan, p);
    return Math.abs(p.y - at.y) < EPS && Math.hypot(x - cx, z - cz) < EPS;
  });
  if (!mates.length) return null;
  const renderRobotAssembly_nearest = (way: number): RenderRobotAssemblyNear => mates
    .map((part) => ({ part, angle: renderRobotAssembly_turned(way * (part.turn - at.turn)) }))
    .reduce((p, q) => (q.angle < p.angle ? q : p));
  return { right: renderRobotAssembly_nearest(1), left: renderRobotAssembly_nearest(-1) };
}

/** Rings that close: going right from a part comes back to it. Two parts 180° apart, both joints in one, count too. */
function renderRobotAssembly_closed(robot: RenderRobotAssemblyRobot): number {
  const seen = new Set<number>();
  let rings = 0;
  robot.parts.forEach((_, start) => {
    let i: number | undefined = start;
    while (i !== undefined && !seen.has(i)) {
      seen.add(i);
      i = robot.parts[i].joined.right;
      if (i === start) rings++;
    }
  });
  return rings;
}

function renderRobotAssembly_center(plan: RenderRobotDesignPlan, part: Pick<RenderRobotAssemblyPart, 'type' | 'x' | 'z' | 'turn'>): [number, number] {
  const turn = renderRobotAssembly_rad(part.turn);
  return [part.x - plan.radius[part.type] * Math.sin(turn), part.z - plan.radius[part.type] * Math.cos(turn)];
}

/** Two parts nearer than half the clearance: by their heights, then by their outlines from above. */
function renderRobotAssembly_overlap(plan: RenderRobotDesignPlan, p: RenderRobotAssemblyPart, q: RenderRobotAssemblyPart): boolean {
  const gap = plan.clearance / 2;
  if (Math.abs(p.y + plan.envelope[p.type].mid - q.y - plan.envelope[q.type].mid) >= plan.envelope[p.type].y + plan.envelope[q.type].y + gap) return false;
  const turn = renderRobotAssembly_rad(p.turn);
  const [dx, dz] = [q.x - p.x, q.z - p.z];
  const needs = renderRobotOutline_needs(plan.outline[p.type], plan.outline[q.type], renderRobotAssembly_turned(q.turn - p.turn), gap);
  return !renderRobotOutline_clear(needs, dx * Math.cos(turn) - dz * Math.sin(turn), dx * Math.sin(turn) + dz * Math.cos(turn));
}

/** Whether the line between two parts' centers goes through a third part's box. */
export function renderRobotAssembly_crosses(plan: RenderRobotDesignPlan, from: RenderRobotAssemblyPoint, to: RenderRobotAssemblyPoint, part: RenderRobotAssemblyPart): boolean {
  const box = plan.envelope[part.type];
  const turn = renderRobotAssembly_rad(part.turn);
  const renderRobotAssembly_local = (p: RenderRobotAssemblyPoint) => {
    const [dx, dz] = [p.x - part.x, p.z - part.z];
    return [dx * Math.cos(turn) - dz * Math.sin(turn), p.y - part.y - box.mid, dx * Math.sin(turn) + dz * Math.cos(turn)];
  };
  const [start, end] = [renderRobotAssembly_local(from), renderRobotAssembly_local(to)];
  let [enter, leave] = [0, 1];
  [box.x, box.y, box.z].forEach((half, axis) => {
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

/** A turn brought into 0 … 360. */
function renderRobotAssembly_turned(degrees: number): number {
  return ((degrees % 360) + 360) % 360;
}

function renderRobotAssembly_same(a: number, b: number): boolean {
  const apart = renderRobotAssembly_turned(a - b);
  return apart < EPS || apart > 360 - EPS;
}

function renderRobotAssembly_rad(degrees: number): number {
  return (degrees * Math.PI) / 180;
}
