// @file A robot's locomotion: wheels under its bottom parts and helices over its top parts, both a plate with equal propellers; their sizes and where they go. No 3D. Decision 0033.
//
// A unit is described lying in a plane: u, v across the plate, w out of it, to the side the propellers are on. A helix
// looks up (w up); wheels stand (v up, u the way they roll). Lengths are in part units.
import type { RenderVariationParam, RenderVariationValues } from './renderVariation';

export const renderRobotLocomotion_KINDS = ['wheels', 'helix'] as const;
export type RenderRobotLocomotionKind = (typeof renderRobotLocomotion_KINDS)[number];

/** What both kinds have, each with its own numbers. */
interface RenderRobotLocomotionKindConfig {
  /** Extra length of the joint. */
  distance: number[];
  /** From the unit's middle to its farthest edge. */
  reach: number[];
  /** Of a propeller, × its radius. */
  depth: number[];
  blades: number[];
  /** Degrees a blade is turned about its own length: 0 lies flat in the propeller's disc, 90 is a paddle across it. */
  bladeTilt: number[];
  /** A blade's width at the tip, × its width at the root: under 1 narrower, over 1 wider. */
  bladeTaper: number[];
  /** Radius of the center piece, × the propeller's, by number of blades (none: it fills the propeller). */
  center: Record<string, number[]>;
  /** With blades, the joint is no wider than this, × the propeller's radius: a wide joint makes the propellers bigger. */
  jointMax: number;
}

export interface RenderRobotLocomotionConfig {
  clearance: number;
  /** A part is a bottom (top) part when its middle is at most this far above the lowest (below the highest) part's middle. */
  endRange: number;
  /** At most one per bottom (top) part. */
  count: Record<RenderRobotLocomotionKind, number[]>;
  /** The level is the number of propellers. */
  level: Record<RenderRobotLocomotionKind, number[]>;
  locomotion: {
    wheels: RenderRobotLocomotionKindConfig & {
      /** On one side of the joint or on both. */
      plates: number[];
      /** Base speed in game units a second: so much per level, and per part unit of the propellers' radius. */
      speedPerLevel: number;
      speedPerRadius: number;
    };
    helix: RenderRobotLocomotionKindConfig & {
      /** Base speed in game units a second, per propeller and per part unit of blade outside the center piece. */
      speedPerBlade: number;
      maxTilt: number;
    };
  };
}

/** One design per kind and level, as for every part of a robot. */
export interface RenderRobotLocomotionDesign {
  kind: RenderRobotLocomotionKind;
  level: number;
  /** Middles of the propellers (u, v). */
  centers: [number, number][];
  /** Of every propeller. */
  radius: number;
  depth: number;
  blades: number;
  /** Of each blade: degrees about its length, widths, and how far from the propeller's middle it ends. */
  blade: { tilt: number; root: number; tip: number; thick: number; end: number };
  /** Radius of the center piece: the whole propeller when it has no blades; on wheels never less than the robot's joint (a helix hides it in its ball). */
  center: number;
  ring: boolean;
  /** Around the whole set: a tank track on wheels, a still wall on a helix. */
  guard: boolean;
  /** Around each propeller's middle, the propeller and its guard reach this far. The plate only covers the center pieces. */
  outer: number;
  plate: number;
  /** Where each plate's middle is (w): 0, or both sides of the joint. */
  plates: number[];
  /** From the plate's middle to where the propellers start (w). */
  lift: number;
  reach: number;
  distance: number;
  /** Base speed, before load and slopes: game units a second. */
  speed: number;
  /** Two units side by side stay clear of each other from twice this, whichever way they face or tilt. */
  across: number;
  /** Helix: radius of the ball its joint ends in, which hides that end however the helix tilts (0: wheels). */
  ball: number;
  /** Room it needs toward its host, however it tilts. */
  hostSide: number;
}

/** A placed unit: joined to body part `host` (index), right above or below it. */
export interface RenderRobotLocomotionUnit {
  kind: RenderRobotLocomotionKind;
  host: number;
  x: number;
  y: number;
  z: number;
  /** Only the sideways helix: level, away from its host (it never tilts). */
  way?: [number, number, number];
}

/** How a set of three or more propellers may stand: three in a triangle, more in a ring (user: a triangle only for three). */
export function renderRobotLocomotion_arranges(count: number): ('row' | 'triangle' | 'ring')[] {
  return count < 3 ? ['row'] : count === 3 ? ['row', 'triangle'] : ['row', 'ring'];
}
/** All × the propeller's radius: between two propellers, propeller to guard, guard and plate thickness. */
const GAP = 0.12;
const GUARD_GAP = { wheels: 0.02, helix: 0.1 };
export const renderRobotLocomotion_WALL = 0.12;
const PLATE = 0.18;
/** The ball a helix tilts on, × the joint's reach: a little wider, so the joint's end never shows. */
const BALL = 1.15;
/** Of a blade: thickness, and the most its widest end may be. */
const THICK = 0.07;
const WIDEST = 0.6;

/** The start of a level's parameter keys. */
export function renderRobotLocomotion_key(kind: RenderRobotLocomotionKind, level: number): string {
  return `${kind}${level}`;
}

export function renderRobotLocomotion_levels(c: RenderRobotLocomotionConfig, kind: RenderRobotLocomotionKind): number[] {
  const [from, to] = c.level[kind];
  return Array.from({ length: Math.max(1, to - from + 1) }, (_, i) => from + i);
}

export function renderRobotLocomotion_params(c: RenderRobotLocomotionConfig): RenderVariationParam[] {
  return renderRobotLocomotion_KINDS.flatMap((kind): RenderVariationParam[] => [
    { key: `count.${kind}`, min: c.count[kind][0], max: c.count[kind][1], integer: true },
    { key: `level.${kind}`, min: c.level[kind][0], max: c.level[kind][1], integer: true },
    { key: `${kind}.distance`, min: c.locomotion[kind].distance[0], max: c.locomotion[kind].distance[1], integer: false },
    ...renderRobotLocomotion_levels(c, kind).flatMap((level): RenderVariationParam[] => {
      const renderRobotLocomotion_range = (key: string, r: number[], integer: boolean) => ({ key: `${renderRobotLocomotion_key(kind, level)}.${key}`, min: r[0], max: r[1], integer });
      const renderRobotLocomotion_bool = (key: string) => ({ ...renderRobotLocomotion_range(key, [0, 1], true), bool: true });
      return [
        renderRobotLocomotion_range('reach', c.locomotion[kind].reach, false),
        renderRobotLocomotion_range('arrange', [0, renderRobotLocomotion_arranges(level).length - 1], true),
        renderRobotLocomotion_range('depth', c.locomotion[kind].depth, false),
        renderRobotLocomotion_range('blades', c.locomotion[kind].blades, true),
        renderRobotLocomotion_range('bladeTilt', c.locomotion[kind].bladeTilt, true),
        renderRobotLocomotion_range('bladeTaper', c.locomotion[kind].bladeTaper, false),
        // Where in the range of its number of blades, %.
        renderRobotLocomotion_range('center', [0, 100], true),
        renderRobotLocomotion_bool('ring'),
        renderRobotLocomotion_bool('guard'),
        ...(kind === 'wheels' ? [renderRobotLocomotion_range('plates', c.locomotion.wheels.plates, true)] : []),
      ];
    }),
  ]);
}

/** Keys that change nothing on this robot. Every level's design counts even with no such part now: the robot may add or upgrade one. */
export function renderRobotLocomotion_unused(c: RenderRobotLocomotionConfig, v: RenderVariationValues): string[] {
  return renderRobotLocomotion_KINDS.flatMap((kind) => renderRobotLocomotion_levels(c, kind).flatMap((level) => {
    const at = renderRobotLocomotion_key(kind, level);
    return [...(level < 3 ? [`${at}.arrange`] : []), ...(v[`${at}.blades`] ? [] : [`${at}.ring`, `${at}.bladeTilt`, `${at}.bladeTaper`, `${at}.center`])];
  }));
}

/**
 * `room`: half the distance between the nearest two parts that could have such a unit: with neighbors it is made smaller to
 * fit, down to a propeller as wide as the joint. `joint`: how far the robot's joint reaches from its axis; it comes down inside the wheels' plane, so they stay out of its way. Its end is
 * never wider than the wheels' center piece, or the helix's ball.
 */
export function renderRobotLocomotion_design(c: RenderRobotLocomotionConfig, v: RenderVariationValues, kind: RenderRobotLocomotionKind, level: number, joint: number, room: number): RenderRobotLocomotionDesign {
  const own = c.locomotion[kind];
  const renderRobotLocomotion_n = (key: string) => v[`${renderRobotLocomotion_key(kind, level)}.${key}`];
  const count = level;
  const blades = renderRobotLocomotion_n('blades');
  const guard = renderRobotLocomotion_n('guard') === 1;
  // First with propellers of radius 1, then all of it scaled to the reach, or more when the joint needs it.
  const spacing = 2 + GAP;
  const aligned = renderRobotLocomotion_arranges(count)[renderRobotLocomotion_n('arrange')] === 'row';
  const around = count === 1 ? 0 : aligned ? ((count - 1) * spacing) / 2 : spacing / (2 * Math.sin(Math.PI / count));
  const outer = guard ? 1 + GUARD_GAP[kind] + renderRobotLocomotion_WALL : 1;
  // The joint comes down inside the wheels' plane: one plate holds it and its wheels stay beyond it; two stand at its sides.
  const both = kind === 'wheels' && renderRobotLocomotion_n('plates') === 2;
  const ball = kind === 'helix' ? joint * BALL : 0;
  const renderRobotLocomotion_sizes = (radius: number) => {
    const depth = renderRobotLocomotion_n('depth') * radius;
    const plate = PLATE * radius;
    const side = joint + plate / 2 + 0.02;
    const lift = Math.max(plate / 2 + GAP * radius, kind === 'helix' ? ball + 0.02 : !both ? joint + 0.02 : 0);
    const reach = radius * (around + outer);
    // All units of a kind face and tilt the same way: they touch only when both their lengths and their thicknesses overlap.
    return { depth, plate, side, lift, reach, across: Math.hypot(reach, both ? side + lift + depth : (plate / 2 + lift + depth) / 2) };
  };
  let radius = Math.max(renderRobotLocomotion_n('reach') / (around + outer), joint / (blades ? own.jointMax : 1));
  if (renderRobotLocomotion_sizes(radius).across > room) {
    let [low, high] = [0, radius];
    for (let i = 0; i < 30; i++) {
      const half = (low + high) / 2;
      if (renderRobotLocomotion_sizes(half).across > room) high = half;
      else low = half;
    }
    radius = Math.max(low, joint);
  }
  const { depth, plate, side, lift, reach, across } = renderRobotLocomotion_sizes(radius);
  const [least, most] = blades ? own.center[blades] : [1, 1];
  const center = Math.max(kind === 'wheels' ? joint : 0, radius * Math.min(1, least + ((most - least) * renderRobotLocomotion_n('center')) / 100));
  const centers = Array.from({ length: count }, (_, i): [number, number] => {
    if (aligned) return [(i - (count - 1) / 2) * spacing * radius, 0];
    // A flat side down: two wheels on the ground.
    const angle = ((i + 0.5) / count) * 2 * Math.PI - Math.PI / 2;
    return [Math.cos(angle) * around * radius, Math.sin(angle) * around * radius];
  });
  const lean = Math.sin((c.locomotion.helix.maxTilt * Math.PI) / 180);
  const ring = blades > 0 && renderRobotLocomotion_n('ring') === 1;
  return {
    kind, level, centers, radius, depth, blades, center, ring,
    blade: renderRobotLocomotion_blade(radius, depth, ring, renderRobotLocomotion_n('bladeTilt'), renderRobotLocomotion_n('bladeTaper')),
    guard, outer: outer * radius, plate, plates: both ? [-side, side] : [0], lift, reach, distance: v[`${kind}.distance`],
    speed: kind === 'wheels' ? c.locomotion.wheels.speedPerLevel * level + c.locomotion.wheels.speedPerRadius * radius : c.locomotion.helix.speedPerBlade * (radius - center) * level,
    across, ball,
    hostSide: kind === 'wheels' ? Math.max(...centers.map(([, y]) => y)) + outer * radius : Math.max(ball, reach * lean + plate),
  };
}

/** As wide as the propeller's depth allows at its widest end, and as long as keeps the tip's corners inside the propeller. */
function renderRobotLocomotion_blade(radius: number, depth: number, ring: boolean, tilt: number, taper: number): RenderRobotLocomotionDesign['blade'] {
  const turn = (tilt * Math.PI) / 180;
  const thick = THICK * radius;
  const widest = Math.min(WIDEST * radius, (depth - thick * Math.cos(turn)) / Math.max(1e-6, Math.sin(turn)));
  const root = widest / Math.max(1, taper);
  const tip = root * taper;
  const across = (tip * Math.cos(turn) + thick * Math.sin(turn)) / 2;
  const rim = ring ? radius * (1 - renderRobotLocomotion_WALL / 2) : radius;
  return { tilt, root, tip, thick, end: Math.sqrt(rim * rim - across * across) };
}

/** The lowest point of standing wheels under their middle. */
export function renderRobotLocomotion_ground(design: RenderRobotLocomotionDesign): number {
  return Math.min(...design.centers.map(([, y]) => y)) - design.outer;
}

/** The outline `out` away around all the propellers' middles, counterclockwise: a circle, a track's oval, a rounded triangle or square. */
export function renderRobotLocomotion_outline(centers: readonly [number, number][], out: number, corners = 24): [number, number][] {
  const points = centers.flatMap(([x, y]) => Array.from({ length: corners }, (_, i): [number, number] => {
    const angle = (i * 2 * Math.PI) / corners;
    return [x + Math.cos(angle) * out, y + Math.sin(angle) * out];
  })).sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  // Convex hull: lower side, then upper side.
  const renderRobotLocomotion_side = (list: [number, number][]) => {
    const side: [number, number][] = [];
    for (const p of list) {
      while (side.length > 1) {
        const [a, b] = [side[side.length - 2], side[side.length - 1]];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 1e-9) break;
        side.pop();
      }
      side.push(p);
    }
    return side.slice(0, -1);
  };
  return [...renderRobotLocomotion_side(points), ...renderRobotLocomotion_side(points.slice().reverse())];
}
