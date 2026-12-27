// @file A built robot as single parts, each its own instance with its own design, half joints and fixed place: which part is the robot, their indexes, losing one, where a loose one is grabbed. The design plan only makes the first build. No 3D. Decisions 0038, 0039.
import type { RenderRobotBuildHalf, RenderRobotBuildHalfPose } from './renderRobotBuildHalf';
import { renderRobotBuildHalf_end, renderRobotBuildHalf_growth, renderRobotBuildHalf_length, renderRobotBuildHalf_pair } from './renderRobotBuildHalf';
import type { RenderRobotArmDesign } from './renderRobotArm';
import { renderRobotArm_level } from './renderRobotArm';
import type { RenderRobotDesignConfig, RenderRobotDesignPlan, RenderRobotDesignType } from './renderRobotDesign';
import { renderRobotDesign_isFinal } from './renderRobotDesign';
import type { RenderRobotLocomotionDesign, RenderRobotLocomotionKind } from './renderRobotLocomotion';
import type { RenderRobotPartVector } from './renderRobotPart';
import type { RenderRobotPlanJoint, RenderRobotPlanModel, RenderRobotPlanRobot } from './renderRobotPlan';
import type { RenderRobotSensorDesign } from './renderRobotSensor';

export type RenderRobotBuildType = RenderRobotDesignType | RenderRobotLocomotionKind | 'sensor';

/** A part's own design, from the robot it was made for: it goes with it to any other robot. `arm`: grabbing and laser parts' (placed by their cube `model`). */
export type RenderRobotBuildLook =
  | { kind: 'body'; model: RenderRobotPlanModel; arm?: RenderRobotArmDesign }
  | { kind: 'locomotion'; design: RenderRobotLocomotionDesign }
  | { kind: 'sensor'; design: RenderRobotSensorDesign };

export interface RenderRobotBuildPart {
  /** This instance, never used again in this robot. */
  id: number;
  type: RenderRobotBuildType;
  /** 0: a type without levels. */
  level: number;
  look: RenderRobotBuildLook;
  x: number;
  y: number;
  z: number;
  /** Degrees about the vertical (body parts). */
  turn: number;
  /** Where a sensor or the sideways helix looks (none: a helix looks up, wheels stand). */
  way?: RenderRobotPartVector;
  /** Its half joints, joined or free (growth), in its own space: they go with it. */
  halves: RenderRobotBuildHalf[];
  /** The joint's design of the robot it was made for. */
  joint: RenderRobotPlanJoint;
}

/** `stack`: one above the other; `line`: side by side. `from` and `to` are ids. */
export interface RenderRobotBuildJoint {
  from: number;
  to: number;
  kind: 'stack' | 'line';
  /** How long a solder sits between the two halves, along `from`'s (renderRobotBuildSolder); none: they meet. */
  solder?: number;
}

export interface RenderRobotBuild {
  parts: RenderRobotBuildPart[];
  joints: RenderRobotBuildJoint[];
  /** The robot's own joint, for added parts too. */
  joint: RenderRobotPlanJoint;
  /** Only guides where an added part goes: it never moves one that is there. */
  plan: RenderRobotDesignPlan;
  nextId: number;
}

/** Parts others may be joined to: every other type is final, with its one joint (user). */
export function renderRobotBuild_holds(type: RenderRobotBuildType): boolean {
  return type === 'energy' || type === 'computation' || type === 'storage';
}

/** Where a loose part is held: a point on it and a direction, in its own space (standing upright on no robot). */
export interface RenderRobotBuildAnchor {
  origin: RenderRobotPartVector;
  way: RenderRobotPartVector;
}

/** A part off its robot, still in the game. */
export interface RenderRobotBuildPiece {
  part: RenderRobotBuildPart;
  anchor: RenderRobotBuildAnchor;
}

export type RenderRobotBuildSlot = 'top' | 'bottom' | 'side';

export function renderRobotBuild_from(c: RenderRobotDesignConfig, robot: RenderRobotPlanRobot): RenderRobotBuild {
  const own = { halves: [] as RenderRobotBuildHalf[], joint: robot.joint };
  const parts = robot.parts.map((p, id): RenderRobotBuildPart => ({ id, type: p.type, level: p.level, look: { kind: 'body', model: robot.models.get(p.key) as RenderRobotPlanModel, ...(renderRobotDesign_isFinal(p.type) ? { arm: renderRobotArm_level(robot.arm, p.level) } : {}) }, x: p.x, y: p.y, z: p.z, turn: p.turn, ...own, halves: [] }));
  const joints = robot.joints.map(({ from, to, kind }): RenderRobotBuildJoint => ({ from, to, kind }));
  for (const s of robot.sensors) {
    joints.push({ from: s.host, to: parts.length, kind: s.facing === 'side' ? 'line' : 'stack' });
    parts.push({ id: parts.length, type: 'sensor', level: 0, look: { kind: 'sensor', design: robot.sensor[s.type] }, x: s.x, y: s.y, z: s.z, turn: 0, way: s.way, ...own, halves: [] });
  }
  for (const u of robot.sideHelix ? [...robot.units, robot.sideHelix] : robot.units) {
    const design = robot.locomotion[u.kind];
    joints.push({ from: u.host, to: parts.length, kind: u.way ? 'line' : 'stack' });
    parts.push({ id: parts.length, type: u.kind, level: design.level, look: { kind: 'locomotion', design }, x: u.x, y: u.y, z: u.z, turn: 0, ...(u.way ? { way: u.way } : {}), ...own, halves: [] });
  }
  // The design plan's lines go right from `from` to `to`'s left; the other joints take the end their way says.
  const plan = robot.joints.length;
  joints.forEach((j, i) => {
    const [a, b] = [parts[j.from], parts[j.to]];
    const pair = renderRobotBuildHalf_pair(renderRobotBuild_pose(a), renderRobotBuild_pose(b), j.kind === 'line');
    const line = i < plan && j.kind === 'line';
    a.halves.push({ ...pair.a, end: line ? 'right' : renderRobotBuildHalf_end(pair.a.tip, a.halves), joined: b.id, hand: 1 });
    b.halves.push({ ...pair.b, end: line ? 'left' : renderRobotBuildHalf_end(pair.b.tip, b.halves), joined: a.id, hand: -1 });
  });
  for (const p of parts) {
    if (p.look.kind !== 'body' || !renderRobotBuild_holds(p.type)) continue;
    p.halves.push(...renderRobotBuildHalf_growth(p.look.model.hull ?? p.look.model.faces, p.halves, p.type === 'storage', c.growth.length, c.growth.sideAngle));
  }
  return { parts, joints, joint: robot.joint, plan: robot.design, nextId: parts.length };
}

/** A part's place for its half joints: its outside, or how far its joint runs into it. */
function renderRobotBuild_pose(p: RenderRobotBuildPart): RenderRobotBuildHalfPose {
  const { look } = p;
  const hidden = look.kind === 'locomotion' ? (look.design.kind === 'wheels' ? look.design.hostSide : look.design.ball) : 0;
  return { x: p.x, y: p.y, z: p.z, turn: p.turn, hull: look.kind === 'body' ? look.model.hull : undefined, hidden };
}

/** The way a final part's one joint leaves it, toward its host. */
export function renderRobotBuild_out(part: Pick<RenderRobotBuildPart, 'look' | 'way'>): RenderRobotPartVector {
  if (part.look.kind === 'locomotion' && !part.way) return part.look.design.kind === 'wheels' ? [0, 1, 0] : [0, -1, 0];
  const [x, y, z] = part.way ?? [0, 1, 0];
  return [-x, -y, -z];
}

/** A final part turned to look `way` (none: upright, a sensor looking up), its half joint with it. */
export function renderRobotBuild_orient(part: RenderRobotBuildPart, way: RenderRobotPartVector | undefined): RenderRobotBuildPart {
  const { way: _way, ...rest } = part;
  const turned: RenderRobotBuildPart = way ? { ...rest, way } : rest;
  const out = renderRobotBuild_out(turned);
  const front: RenderRobotPartVector = Math.abs(out[1]) > 0.5 ? [0, 0, 1] : [0, 1, 0];
  return { ...turned, halves: part.halves.map((h) => ({ ...h, tip: out.map((k) => k * renderRobotBuildHalf_length(h.tip)) as RenderRobotPartVector, front })) };
}

export function renderRobotBuild_part(build: RenderRobotBuild, id: number): RenderRobotBuildPart {
  return build.parts.find((p) => p.id === id) as RenderRobotBuildPart;
}

/** Wheels, or a helix over the robot: beyond every other part, at its kind's one height. */
export function renderRobotBuild_isUpright(part: RenderRobotBuildPart): boolean {
  return part.look.kind === 'locomotion' && !part.way;
}

/** The part at the other end of each of its joints, and on which side of it. */
export function renderRobotBuild_links(build: RenderRobotBuild, id: number): { other: number; slot: RenderRobotBuildSlot }[] {
  return build.joints.filter((j) => j.from === id || j.to === id).map((j) => {
    const other = j.from === id ? j.to : j.from;
    return { other, slot: j.kind === 'line' ? 'side' : renderRobotBuild_part(build, other).y > renderRobotBuild_part(build, id).y ? 'top' : 'bottom' };
  });
}

/** Who the robot is: its computation system of the highest level (a tie: the oldest). */
export function renderRobotBuild_core(build: RenderRobotBuild): number {
  const brains = build.parts.filter((p) => p.type === 'computation');
  return brains.reduce((best, p) => (p.level > best.level ? p : best), brains[0] ?? build.parts[0]).id;
}

/** The parts' ids by index: 0 is the robot itself, then by how many joints away they are. So the last one holds no other. */
export function renderRobotBuild_order(build: RenderRobotBuild): number[] {
  const order = [renderRobotBuild_core(build)];
  for (let i = 0; i < order.length; i++) for (const { other } of renderRobotBuild_links(build, order[i])) if (!order.includes(other)) order.push(other);
  return order;
}

/**
 * Damage: the farthest part comes off with all its joints; nothing else moves. It keeps its half joints, now free, as its
 * neighbours keep theirs; the solder of its joints falls with it and is destroyed (user). null: only the robot itself is left.
 */
export function renderRobotBuild_lose(build: RenderRobotBuild): { build: RenderRobotBuild; piece: RenderRobotBuildPiece } | null {
  const order = renderRobotBuild_order(build);
  return order.length < 2 ? null : renderRobotBuild_take(build, order[order.length - 1], order);
}

/** This part off with all its joints, as renderRobotBuild_lose. */
export function renderRobotBuild_take(build: RenderRobotBuild, id: number, order = renderRobotBuild_order(build)): { build: RenderRobotBuild; piece: RenderRobotBuildPiece } {
  const part = renderRobotBuild_part(build, id);
  // Grabbed by the half that met its lowest indexed neighbour.
  const held = part.halves.reduce((best, h, i) => (h.joined !== null && (best < 0 || order.indexOf(h.joined) < order.indexOf(part.halves[best].joined as number)) ? i : best), -1);
  const free = { ...part, halves: part.halves.map((h) => ({ ...h, joined: null })) };
  const loose = part.look.kind === 'body' ? { ...free, x: 0, y: 0, z: 0, turn: 0 } : { ...renderRobotBuild_orient(free, undefined), x: 0, y: 0, z: 0 };
  const tip: RenderRobotPartVector = held >= 0 ? loose.halves[held].tip : [0, -1, 0];
  const long = renderRobotBuildHalf_length(tip);
  const parts = build.parts.filter((p) => p.id !== id).map((p) => (p.halves.some((h) => h.joined === id) ? { ...p, halves: p.halves.map((h) => (h.joined === id ? { ...h, joined: null } : h)) } : p));
  return {
    build: { ...build, parts, joints: build.joints.filter((j) => j.from !== id && j.to !== id) },
    piece: { part: loose, anchor: { origin: tip, way: [-tip[0] / long, -tip[1] / long, -tip[2] / long] } },
  };
}

/** The robot's base is on the ground right under this part, the lowest one; the robot turns about it. */
export function renderRobotBuild_base(build: RenderRobotBuild): RenderRobotBuildPart {
  return build.parts.reduce((low, p) => (p.y < low.y - 1e-6 ? p : low));
}
