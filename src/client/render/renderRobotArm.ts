// @file A generated robot's arm (user 2026-12-23, decision 0041), the same for its grabbing and laser systems, and the two tips: a grabber's fingers, a laser's two shapes. Parameters and sizes, no 3D (drawn by renderRobotArmMesh).
//
// The arm: shoulder ball (covers the end of the robot's joint), upper prism, elbow ball, fore prism, then the tip. The
// fore prism's numbers are the upper one's times a variance (segments: plus one). Prisms stretch when the arm reaches.
import type { RenderRobotDesignConfig } from './renderRobotDesign';
import type { RenderVariationParam, RenderVariationValues } from './renderVariation';

/** The tips an arm may carry: one part type each. */
export type RenderRobotArmTip = 'grabbing' | 'laser';

/** A tapered prism along its axis: radius at its start and at its end. */
export interface RenderRobotArmPrism {
  length: number;
  start: number;
  end: number;
  segments: number;
}

export const renderRobotArm_SHAPES = ['prism', 'pyramid', 'ellipsoid'] as const;
export type RenderRobotArmShapeKind = (typeof renderRobotArm_SHAPES)[number];

/** One of a laser's two shapes: x and y across the arm, z along it. */
export interface RenderRobotArmShape {
  kind: RenderRobotArmShapeKind;
  sides: number;
  x: number;
  y: number;
  z: number;
}

export interface RenderRobotArmGrabber {
  /** The ball the fingers stand on. */
  wrist: number;
  fingers: number;
  /** Each finger: two prisms of `segments` sides, the first leaning out by `tilt` degrees, the second back in by as much. */
  segments: number;
  /** Radius at the finger's middle ring (where its two prisms meet); the wrist end is `wristTaper` × that, the tip `tipTaper` ×. */
  radius: number;
  wristTaper: number;
  tipTaper: number;
  /** Both prisms together. */
  length: number;
  tilt: number;
  /** Degrees from the arm's axis to the ring the fingers stand on, over the wrist ball. */
  ring: number;
}

export interface RenderRobotArmLaser {
  /** Next to the arm, in the joints' material. */
  base: RenderRobotArmShape;
  /** At the end, glass: red and glowing while it fires. */
  lens: RenderRobotArmShape;
}

export interface RenderRobotArmDesign {
  /** The part's level: that many collars on the forearm (renderRobotArm_level). */
  level: number;
  shoulder: number;
  upper: RenderRobotArmPrism;
  elbow: number;
  fore: RenderRobotArmPrism;
  /** The prisms take the shaped parts' material or the plain parts' one; the balls always the joints'. */
  material: 'shaped' | 'cubes';
  /** At rest, degrees: the upper prism up from straight out, then the elbow bent down. */
  restShoulder: number;
  restElbow: number;
  grabber: RenderRobotArmGrabber;
  laser: RenderRobotArmLaser;
}

/** Of each prism, at least this much shows between its two balls (part units): with a wide shoulder it would be all inside them. */
const SHOWS = 0.15;

/** What each level over the first adds: to the arm's sizes, the fingers' and barrel's length, the wrist and lens (shares), and room on the forearm for its collar (part units). */
const LEVEL = { arm: 0.06, length: 0.18, wide: 0.14, room: 0.03 };

const SHAPE_KEYS = ['kind', 'sides', 'x', 'y', 'z'] as const;
const ARM_KEYS = ['arm.extra', 'arm.length', 'arm.radius', 'arm.segments', 'arm.taper', 'arm.elbow', 'arm.lengthVariance', 'arm.radiusVariance', 'arm.segmentVariance', 'arm.taperVariance', 'arm.restShoulder', 'arm.restElbow', 'arm.material'];

export function renderRobotArm_params(c: RenderRobotDesignConfig): RenderVariationParam[] {
  const params: RenderVariationParam[] = [];
  const renderRobotArm_add = (key: string, r: readonly number[], integer: boolean) => params.push({ key, min: r[0], max: r[1], integer });
  const a = c.arm;
  renderRobotArm_add('arm.extra', a.extra, false);
  renderRobotArm_add('arm.length', a.length, false);
  renderRobotArm_add('arm.radius', a.radius, false);
  renderRobotArm_add('arm.segments', a.segments, true);
  renderRobotArm_add('arm.taper', a.taper, false);
  renderRobotArm_add('arm.elbow', a.elbow, false);
  renderRobotArm_add('arm.lengthVariance', a.lengthVariance, false);
  renderRobotArm_add('arm.radiusVariance', a.radiusVariance, false);
  renderRobotArm_add('arm.segmentVariance', a.segmentVariance, true);
  renderRobotArm_add('arm.taperVariance', a.taperVariance, false);
  renderRobotArm_add('arm.restShoulder', a.restShoulder, true);
  renderRobotArm_add('arm.restElbow', a.restElbow, true);
  params.push({ key: 'arm.material', min: 0, max: 1, integer: true, bool: true });
  const g = c.grabber;
  renderRobotArm_add('grabber.wrist', g.wrist, false);
  renderRobotArm_add('grabber.fingers', g.fingers, true);
  renderRobotArm_add('grabber.segments', g.segments, true);
  renderRobotArm_add('grabber.radius', g.radius, false);
  renderRobotArm_add('grabber.wristTaper', g.wristTaper, false);
  renderRobotArm_add('grabber.tipTaper', g.tipTaper, false);
  renderRobotArm_add('grabber.length', g.length, false);
  renderRobotArm_add('grabber.tilt', g.tilt, true);
  renderRobotArm_add('grabber.ring', g.ring, true);
  for (const shape of ['base', 'lens'] as const) {
    renderRobotArm_add(`laser.${shape}.kind`, [0, renderRobotArm_SHAPES.length - 1], true);
    renderRobotArm_add(`laser.${shape}.sides`, c.laser.sides, true);
    for (const key of ['x', 'y', 'z'] as const) renderRobotArm_add(`laser.${shape}.${key}`, c.laser[shape][key], false);
  }
  return params;
}

/** Keys that change nothing: a tip the robot has no part for, the arm with neither, sides of an ellipsoid. */
export function renderRobotArm_unused(v: RenderVariationValues): string[] {
  const [grabbing, laser] = [(v['count.grabbing'] ?? 0) > 0, (v['count.laser'] ?? 0) > 0];
  const unused: string[] = [];
  if (!grabbing) unused.push('grabber.wrist', 'grabber.fingers', 'grabber.segments', 'grabber.radius', 'grabber.wristTaper', 'grabber.tipTaper', 'grabber.length', 'grabber.tilt', 'grabber.ring');
  for (const shape of ['base', 'lens'] as const) {
    if (!laser) unused.push(...SHAPE_KEYS.map((key) => `laser.${shape}.${key}`));
    else if (renderRobotArm_SHAPES[v[`laser.${shape}.kind`] ?? 0] === 'ellipsoid') unused.push(`laser.${shape}.sides`);
  }
  if (!grabbing && !laser) unused.push(...ARM_KEYS);
  return unused;
}

function renderRobotArm_clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

/** The robot's one arm and both tips. `jointReach`: from the robot's joint's axis to its outside, which the shoulder covers. */
export function renderRobotArm_design(c: RenderRobotDesignConfig, v: RenderVariationValues, jointReach: number): RenderRobotArmDesign {
  const renderRobotArm_n = (key: string, fallback: readonly number[]) => v[key] ?? fallback[0];
  const a = c.arm;
  const [taperLow, taperHigh] = a.taper;
  const radius = renderRobotArm_n('arm.radius', a.radius);
  const taper = renderRobotArm_n('arm.taper', a.taper);
  const segments = renderRobotArm_n('arm.segments', a.segments);
  const upper: RenderRobotArmPrism = { length: renderRobotArm_n('arm.length', a.length), start: radius, end: radius * taper, segments };
  const foreStart = radius * renderRobotArm_n('arm.radiusVariance', a.radiusVariance);
  const fore: RenderRobotArmPrism = {
    length: upper.length * renderRobotArm_n('arm.lengthVariance', a.lengthVariance),
    start: foreStart,
    end: foreStart * renderRobotArm_clamp(taper * renderRobotArm_n('arm.taperVariance', a.taperVariance), taperLow, taperHigh),
    segments: renderRobotArm_clamp(segments + renderRobotArm_n('arm.segmentVariance', a.segmentVariance), a.segments[0], a.segments[1]),
  };
  // Every ball is at least as wide as what meets it, so no end shows as the arm bends.
  const shoulder = Math.max(jointReach, upper.start) + renderRobotArm_n('arm.extra', a.extra);
  const elbow = Math.max(renderRobotArm_n('arm.elbow', a.elbow), upper.end, fore.start);
  const g = c.grabber;
  const grabber: RenderRobotArmGrabber = {
    wrist: Math.max(renderRobotArm_n('grabber.wrist', g.wrist), fore.end),
    fingers: renderRobotArm_n('grabber.fingers', g.fingers),
    segments: renderRobotArm_n('grabber.segments', g.segments),
    radius: renderRobotArm_n('grabber.radius', g.radius),
    wristTaper: renderRobotArm_n('grabber.wristTaper', g.wristTaper),
    tipTaper: renderRobotArm_n('grabber.tipTaper', g.tipTaper),
    length: renderRobotArm_n('grabber.length', g.length),
    tilt: renderRobotArm_n('grabber.tilt', g.tilt),
    ring: renderRobotArm_n('grabber.ring', g.ring),
  };
  upper.length = Math.max(upper.length, shoulder + elbow + SHOWS);
  fore.length = Math.max(fore.length, elbow + grabber.wrist + SHOWS);
  const renderRobotArm_shape = (shape: 'base' | 'lens'): RenderRobotArmShape => ({
    kind: renderRobotArm_SHAPES[renderRobotArm_clamp(v[`laser.${shape}.kind`] ?? 0, 0, renderRobotArm_SHAPES.length - 1)],
    sides: renderRobotArm_n(`laser.${shape}.sides`, c.laser.sides),
    x: renderRobotArm_n(`laser.${shape}.x`, c.laser[shape].x),
    y: renderRobotArm_n(`laser.${shape}.y`, c.laser[shape].y),
    z: renderRobotArm_n(`laser.${shape}.z`, c.laser[shape].z),
  });
  return {
    level: 1, shoulder, upper, elbow, fore, material: v['arm.material'] === 1 ? 'shaped' : 'cubes',
    restShoulder: renderRobotArm_n('arm.restShoulder', a.restShoulder), restElbow: renderRobotArm_n('arm.restElbow', a.restElbow),
    grabber, laser: { base: renderRobotArm_shape('base'), lens: renderRobotArm_shape('lens') },
  };
}

/** The robot's arm as a part of this level has it (0: built with the robot, level 1): each level over the first is longer and stouter, a grabber with bigger fingers (one more every second level), a laser with a longer barrel and a wider lens. */
export function renderRobotArm_level(d: RenderRobotArmDesign, level: number): RenderRobotArmDesign {
  const up = Math.max(1, level) - 1;
  if (up === 0) return d;
  const renderRobotArm_prism = (p: RenderRobotArmPrism): RenderRobotArmPrism => ({ ...p, length: p.length * (1 + LEVEL.arm * up) + LEVEL.room * up, start: p.start * (1 + LEVEL.arm * up), end: p.end * (1 + LEVEL.arm * up) });
  const { grabber: g, laser: l } = d;
  const [stout, reach, wide] = [1 + LEVEL.arm * up, 1 + LEVEL.length * up, 1 + LEVEL.wide * up];
  return {
    ...d, level: up + 1, upper: renderRobotArm_prism(d.upper), fore: renderRobotArm_prism(d.fore), shoulder: Math.max(d.shoulder, d.upper.start * stout), elbow: d.elbow * stout,
    grabber: { ...g, wrist: g.wrist * wide, fingers: g.fingers + Math.floor(up / 2), radius: g.radius * stout, length: g.length * reach },
    laser: { base: { ...l.base, x: l.base.x * stout, y: l.base.y * stout, z: l.base.z * reach }, lens: { ...l.lens, x: l.lens.x * wide, y: l.lens.y * wide, z: l.lens.z * wide } },
  };
}

/** From the wrist (the fore prism's end) to the tip's far end, along the arm. */
export function renderRobotArm_tipLength(d: RenderRobotArmDesign, tip: RenderRobotArmTip): number {
  if (tip === 'laser') return d.laser.base.z + d.laser.lens.z;
  const g = d.grabber;
  return g.wrist * Math.cos((g.ring * Math.PI) / 180) + g.length * Math.cos((g.tilt * Math.PI) / 180);
}
