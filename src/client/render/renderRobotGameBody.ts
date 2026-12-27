// @file A robot's build in the game as it is now: as designed, less the parts it lost, plus those it fitted, each at the joint the game remembers, so nothing moves when another part goes (decision 0078). Answers where a part would go and the parts' order. No 3D.
//
// The game names parts by `ref` (config_ROBOT_REF): n = the n-th the robot as built would lose, its main computation
// system last; more = a fitted thing. `body` is gameRobotKit_body's list: −1 − n per lost part, then code, place and
// thing id of each fitted one. In these builds a part's id is its ref for a fitted one, its own as built for the rest.
import { config_ROBOT_CODE, config_ROBOT_KINDS, config_ROBOT_MADE, config_ROBOT_MADE_LEVELS, config_ROBOT_REF } from '../../shared/config';
import type { RenderRobotBuild, RenderRobotBuildPart, RenderRobotBuildPiece } from './renderRobotBuild';
import { renderRobotBuild_holds, renderRobotBuild_links, renderRobotBuild_order, renderRobotBuild_part, renderRobotBuild_take } from './renderRobotBuild';
import { renderRobotBuildAdd_at, renderRobotBuildAdd_free, renderRobotBuildAdd_put, renderRobotBuildAdd_upgrade } from './renderRobotBuildAdd';
import type { RenderRobotDesignConfig } from './renderRobotDesign';
import { renderRobotGrowth_build, renderRobotGrowth_can, renderRobotGrowth_leaves, renderRobotGrowth_parts, renderRobotGrowth_place } from './renderRobotGrowth';
import { renderRobotMade_piece } from './renderRobotMade';
import type { RenderRobotPlanRobot } from './renderRobotPlan';
import { renderRobotPlan_key, renderRobotPlan_make } from './renderRobotPlan';
import type { RenderVariationValues } from './renderVariation';

/** A group's robot: as built, its parts loose in the order it loses them (the last: itself) and each one's id in the build. */
export interface RenderRobotGameBodyMade {
  config: RenderRobotDesignConfig;
  values: RenderVariationValues;
  plan: RenderRobotPlanRobot;
  /** What it would grow by (renderRobotGrowth_parts). */
  growth: RenderRobotBuildPart[];
  build: RenderRobotBuild;
  pieces: RenderRobotBuildPiece[];
  ids: number[];
  bodies: Map<string, RenderRobotBuild>;
  places: Map<string, number>;
}

export function renderRobotGameBody_make(config: RenderRobotDesignConfig, values: RenderVariationValues): RenderRobotGameBodyMade {
  const plan = renderRobotPlan_make(config, values);
  const growth = renderRobotGrowth_parts(config, values, plan);
  const build = renderRobotGrowth_build(config, plan, growth);
  const pieces: RenderRobotBuildPiece[] = [];
  const ids: number[] = [];
  for (let left = build; left.parts.length > 0; ) {
    const id = left.parts.length === 1 ? left.parts[0].id : (renderRobotBuild_order(left).pop() as number);
    const taken = renderRobotBuild_take(left, id);
    pieces.push(taken.piece);
    ids.push(id);
    left = taken.build;
  }
  return { config, values, plan, growth, build, pieces, ids, bodies: new Map(), places: new Map() };
}

/** A loose part by its value (levels added by upgrades in it): one its robot was built with, or a crafted one. */
export function renderRobotGameBody_piece(own: RenderRobotGameBodyMade, value: number): RenderRobotBuildPiece {
  const [extra, which] = [Math.floor(value / config_ROBOT_CODE.extra), value % config_ROBOT_CODE.extra];
  if (which >= config_ROBOT_MADE) {
    const made = which - config_ROBOT_MADE;
    return renderRobotMade_piece(own.config, own.values, own.plan, config_ROBOT_KINDS[Math.floor(made / config_ROBOT_MADE_LEVELS)], Math.max(1, made % config_ROBOT_MADE_LEVELS));
  }
  const piece = own.pieces[which % own.pieces.length];
  const model = extra > 0 && piece.part.type === 'computation' ? own.plan.models.get(renderRobotPlan_key('computation', piece.part.level + extra)) : undefined;
  return model ? { ...piece, part: { ...piece.part, level: model.level, look: { kind: 'body', model } } } : piece;
}

type RenderRobotGameBodyGet = (group: number) => RenderRobotGameBodyMade;

function renderRobotGameBody_loose(get: RenderRobotGameBodyGet, code: number): RenderRobotBuildPart {
  return renderRobotGameBody_piece(get(Math.floor(code / config_ROBOT_CODE.species)), code % config_ROBOT_CODE.species).part;
}

/** The robot as this body says (a part whose joint is gone is left out). */
export function renderRobotGameBody_build(get: RenderRobotGameBodyGet, group: number, body: readonly number[]): RenderRobotBuild {
  const own = get(group);
  const key = `${body}`;
  const done = own.bodies.get(key);
  if (done) return done;
  let { build } = own;
  let at = 0;
  for (; at < body.length && body[at] < 0; at++) {
    const id = own.ids[-1 - body[at]];
    if (id !== undefined) build = renderRobotBuild_take(build, id).build;
  }
  let waiting: [code: number, place: number, thing: number][] = [];
  for (; at + 2 < body.length; at += 3) waiting.push([body[at], body[at + 1], body[at + 2]]);
  // A part may hang on one fitted after it: around again until no more find their host.
  for (let left = -1; waiting.length > 0 && waiting.length !== left; ) {
    left = waiting.length;
    waiting = waiting.filter(([code, place, thing]) => {
      const next = renderRobotGameBody_join(own, build, renderRobotGameBody_loose(get, code), place, config_ROBOT_REF + thing);
      if (next) build = next;
      return !next;
    });
  }
  if (own.bodies.size > 200) own.bodies.clear();
  own.bodies.set(key, build);
  return build;
}

/** The half joints a part was built on, by the parts that hold it. */
const renderRobotGameBody_joints = (own: RenderRobotGameBodyMade, id: number) => own.build.parts.flatMap((p) => p.halves.flatMap((h, half) => (h.joined === id ? [{ id: p.id, half }] : [])));

function renderRobotGameBody_join(own: RenderRobotGameBodyMade, build: RenderRobotBuild, part: RenderRobotBuildPart, place: number, ref: number): RenderRobotBuild | null {
  if (place <= 0) return null;
  if (place >= config_ROBOT_REF) {
    const host = Math.floor((place - config_ROBOT_REF) / 16);
    return renderRobotGameBody_hang(own, build, part, host < config_ROBOT_REF ? own.ids[host] : host, (place - config_ROBOT_REF) % 16, ref);
  }
  const id = own.ids[place - 1];
  // A computation system grows where it is; any other hangs where the one it stands in for did.
  if (build.parts.some((p) => p.id === id)) return renderRobotBuildAdd_upgrade(build, id, part);
  for (const { id: host, half } of renderRobotGameBody_joints(own, id)) {
    const next = renderRobotGameBody_hang(own, build, part, host, half, id);
    if (next) return next;
  }
  return null;
}

function renderRobotGameBody_hang(own: RenderRobotGameBodyMade, build: RenderRobotBuild, part: RenderRobotBuildPart, host: number, half: number, id: number): RenderRobotBuild | null {
  const place = renderRobotBuildAdd_at(own.config, { ...build, nextId: id }, host, half, part);
  return place && renderRobotBuildAdd_put(build, place);
}

/** The game's name for a part of a build. */
function renderRobotGameBody_ref(own: RenderRobotGameBodyMade, id: number): number {
  return id >= config_ROBOT_REF ? id : own.ids.indexOf(id);
}

/** Where a part would go on this robot, as the game remembers it; 0 = nowhere (or a second sensor of a kind, or a final part that would leave no room to grow). */
export function renderRobotGameBody_place(get: RenderRobotGameBodyGet, group: number, body: readonly number[], code: number): number {
  const own = get(group);
  const key = `${body}|${code}`;
  let goal = own.places.get(key);
  if (goal === undefined) {
    const build = renderRobotGameBody_build(get, group, body);
    const part = renderRobotGameBody_loose(get, code);
    const { look } = part;
    const again = look.kind === 'sensor' && build.parts.some((p) => p.look.kind === 'sensor' && p.look.design.type === look.design.type);
    const back = again ? 0 : renderRobotGameBody_back(own, build, group, body, code, part);
    const place = back || again || build.parts.length === 0 ? null : renderRobotGrowth_place(own.config, build, own.growth, part);
    goal = place ? config_ROBOT_REF + 16 * renderRobotGameBody_ref(own, place.host) + place.half : back;
    if (own.places.size > 2000) own.places.clear();
    own.places.set(key, goal);
  }
  return goal;
}

/** A part the robot was built with and lost goes back where it was, while its joint there is free, nothing is in the way and it leaves room to grow: its place, or 0. */
function renderRobotGameBody_back(own: RenderRobotGameBodyMade, build: RenderRobotBuild, group: number, body: readonly number[], code: number, part: RenderRobotBuildPart): number {
  const n = (code % config_ROBOT_CODE.species) % config_ROBOT_CODE.extra;
  if (Math.floor(code / config_ROBOT_CODE.species) !== group || n >= own.ids.length) return 0;
  const lost = body.filter((k) => k < 0);
  if (!lost.includes(-1 - n) || body.slice(lost.length).some((k, i) => i % 3 === 1 && k === n + 1)) return 0;
  const free = renderRobotGameBody_joints(own, own.ids[n]).some(({ id, half }) => {
    const at = renderRobotBuildAdd_at(own.config, build, id, half, part);
    return at !== null && renderRobotBuildAdd_free(own.config, build, renderRobotBuild_part(build, id), at.part)
      && (renderRobotBuild_holds(part.type) || renderRobotGrowth_leaves(own.config, build, own.growth, at));
  });
  return free ? n + 1 : 0;
}

/** Whether a part that holds others still has a place on this robot. */
export function renderRobotGameBody_grows(get: RenderRobotGameBodyGet, group: number, body: readonly number[]): boolean {
  const own = get(group);
  const key = `${body}|grows`;
  let can = own.places.get(key);
  if (can === undefined) own.places.set(key, (can = Number(renderRobotGrowth_can(own.config, renderRobotGameBody_build(get, group, body), own.growth))));
  return can === 1;
}

/** The robot's parts by index (0: itself), and whether each holds no other. */
export function renderRobotGameBody_order(get: RenderRobotGameBodyGet, group: number, body: readonly number[]): { ref: number; bare: boolean }[] {
  const build = renderRobotGameBody_build(get, group, body);
  if (build.parts.length === 0) return [];
  return renderRobotBuild_order(build).map((id, i) => ({ ref: renderRobotGameBody_ref(get(group), id), bare: i > 0 && renderRobotBuild_links(build, id).length <= 1 }));
}
