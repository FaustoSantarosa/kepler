// @file A robot can always grow (user 2026-12-26, decision 0098): a final part (laser, grabber, wheels, helix, sensor) joins only where, with it there, a part that holds others still finds a place; and no robot is built without one. No 3D.
//
// "Can grow" is tried, not counted: a free half joint may have no room around it, so a small battery and a small storage
// of the robot's own design look for a place as any part would.
import type { RenderRobotBuild, RenderRobotBuildPart } from './renderRobotBuild';
import { renderRobotBuild_from, renderRobotBuild_holds, renderRobotBuild_part, renderRobotBuild_take } from './renderRobotBuild';
import type { RenderRobotBuildAddPlace } from './renderRobotBuildAdd';
import { renderRobotBuildAdd_place, renderRobotBuildAdd_put } from './renderRobotBuildAdd';
import { renderRobotBuildHalf_length, renderRobotBuildHalf_world } from './renderRobotBuildHalf';
import type { RenderRobotDesignConfig } from './renderRobotDesign';
import { renderRobotMade_piece } from './renderRobotMade';
import type { RenderRobotPartVector } from './renderRobotPart';
import type { RenderRobotPlanRobot } from './renderRobotPlan';
import type { RenderVariationValues } from './renderVariation';

/** Two directions to grow in are at least this far apart (degrees). */
const WAY = 60;

/** The parts a robot of this design would grow by. */
export function renderRobotGrowth_parts(c: RenderRobotDesignConfig, v: RenderVariationValues, robot: RenderRobotPlanRobot): RenderRobotBuildPart[] {
  return (['battery', 'storage'] as const).map((kind) => renderRobotMade_piece(c, v, robot, kind, 1).part);
}

/** Whether one of those has a place on it. */
export function renderRobotGrowth_can(c: RenderRobotDesignConfig, build: RenderRobotBuild, growth: readonly RenderRobotBuildPart[]): boolean {
  return growth.some((part) => renderRobotBuildAdd_place(c, build, part) !== null);
}

/** Whether it can grow in more than one direction: two of those places look out at least WAY degrees apart, and with a part at one the other is still free. */
export function renderRobotGrowth_spreads(c: RenderRobotDesignConfig, build: RenderRobotBuild, growth: readonly RenderRobotBuildPart[]): boolean {
  const own = new Set(build.parts.map((p) => p.id));
  const places = renderRobotGrowth_places(c, build, growth);
  return places.some((one) => {
    const way = renderRobotGrowth_way(build, one);
    const apart = places.filter((other) => renderRobotGrowth_dot(way, renderRobotGrowth_way(build, other)) <= Math.cos((WAY * Math.PI) / 180));
    if (!apart.length) return false;
    const left = renderRobotGrowth_places(c, renderRobotBuildAdd_put(build, one), growth).filter((p) => own.has(p.host));
    return apart.some((other) => left.some((p) => p.host === other.host && p.half === other.half));
  });
}

/** Every place one of those has on it. */
function renderRobotGrowth_places(c: RenderRobotDesignConfig, build: RenderRobotBuild, growth: readonly RenderRobotBuildPart[]): RenderRobotBuildAddPlace[] {
  const places: RenderRobotBuildAddPlace[] = [];
  for (const part of growth) renderRobotBuildAdd_place(c, build, part, (place) => (places.push(place), false)); // refused, so it tries them all
  return places;
}

/** Which way a place's half joint looks out, 1 long. */
function renderRobotGrowth_way(build: RenderRobotBuild, { host, half }: RenderRobotBuildAddPlace): RenderRobotPartVector {
  const { turn, halves } = renderRobotBuild_part(build, host);
  const long = renderRobotBuildHalf_length(halves[half].tip);
  return renderRobotBuildHalf_world(turn, halves[half].tip).map((k) => k / long) as RenderRobotPartVector;
}

const renderRobotGrowth_dot = (a: RenderRobotPartVector, b: RenderRobotPartVector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Whether the robot can still grow with this part at this place. */
export function renderRobotGrowth_leaves(c: RenderRobotDesignConfig, build: RenderRobotBuild, growth: readonly RenderRobotBuildPart[], place: RenderRobotBuildAddPlace): boolean {
  return renderRobotGrowth_can(c, renderRobotBuildAdd_put(build, place), growth);
}

/** Where a part joins the robot (renderRobotBuildAdd_place): the first place that leaves room to grow; with none, a final part goes nowhere (null) and one that holds others at the first place it fits. */
export function renderRobotGrowth_place(c: RenderRobotDesignConfig, build: RenderRobotBuild, growth: readonly RenderRobotBuildPart[], piece: RenderRobotBuildPart): RenderRobotBuildAddPlace | null {
  const place = renderRobotBuildAdd_place(c, build, piece, (at) => renderRobotGrowth_leaves(c, build, growth, at));
  return place ?? (renderRobotBuild_holds(piece.type) ? renderRobotBuildAdd_place(c, build, piece) : null);
}

/** The robot as built: its design; where that has no room to grow (about one in five), final parts come off until it has, and each goes back on where it leaves room, if anywhere. One that has none even so (about one in a hundred) stays as designed: the game rolls it again (renderRobotGame). */
export function renderRobotGrowth_build(c: RenderRobotDesignConfig, robot: RenderRobotPlanRobot, growth: readonly RenderRobotBuildPart[]): RenderRobotBuild {
  let build = renderRobotBuild_from(c, robot);
  const off: RenderRobotBuildPart[] = [];
  while (!renderRobotGrowth_can(c, build, growth)) {
    const less = renderRobotGrowth_spare(build).map((id) => renderRobotBuild_take(build, id));
    if (!less.length) return renderRobotBuild_from(c, robot);
    const next = less.find((taken) => renderRobotGrowth_can(c, taken.build, growth)) ?? less[0];
    off.unshift(next.piece.part);
    ({ build } = next);
  }
  for (const part of off) {
    const place = renderRobotGrowth_place(c, build, growth, part);
    if (place) build = renderRobotBuildAdd_put(build, place);
  }
  return build;
}

/** Its final parts, those it can best do without first: of a kind it has more of, then sensors, helix, grabber, wheels, its only laser last; never a helix over it while it has a sideways one. */
function renderRobotGrowth_spare(build: RenderRobotBuild): number[] {
  const renderRobotGrowth_kind = (p: RenderRobotBuildPart) => (p.look.kind === 'sensor' ? p.look.design.type : p.type);
  const order = ['sensor', 'helix', 'grabbing', 'wheels', 'laser'];
  const sideways = build.parts.some((p) => p.type === 'helix' && p.way);
  return build.parts.filter((p) => !renderRobotBuild_holds(p.type) && !(sideways && p.type === 'helix' && !p.way))
    .map((p) => ({ id: p.id, only: build.parts.filter((q) => renderRobotGrowth_kind(q) === renderRobotGrowth_kind(p)).length === 1, rank: order.indexOf(p.type) }))
    .sort((a, b) => Number(a.only) - Number(b.only) || a.rank - b.rank)
    .map(({ id }) => id);
}
