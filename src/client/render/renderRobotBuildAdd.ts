// @file Adding a part (its own or another robot's) to a built robot, and upgrading one. An added part joins its half joint to a free one of the lowest indexed part that takes it, clear of the rest, with a solder between when they do not match; only wheels and helices move, longer, to stay level with their kind. No 3D. Decisions 0038-0040, 0042.
import type { RenderRobotBuild, RenderRobotBuildPart } from './renderRobotBuild';
import { renderRobotBuild_holds, renderRobotBuild_isUpright, renderRobotBuild_order, renderRobotBuild_orient, renderRobotBuild_part } from './renderRobotBuild';
import type { RenderRobotBuildHalfEnd } from './renderRobotBuildHalf';
import { renderRobotBuildHalf_length, renderRobotBuildHalf_world } from './renderRobotBuildHalf';
import { renderRobotBuildSolder_axes, renderRobotBuildSolder_matches } from './renderRobotBuildSolder';
import type { RenderRobotDesignConfig, RenderRobotDesignType } from './renderRobotDesign';
import { renderRobotDesign_isArmed } from './renderRobotDesign';
import { renderRobotLocomotion_ground } from './renderRobotLocomotion';
import { renderRobotLocomotionPlace_box } from './renderRobotLocomotionPlace';
import type { RenderRobotOutline } from './renderRobotOutline';
import { renderRobotOutline_clear, renderRobotOutline_make, renderRobotOutline_needs } from './renderRobotOutline';
import type { RenderRobotPartFace, RenderRobotPartVector } from './renderRobotPart';
import type { RenderRobotSensorPlaceBox } from './renderRobotSensorPlace';
import { renderRobotSensorPlace_box, renderRobotSensorPlace_crosses, renderRobotSensorPlace_overlap } from './renderRobotSensorPlace';

const OUTLINES = new WeakMap<object, RenderRobotOutline>();
const OPPOSITE: Record<RenderRobotBuildHalfEnd, RenderRobotBuildHalfEnd> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };

/** Where a part joins: the free half joint `half` (index) of part `host`, with the part standing there and `solder` long between them. */
export interface RenderRobotBuildAddPlace {
  host: number;
  half: number;
  part: RenderRobotBuildPart;
  solder: number;
  /** Wheels or helices already there that go out with a longer solder, to stay level with the new one. */
  longer: { id: number; solder: number; x: number; y: number; z: number }[];
}

const EPS = 1e-6;

/** The free ends a part takes, the first preferred (user): wheels only under, a helix over first. */
function renderRobotBuildAdd_ends(part: RenderRobotBuildPart): RenderRobotBuildHalfEnd[] {
  if (part.type === 'wheels') return ['bottom'];
  if (part.type === 'helix') return ['top', 'left', 'right'];
  // An armed part never hangs under another (user).
  if (part.look.kind === 'body' && renderRobotDesign_isArmed(part.type as RenderRobotDesignType)) return ['left', 'right', 'top'];
  return ['bottom', 'left', 'right', 'top'];
}

/**
 * Where this part joins the robot, always the same: the lowest indexed part with a free half joint that takes it, its ends
 * in the order of renderRobotBuildAdd_ends. Under a bottom part only wheels, or anything once the robot has wheels (user);
 * one helix sideways at most. `allowed`: what else a place must pass (renderRobotGrowth). null: nowhere, so the game offers no "Assembly".
 */
export function renderRobotBuildAdd_place(c: RenderRobotDesignConfig, build: RenderRobotBuild, piece: RenderRobotBuildPart, allowed: (place: RenderRobotBuildAddPlace) => boolean = () => true): RenderRobotBuildAddPlace | null {
  const lowest = Math.min(...build.parts.filter((p) => renderRobotBuild_holds(p.type)).map((p) => p.y));
  const wheeled = build.parts.some((p) => p.type === 'wheels');
  const sideways = build.parts.some((p) => p.type === 'helix' && p.way);
  for (const id of renderRobotBuild_order(build)) {
    const host = renderRobotBuild_part(build, id);
    if (!renderRobotBuild_holds(host.type)) continue;
    const isLow = host.y - lowest <= c.endRange + 1e-3;
    for (const end of renderRobotBuildAdd_ends(piece)) {
      const half = host.halves.findIndex((h) => h.end === end && h.joined === null);
      if (half < 0) continue;
      if (end === 'bottom' && (piece.type === 'wheels' ? !isLow : isLow && !wheeled)) continue;
      if (piece.type === 'helix' && end !== 'top' && sideways) continue;
      const posed = renderRobotBuildAdd_pose(build, host, half, piece);
      const place = posed && renderRobotBuildAdd_solder(c, build, host, half, posed);
      if (place && renderRobotBuildAdd_free(c, build, host, place.part) && allowed(place)) return place;
    }
  }
  return null;
}

/** The place at one half joint (index) of part `host`, whatever is around it; null: it has no such half free, or the part none to meet it. */
export function renderRobotBuildAdd_at(c: RenderRobotDesignConfig, build: RenderRobotBuild, host: number, half: number, piece: RenderRobotBuildPart): RenderRobotBuildAddPlace | null {
  const on = build.parts.find((p) => p.id === host);
  if (!on?.halves[half] || on.halves[half].joined !== null) return null;
  const posed = renderRobotBuildAdd_pose(build, on, half, piece) ?? renderRobotBuildAdd_pose(build, on, half, renderRobotBuildAdd_aimed(piece, OPPOSITE[on.halves[half].end]));
  return posed && renderRobotBuildAdd_solder(c, build, on, half, posed);
}

/** An arm turned about its shoulder so its one half joint leaves by this end (one that stands in for another takes its joint). */
function renderRobotBuildAdd_aimed(piece: RenderRobotBuildPart, end: RenderRobotBuildHalfEnd): RenderRobotBuildPart {
  if (piece.look.kind !== 'body' || !piece.look.arm || piece.halves.length !== 1) return piece;
  const [half] = piece.halves;
  const long = renderRobotBuildHalf_length(half.tip);
  const upright = end === 'top' || end === 'bottom';
  const tip: RenderRobotPartVector = upright ? [0, end === 'top' ? long : -long, 0] : [end === 'right' ? long : -long, 0, 0];
  return { ...piece, halves: [{ ...half, end, tip, front: upright ? [0, 0, 1] : [0, 1, 0] }] };
}

/** The robot with the part there, both half joints joined. */
export function renderRobotBuildAdd_put(build: RenderRobotBuild, place: RenderRobotBuildAddPlace): RenderRobotBuild {
  const end = renderRobotBuild_part(build, place.host).halves[place.half].end;
  const joint = { from: place.host, to: place.part.id, kind: end === 'top' || end === 'bottom' ? 'stack' as const : 'line' as const, ...(place.solder ? { solder: place.solder } : {}) };
  const parts = build.parts.map((p) => {
    const moved = place.longer.find((l) => l.id === p.id);
    if (moved) return { ...p, x: moved.x, y: moved.y, z: moved.z };
    return p.id === place.host ? { ...p, halves: p.halves.map((h, i) => (i === place.half ? { ...h, joined: place.part.id } : h)) } : p;
  });
  const joints = build.joints.map((j) => {
    const moved = place.longer.find((l) => l.id === j.to);
    return moved ? { ...j, solder: moved.solder } : j;
  });
  return { ...build, parts: [...parts, place.part], joints: [...joints, joint], nextId: build.nextId + 1 };
}

/** How far out a wheel or a helix over or under the robot reaches: wheels where they touch the ground, helices at their plates. */
function renderRobotBuildAdd_out(part: RenderRobotBuildPart): number {
  if (part.look.kind !== 'locomotion') return 0;
  return part.look.design.kind === 'helix' ? part.y : -part.y - renderRobotLocomotion_ground(part.look.design);
}

/**
 * The place with its solder: none where the halves match, else `solder.length`. Wheels and helices over or under the robot
 * stay level with their kind (user): a new one too short gets a solder that long (at least that), one too long sets the
 * level and those already there get a solder, or a longer one, in their joints.
 */
function renderRobotBuildAdd_solder(c: RenderRobotDesignConfig, build: RenderRobotBuild, host: RenderRobotBuildPart, at: number, posed: RenderRobotBuildPart): RenderRobotBuildAddPlace {
  const half = host.halves[at];
  const own = posed.halves.find((h) => h.joined === host.id);
  const least = own && renderRobotBuildSolder_matches(host, half, posed, own) ? 0 : c.solder.length;
  const axis = renderRobotBuildSolder_axes(host, half).way;
  const renderRobotBuildAdd_longer = (p: RenderRobotBuildPart, way: readonly number[], by: number) => ({ ...p, x: p.x + way[0] * by, y: p.y + way[1] * by, z: p.z + way[2] * by });
  const others = renderRobotBuild_isUpright(posed) ? build.parts.filter((p) => p.type === posed.type && renderRobotBuild_isUpright(p)) : [];
  const renderRobotBuildAdd_at = (solder: number, longer: RenderRobotBuildAddPlace['longer'] = []) => ({ host: host.id, half: at, part: renderRobotBuildAdd_longer(posed, axis, solder), solder, longer });
  if (!others.length) return renderRobotBuildAdd_at(least);
  const level = Math.max(...others.map(renderRobotBuildAdd_out));
  const short = level - renderRobotBuildAdd_out(posed);
  const solder = Math.max(short > EPS ? short / (Math.abs(axis[1]) || 1) : 0, least);
  const beyond = renderRobotBuildAdd_out(renderRobotBuildAdd_longer(posed, axis, solder)) - level;
  if (beyond <= EPS) return renderRobotBuildAdd_at(solder);
  return renderRobotBuildAdd_at(solder, others.flatMap((p) => {
    const joint = build.joints.find((j) => j.to === p.id);
    const from = joint && renderRobotBuild_part(build, joint.from);
    const theirs = from?.halves.find((h) => h.joined === p.id);
    if (!joint || !from || !theirs) return [];
    const way = renderRobotBuildSolder_axes(from, theirs).way;
    const by = beyond / (Math.abs(way[1]) || 1);
    const { x, y, z } = renderRobotBuildAdd_longer(p, way, by);
    return [{ id: p.id, solder: (joint.solder ?? 0) + by, x, y, z }];
  }));
}

/**
 * The part with its half joint's tip on the host's: a body part upright, by its opposite end (under a bottom end its top
 * one), turned so that a side half looks back at the host's; a final part looking out along the host's half (wheels and a
 * helix over it upright, a helix to a side level). null: it has no such half joint free.
 */
function renderRobotBuildAdd_pose(build: RenderRobotBuild, host: RenderRobotBuildPart, at: number, piece: RenderRobotBuildPart): RenderRobotBuildPart | null {
  const half = host.halves[at];
  const reach = renderRobotBuildHalf_world(host.turn, half.tip);
  const way = reach.map((k) => k / renderRobotBuildHalf_length(reach)) as RenderRobotPartVector;
  let part: RenderRobotBuildPart;
  let own: number;
  if (piece.look.kind === 'body') {
    const want = OPPOSITE[half.end];
    const renderRobotBuildAdd_unjoined = (end: RenderRobotBuildHalfEnd) => piece.halves.findIndex((h) => h.end === end && h.joined === null);
    own = renderRobotBuildAdd_unjoined(want);
    if (own < 0 && (want === 'left' || want === 'right')) own = renderRobotBuildAdd_unjoined(half.end);
    if (own < 0) return null;
    const mine = piece.halves[own].tip;
    const side = want === 'left' || want === 'right';
    const turn = side ? ((Math.atan2(-way[0], -way[2]) - Math.atan2(mine[0], mine[2])) * 180) / Math.PI : host.turn;
    part = { ...piece, turn: ((turn % 360) + 360) % 360 };
  } else {
    if (!piece.halves.length) return null;
    own = 0;
    const level = Math.hypot(way[0], way[2]) || 1;
    const look = piece.type === 'wheels' || (piece.type === 'helix' && half.end === 'top') ? undefined : piece.type === 'helix' ? [way[0] / level, 0, way[2] / level] as RenderRobotPartVector : way;
    const turned = renderRobotBuild_orient(piece, look);
    // Its cross-section turned as the host's.
    part = { ...turned, halves: turned.halves.map((h, i) => (i === 0 ? { ...h, front: renderRobotBuildHalf_world(host.turn, half.front) } : h)) };
  }
  const tip = renderRobotBuildHalf_world(part.turn, part.halves[own].tip);
  return {
    ...part,
    id: build.nextId,
    x: host.x + reach[0] - tip[0],
    y: host.y + reach[1] - tip[1],
    z: host.z + reach[2] - tip[2],
    halves: part.halves.map((h, i) => (i === own ? { ...h, joined: host.id } : h)),
  };
}

/** Another part of the same type in the place of part `id`, its half joints and place kept. null: another type (or a second sensor of a kind). */
export function renderRobotBuildAdd_upgrade(build: RenderRobotBuild, id: number, piece: RenderRobotBuildPart): RenderRobotBuild | null {
  const { look } = piece;
  if (renderRobotBuild_part(build, id).type !== piece.type) return null;
  if (look.kind === 'sensor' && build.parts.some((p) => p.id !== id && p.look.kind === 'sensor' && p.look.design.type === look.design.type)) return null;
  return { ...build, parts: build.parts.map((p) => (p.id === id ? { ...p, level: piece.level, look } : p)) };
}

/** Clear of every part, its joint through none, and no joint through it. */
export function renderRobotBuildAdd_free(c: RenderRobotDesignConfig, build: RenderRobotBuild, host: RenderRobotBuildPart, posed: RenderRobotBuildPart): boolean {
  const box = renderRobotBuildAdd_box(c, posed);
  for (const other of build.parts) {
    const there = renderRobotBuildAdd_box(c, other);
    if (renderRobotBuildAdd_overlap(c, other, there, posed, box)) return false;
    if (other.id !== host.id && renderRobotSensorPlace_crosses(there, host, posed)) return false;
  }
  return !build.joints.some((j) => renderRobotSensorPlace_crosses(box, renderRobotBuild_part(build, j.from), renderRobotBuild_part(build, j.to)));
}

/** Whether two parts are nearer than half the clearance: solids by their outlines from above, the rest by their boxes. */
function renderRobotBuildAdd_overlap(c: RenderRobotDesignConfig, p: RenderRobotBuildPart, a: RenderRobotSensorPlaceBox, q: RenderRobotBuildPart, b: RenderRobotSensorPlaceBox): boolean {
  const gap = c.clearance / 2;
  if (p.look.kind !== 'body' || q.look.kind !== 'body') return renderRobotSensorPlace_overlap(a, b, gap);
  if (Math.abs(a.y - b.y) >= a.hy + b.hy + gap) return false;
  const turn = (p.turn * Math.PI) / 180;
  const [dx, dz] = [q.x - p.x, q.z - p.z];
  const needs = renderRobotOutline_needs(renderRobotBuildAdd_outline(p), renderRobotBuildAdd_outline(q), q.turn - p.turn, gap);
  return !renderRobotOutline_clear(needs, dx * Math.cos(turn) - dz * Math.sin(turn), dx * Math.sin(turn) + dz * Math.cos(turn));
}

function renderRobotBuildAdd_solid(part: RenderRobotBuildPart): RenderRobotPartFace[] {
  return part.look.kind === 'body' ? part.look.model.hull ?? part.look.model.faces : [];
}

/** How far a part's lights may stand out of its solid. */
function renderRobotBuildAdd_raised(part: RenderRobotBuildPart): number {
  return part.look.kind === 'body' ? part.look.model.lights?.look.height ?? 0 : 0;
}

function renderRobotBuildAdd_outline(part: RenderRobotBuildPart): RenderRobotOutline {
  const made = OUTLINES.get(part.look) ?? renderRobotOutline_make([renderRobotBuildAdd_solid(part)]).map((reach) => reach + renderRobotBuildAdd_raised(part));
  OUTLINES.set(part.look, made);
  return made;
}

/** The room a part takes, moving as it does. */
export function renderRobotBuildAdd_box(c: RenderRobotDesignConfig, part: RenderRobotBuildPart): RenderRobotSensorPlaceBox {
  const { look } = part;
  if (look.kind === 'locomotion') return renderRobotLocomotionPlace_box(c, look.design, part, part.way);
  if (look.kind === 'sensor') return renderRobotSensorPlace_box(look.design, part, part.way ?? [0, 1, 0]);
  const corners = renderRobotBuildAdd_solid(part).flatMap((f) => f.corners);
  const raised = renderRobotBuildAdd_raised(part);
  const [hx, hz] = [0, 2].map((k) => Math.max(...corners.map((p) => Math.abs(p[k]))) + raised);
  const [low, high] = [Math.min(...corners.map((p) => p[1])), Math.max(...corners.map((p) => p[1]))];
  return { x: part.x, y: part.y + (low + high) / 2, z: part.z, hx, hy: (high - low) / 2 + raised, hz, turn: (part.turn * Math.PI) / 180 };
}
