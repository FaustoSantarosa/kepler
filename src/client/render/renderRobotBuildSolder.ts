// @file Solder: a box of the joint's material between two half joints that do not meet as one joint (other designs, other ways) or must be longer (wheels and helices level with their kind). Along the first half's axis, wide enough for the footprints of both halves. No 3D. Decision 0042.
import type { RenderRobotBuild, RenderRobotBuildJoint, RenderRobotBuildPart } from './renderRobotBuild';
import { renderRobotBuild_part } from './renderRobotBuild';
import type { RenderRobotBuildHalf } from './renderRobotBuildHalf';
import { renderRobotBuildHalf_footprint, renderRobotBuildHalf_length, renderRobotBuildHalf_world } from './renderRobotBuildHalf';
import type { RenderRobotPartVector } from './renderRobotPart';

/** A solder in the robot: from `at` (the first half's tip) `length` along `axis`, `width` and `depth` half sizes along `side` and `front`. */
export interface RenderRobotBuildSolderPose {
  at: RenderRobotPartVector;
  axis: RenderRobotPartVector;
  side: RenderRobotPartVector;
  front: RenderRobotPartVector;
  length: number;
  width: number;
  depth: number;
}

const EPS = 1e-6;

function renderRobotBuildSolder_dot(a: readonly number[], b: readonly number[]): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function renderRobotBuildSolder_cross(a: readonly number[], b: readonly number[]): RenderRobotPartVector {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function renderRobotBuildSolder_unit(v: readonly number[]): RenderRobotPartVector {
  const long = renderRobotBuildHalf_length(v as RenderRobotPartVector) || 1;
  return [v[0] / long, v[1] / long, v[2] / long];
}

/** A half's way and cross-section's up in the world. */
export function renderRobotBuildSolder_axes(part: RenderRobotBuildPart, half: RenderRobotBuildHalf): { way: RenderRobotPartVector; front: RenderRobotPartVector } {
  return { way: renderRobotBuildSolder_unit(renderRobotBuildHalf_world(part.turn, half.tip)), front: renderRobotBuildHalf_world(part.turn, half.front) };
}

/** Whether two halves, tip on tip, look like one joint: opposite ways, and their ends' corners as drawn the same points. */
export function renderRobotBuildSolder_matches(a: RenderRobotBuildPart, ha: RenderRobotBuildHalf, b: RenderRobotBuildPart, hb: RenderRobotBuildHalf): boolean {
  const [x, y] = [renderRobotBuildSolder_axes(a, ha), renderRobotBuildSolder_axes(b, hb)];
  if (renderRobotBuildSolder_dot(x.way, y.way) > -1 + EPS) return false;
  const [p, q] = [renderRobotBuildHalf_footprint(a.joint, a.turn, ha), renderRobotBuildHalf_footprint(b.joint, b.turn, hb)];
  const renderRobotBuildSolder_near = (from: RenderRobotPartVector[], to: RenderRobotPartVector[]) => from.every((u) => to.some((w) => Math.hypot(u[0] - w[0], u[1] - w[1], u[2] - w[2]) < 1e-5));
  return renderRobotBuildSolder_near(p, q) && renderRobotBuildSolder_near(q, p);
}

/** How far a half's cross-section reaches along `u` (square to the solder's axis): its prisms' middles, and each one's circle. */
function renderRobotBuildSolder_reach(part: RenderRobotBuildPart, half: RenderRobotBuildHalf, u: RenderRobotPartVector): number {
  const { way, front } = renderRobotBuildSolder_axes(part, half);
  const side = renderRobotBuildSolder_unit(renderRobotBuildSolder_cross(way, front));
  const up = renderRobotBuildSolder_cross(side, way);
  const circle = part.joint.radius * Math.sqrt(Math.max(0, 1 - renderRobotBuildSolder_dot(u, way) ** 2));
  return Math.max(...part.joint.prisms.map((p) => Math.abs(p.x * renderRobotBuildSolder_dot(side, u) + p.z * renderRobotBuildSolder_dot(up, u)) + circle));
}

/** The joint's solder, null if it has none. `margin`: how much wider than the halves' footprints. */
export function renderRobotBuildSolder_pose(build: RenderRobotBuild, joint: RenderRobotBuildJoint, margin: number): RenderRobotBuildSolderPose | null {
  if (!joint.solder) return null;
  const [a, b] = [renderRobotBuild_part(build, joint.from), renderRobotBuild_part(build, joint.to)];
  const [ha, hb] = [a.halves.find((h) => h.joined === b.id), b.halves.find((h) => h.joined === a.id)];
  if (!ha || !hb) return null;
  const { way: axis, front: up } = renderRobotBuildSolder_axes(a, ha);
  // Square to the axis, the first half's up as near as it can.
  const front = renderRobotBuildSolder_unit(up.map((k, i) => k - axis[i] * renderRobotBuildSolder_dot(up, axis)));
  const side = renderRobotBuildSolder_cross(axis, front);
  const tip = renderRobotBuildHalf_world(a.turn, ha.tip);
  const renderRobotBuildSolder_fit = (u: RenderRobotPartVector) => Math.max(renderRobotBuildSolder_reach(a, ha, u), renderRobotBuildSolder_reach(b, hb, u)) + margin;
  return { at: [a.x + tip[0], a.y + tip[1], a.z + tip[2]], axis, side, front, length: joint.solder, width: renderRobotBuildSolder_fit(side), depth: renderRobotBuildSolder_fit(front) };
}
