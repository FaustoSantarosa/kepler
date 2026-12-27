// @file A generated robot's parameters and its design plan: how each pair of part types joins (not at all, stacked, in line), sized so that every level of every part fits. No 3D. Decision 0032.
//
// Lengths are in part units (a part is about 1 × 1 × 1). Joins and collisions use a type's envelope, the largest of its
// parts the robot has now: joints stay short, and an upgrade to a bigger part spaces the robot out a little.
import type robotConfig from './renderRobotDesign.config.json';
import { renderRobotArm_params, renderRobotArm_unused } from './renderRobotArm';
import { renderRobotLightsLook_make, renderRobotLightsLook_params, renderRobotLightsLook_unused } from './renderRobotLightsLook';
import { renderRobotLocomotion_params, renderRobotLocomotion_unused } from './renderRobotLocomotion';
import type { RenderRobotOutline } from './renderRobotOutline';
import { renderRobotOutline_make, renderRobotOutline_reach } from './renderRobotOutline';
import type { RenderRobotPartNumbers } from './renderRobotPart';
import { renderRobotPart_cube, renderRobotPart_faces } from './renderRobotPart';
import { renderRobotRing_chord, renderRobotRing_fit, renderRobotRing_way } from './renderRobotRing';
import { renderRobotSensor_params, renderRobotSensor_unused } from './renderRobotSensor';
import { renderRobotStorage_make, renderRobotStorage_params, renderRobotStorage_unused } from './renderRobotStorage';
import type { RenderVariationParam, RenderVariationValues } from './renderVariation';

export type RenderRobotDesignConfig = typeof robotConfig;

/** The body's types, joined by the design plan. Locomotion goes on the top and bottom parts (renderRobotLocomotion), sensors on any free side (renderRobotSensorPlace): both end there, with one joint. */
export const renderRobotDesign_TYPES = ['energy', 'computation', 'grabbing', 'laser', 'storage'] as const;
export type RenderRobotDesignType = (typeof renderRobotDesign_TYPES)[number];
/** Types with a solid per level. Storage has its own shells (renderRobotStorage); grabbing and laser are an arm (renderRobotArm), placed as a cube. */
export const renderRobotDesign_SHAPED = ['energy', 'computation'] as const;
export type RenderRobotDesignShaped = (typeof renderRobotDesign_SHAPED)[number];

/** Final parts have one joint and carry nothing: grabbing and laser (both an arm, renderRobotArm), as wheels, helices and sensors (user). */
export function renderRobotDesign_isFinal(type: RenderRobotDesignType): boolean {
  return type === 'grabbing' || type === 'laser';
}

/** Armed parts, grabbing and laser: never a bottom part, never under another part (user). */
export function renderRobotDesign_isArmed(type: RenderRobotDesignType): boolean {
  return type === 'grabbing' || type === 'laser';
}

export type RenderRobotDesignKind = 'none' | 'stack' | 'line';
export const renderRobotDesign_KINDS: RenderRobotDesignKind[] = ['none', 'stack', 'line'];

/** Half sizes: x sideways, y up, z front. `mid`: how far the box's middle is over the part's center (0 but for storage). */
export interface RenderRobotDesignBox {
  x: number;
  y: number;
  z: number;
  mid: number;
}

/** The one way two types of part join. */
export interface RenderRobotDesignJoin {
  /** `a` comes first in renderRobotDesign_TYPES (or is the same type). */
  a: RenderRobotDesignType;
  b: RenderRobotDesignType;
  kind: RenderRobotDesignKind;
  /** The dice said "not allowed", but the type would then reach neither energy nor computation. */
  forced: boolean;
  /** Stack: the gap between the parts, × the average gap of the robot's lines. */
  balance: number;
  /** Center to center, straight. */
  distance: number;
  /** Degrees about the vertical, a multiple of the base angle: the upper part's turn, or the angle along the ring. */
  angle: number;
  /** Stack: the type on top (either one when both are the same type). */
  top: RenderRobotDesignType;
}

export interface RenderRobotDesignPlan {
  baseAngle: number;
  /** Each type's distance from its ring's center (renderRobotRing). */
  radius: Record<RenderRobotDesignType, number>;
  /** At most this many parts one on another. */
  maxStack: number;
  joins: RenderRobotDesignJoin[];
  envelope: Record<RenderRobotDesignType, RenderRobotDesignBox>;
  /** Each type from above. */
  outline: Record<RenderRobotDesignType, RenderRobotOutline>;
  clearance: number;
}

/** The start of a pair's parameter keys. */
export function renderRobotDesign_pair(a: RenderRobotDesignType, b: RenderRobotDesignType): string {
  return `join.${a}-${b}`;
}

function renderRobotDesign_pairs(): [RenderRobotDesignType, RenderRobotDesignType][] {
  return renderRobotDesign_TYPES.flatMap((a, i) => renderRobotDesign_TYPES.slice(i).map((b): [RenderRobotDesignType, RenderRobotDesignType] => [a, b]));
}

export function renderRobotDesign_isShaped(type: RenderRobotDesignType): type is RenderRobotDesignShaped {
  return (renderRobotDesign_SHAPED as readonly string[]).includes(type);
}

export function renderRobotDesign_levels(c: RenderRobotDesignConfig, type: RenderRobotDesignShaped): number[] {
  const [from, to] = c.level[type];
  return Array.from({ length: Math.max(1, to - from + 1) }, (_, i) => from + i);
}

/** Every parameter of a robot, in a fixed order (renderVariation). */
export function renderRobotDesign_params(c: RenderRobotDesignConfig): RenderVariationParam[] {
  const params: RenderVariationParam[] = [];
  const renderRobotDesign_add = (key: string, r: number[], integer: boolean) => params.push({ key, min: r[0], max: r[1], integer });
  const renderRobotDesign_bool = (key: string) => params.push({ key, min: 0, max: 1, integer: true, bool: true });
  for (const type of renderRobotDesign_TYPES) {
    renderRobotDesign_add(`count.${type}`, c.count[type], true);
    if (renderRobotDesign_isShaped(type)) for (let i = 1; i <= c.count[type][1]; i++) renderRobotDesign_add(`level.${type}${i}`, c.level[type], true);
  }
  renderRobotDesign_add('assembly', [1, 9999], true);
  renderRobotDesign_add('design.baseAngle', [0, renderRobotDesign_baseAngles(c).length - 1], true);
  renderRobotDesign_add('design.ringGap', c.design.ringGap, false);
  for (const [a, b] of renderRobotDesign_pairs()) {
    const at = renderRobotDesign_pair(a, b);
    // Energy and computation are the two parts every robot has: they always join.
    renderRobotDesign_add(`${at}.kind`, [a === 'energy' && b === 'computation' ? 1 : 0, 2], true);
    renderRobotDesign_add(`${at}.balance`, c.join.balance, false);
    renderRobotDesign_add(`${at}.angle`, [0, 99], true);
    if (a !== b && b !== 'storage') renderRobotDesign_bool(`${at}.top`);
  }
  params.push(...renderRobotStorage_params(c), ...renderRobotLocomotion_params(c), ...renderRobotSensor_params(c), ...renderRobotArm_params(c));
  renderRobotDesign_add('joint.prisms', c.joint.prisms, true);
  renderRobotDesign_bool('joint.aligned');
  renderRobotDesign_add('joint.turn', [0, 179], true);
  renderRobotDesign_add('joint.radius', c.joint.radius, false);
  renderRobotDesign_add('joint.spread', c.joint.spread, false);
  for (let i = 1; i <= c.joint.prisms[1]; i++) renderRobotDesign_add(`joint.segments${i}`, c.joint.segments, true);
  for (const type of renderRobotDesign_SHAPED) {
    for (const level of renderRobotDesign_levels(c, type)) {
      const at = `${type}${level}`;
      for (const key of ['x', 'y', 'z'] as const) renderRobotDesign_add(`${at}.${key}`, c.part[key], false);
      renderRobotDesign_add(`${at}.sides`, c.part.sides, true);
      renderRobotDesign_add(`${at}.axis`, [0, 2], true);
      renderRobotDesign_add(`${at}.turn`, [0, 99], true);
      for (const key of ['taper', 'chamferA', 'chamferB'] as const) renderRobotDesign_add(`${at}.${key}`, c.part[key], true);
      renderRobotDesign_add(`${at}.lightFace`, [0, 99], true);
      renderRobotDesign_add(`${at}.lightKind`, [0, 2], true);
      renderRobotDesign_add(`${at}.lightAngle`, [0, 179], true);
      renderRobotDesign_add(`${at}.lightBend`, c.lightLine.bend, true);
    }
  }
  renderRobotDesign_bool('has.sideHelix');
  for (const [id, m] of Object.entries(c.materials)) for (const key of ['hue', 'sat', 'light'] as const) renderRobotDesign_add(`material${id}.${key}`, m[key], true);
  params.push(...renderRobotLightsLook_params(c)); // last: the dice of the others stay as they were
  return params;
}

/** The keys that change this robot (those a variation may pick). A level's shape counts even if no part has that level now: an upgrade may bring it. */
export function renderRobotDesign_used(c: RenderRobotDesignConfig, v: RenderVariationValues): Set<string> {
  const used = new Set(renderRobotDesign_params(c).map((p) => p.key));
  const renderRobotDesign_drop = (...keys: string[]) => keys.forEach((key) => used.delete(key));
  for (const type of renderRobotDesign_SHAPED) {
    for (let i = (v[`count.${type}`] ?? 1) + 1; i <= c.count[type][1]; i++) renderRobotDesign_drop(`level.${type}${i}`);
    for (const level of renderRobotDesign_levels(c, type)) {
      const at = `${type}${level}`;
      if (level < 3 || v[`${at}.lightKind`] !== 1) renderRobotDesign_drop(`${at}.lightBend`);
      if (level < 3) renderRobotDesign_drop(`${at}.lightKind`);
      if (level < 2) renderRobotDesign_drop(`${at}.lightAngle`);
    }
  }
  for (const join of renderRobotDesign_joins(c, v)) {
    const at = renderRobotDesign_pair(join.a, join.b);
    if (join.kind !== 'stack') renderRobotDesign_drop(`${at}.balance`, `${at}.top`);
    if (renderRobotDesign_isArmed(join.a) || renderRobotDesign_isArmed(join.b)) renderRobotDesign_drop(`${at}.top`);
    if (join.kind === 'none') renderRobotDesign_drop(`${at}.angle`);
    if (renderRobotDesign_isFinal(join.a) && renderRobotDesign_isFinal(join.b)) renderRobotDesign_drop(`${at}.kind`);
  }
  renderRobotDesign_drop(...renderRobotStorage_unused(c, v), ...renderRobotLocomotion_unused(c, v), ...renderRobotSensor_unused(v), ...renderRobotArm_unused(v), ...renderRobotLightsLook_unused(v));
  if (!v['count.helix']) renderRobotDesign_drop('has.sideHelix');
  const prisms = v['joint.prisms'] ?? 1;
  if (prisms < 3) renderRobotDesign_drop('joint.aligned');
  if (prisms < 2) renderRobotDesign_drop('joint.spread');
  for (let i = prisms + 1; i <= c.joint.prisms[1]; i++) renderRobotDesign_drop(`joint.segments${i}`);
  return used;
}

/** Whole divisors of 360 in the config's range: any other base angle could not close a ring. */
function renderRobotDesign_baseAngles(c: RenderRobotDesignConfig): number[] {
  const [from, to] = c.design.baseAngle;
  const angles = Array.from({ length: 180 }, (_, i) => i + 1).filter((a) => 360 % a === 0 && a >= from && a <= to);
  return angles.length ? angles : [90];
}

function renderRobotDesign_baseAngle(c: RenderRobotDesignConfig, v: RenderVariationValues): number {
  const angles = renderRobotDesign_baseAngles(c);
  return angles[Math.min(angles.length - 1, v['design.baseAngle'] ?? 0)];
}

/** The multiples of the base angle a join may have. */
function renderRobotDesign_angles(c: RenderRobotDesignConfig, base: number, kind: RenderRobotDesignKind): number[] {
  const multiples = Array.from({ length: Math.round(360 / base) }, (_, i) => i * base);
  if (kind !== 'line') return multiples;
  // At 0° both parts would be in one place; over 180° is the other way round.
  const fit = multiples.filter((a) => a > 0 && a <= 180 && a >= c.join.lineAngle[0] && a <= c.join.lineAngle[1]);
  return fit.length ? fit : [base];
}

/** Every pair's join as the dice say, but nothing stacks on a storage, open at the top, and an armed part stacks on top; distances are fitted in renderRobotDesign_make. */
function renderRobotDesign_joins(c: RenderRobotDesignConfig, v: RenderVariationValues): RenderRobotDesignJoin[] {
  const base = renderRobotDesign_baseAngle(c, v);
  return renderRobotDesign_pairs().map(([a, b]) => {
    const at = renderRobotDesign_pair(a, b);
    const pick = v[`${at}.angle`] ?? 0;
    // A robot may lose every part but energy and computation: a type that joins neither could have nowhere to go.
    const forced = a === 'energy' && b !== 'energy' && b !== 'computation' && !v[`${at}.kind`] && !v[`${renderRobotDesign_pair('computation', b)}.kind`];
    const asked = renderRobotDesign_isFinal(a) && renderRobotDesign_isFinal(b) ? 'none' : forced ? (pick % 2 ? 'line' : 'stack') : renderRobotDesign_KINDS[v[`${at}.kind`] ?? 0];
    // Nothing over a storage, and an armed part only over another: those two never stack.
    const kind = asked === 'stack' && (a === 'storage' || (b === 'storage' && renderRobotDesign_isArmed(a))) ? 'line' : asked;
    const angles = renderRobotDesign_angles(c, base, kind);
    return {
      a, b, kind, forced, balance: v[`${at}.balance`] ?? c.join.balance[0], distance: 0,
      angle: angles[Math.min(angles.length - 1, Math.floor((pick * angles.length) / 100))], top: renderRobotDesign_isArmed(a) ? a : renderRobotDesign_isArmed(b) || b === 'storage' || v[`${at}.top`] === 1 ? b : a,
    };
  });
}

/** The levels of this type the robot has now (always at least one part of each). */
function renderRobotDesign_present(c: RenderRobotDesignConfig, v: RenderVariationValues, type: RenderRobotDesignShaped): number[] {
  return Array.from({ length: Math.max(1, v[`count.${type}`] ?? 0) }, (_, i) => v[`level.${type}${i + 1}`] ?? c.level[type][0]);
}

/** A level's solid as the dice say. */
export function renderRobotDesign_solid(v: RenderVariationValues, key: string): RenderRobotPartNumbers {
  const renderRobotDesign_n = (name: string) => v[`${key}.${name}`];
  return {
    x: renderRobotDesign_n('x'), y: renderRobotDesign_n('y'), z: renderRobotDesign_n('z'), sides: renderRobotDesign_n('sides'), axis: renderRobotDesign_n('axis'),
    turn: renderRobotDesign_n('turn'), taper: renderRobotDesign_n('taper'), chamferA: renderRobotDesign_n('chamferA'), chamferB: renderRobotDesign_n('chamferB'),
  };
}

/** The design plan: joins fitted to the parts the robot has now, so any two joined ones clear each other. `sized`: solids grown for their lights (by key). */
export function renderRobotDesign_make(c: RenderRobotDesignConfig, v: RenderVariationValues, sized: ReadonlyMap<string, RenderRobotPartNumbers> = new Map()): RenderRobotDesignPlan {
  const cube = { x: 0.5, y: 0.5, z: 0.5, mid: 0 };
  // Room for lights that stand out of the solid, whichever side they are on.
  const renderRobotDesign_raised = (type: RenderRobotDesignShaped) => renderRobotLightsLook_make(c, v, type).height;
  const renderRobotDesign_most = (type: RenderRobotDesignShaped, key: 'x' | 'y' | 'z') =>
    Math.max(...renderRobotDesign_present(c, v, type).map((level) => sized.get(`${type}${level}`)?.[key] ?? v[`${type}${level}.${key}`] ?? c.part[key][0])) / 2 + renderRobotDesign_raised(type);
  const renderRobotDesign_box = (type: RenderRobotDesignShaped) => ({ x: renderRobotDesign_most(type, 'x'), y: renderRobotDesign_most(type, 'y'), z: renderRobotDesign_most(type, 'z'), mid: 0 });
  // The largest of this robot's storages, each way.
  const shells = Array.from({ length: Math.max(1, v['count.storage'] ?? 0) }, (_, i) => renderRobotStorage_make(c, v, i + 1));
  const [wide, up, down] = [Math.max(...shells.map((s) => s.radius)), Math.max(...shells.map((s) => s.up)), Math.max(...shells.map((s) => s.down))];
  const envelope: Record<RenderRobotDesignType, RenderRobotDesignBox> = { energy: renderRobotDesign_box('energy'), computation: renderRobotDesign_box('computation'), grabbing: cube, laser: cube, storage: { x: wide, y: (up + down) / 2, z: wide, mid: (up - down) / 2 } };
  const renderRobotDesign_outline = (type: RenderRobotDesignShaped) => renderRobotOutline_make(renderRobotDesign_present(c, v, type).map((level) => renderRobotPart_faces(sized.get(`${type}${level}`) ?? renderRobotDesign_solid(v, `${type}${level}`)))).map((reach) => reach + renderRobotDesign_raised(type));
  const plain = renderRobotOutline_make([renderRobotPart_cube()]);
  const outline = { energy: renderRobotDesign_outline('energy'), computation: renderRobotDesign_outline('computation'), grabbing: plain, laser: plain, storage: renderRobotOutline_make(shells.map((s) => s.hull)) };
  const joins = renderRobotDesign_joins(c, v);
  const lines = joins.filter((join) => join.kind === 'line');
  const radius = renderRobotRing_fit(outline, lines, c.clearance, v['design.ringGap'] ?? 0);
  // Stacks open up as much as the robot's lines do (balance): neither way looks longer.
  let gaps = 0;
  for (const join of lines) {
    join.distance = renderRobotRing_chord(radius[join.a], radius[join.b], join.angle);
    const [x, z] = renderRobotRing_way(radius[join.a], radius[join.b], join.angle);
    const way = (Math.atan2(x, z) * 180) / Math.PI;
    gaps += Math.max(0, join.distance - renderRobotOutline_reach(outline[join.a], way) - renderRobotOutline_reach(outline[join.b], way + 180 - join.angle));
  }
  const gap = lines.length ? gaps / lines.length : 0;
  const stacks = joins.filter((join) => join.kind === 'stack');
  for (const join of stacks) join.distance = envelope[join.a].y + envelope[join.b].y - envelope[join.top].mid + Math.max(c.clearance, gap * join.balance);
  // Every combination stacks at its own height: one too near a lower one moves up.
  stacks.sort((p, q) => p.distance - q.distance).forEach((join, i) => {
    if (i) join.distance = Math.max(join.distance, stacks[i - 1].distance + c.join.stackStep);
  });
  return { baseAngle: renderRobotDesign_baseAngle(c, v), radius, maxStack: c.join.maxStack, joins, envelope, outline, clearance: c.clearance };
}

export function renderRobotDesign_join(plan: RenderRobotDesignPlan, a: RenderRobotDesignType, b: RenderRobotDesignType): RenderRobotDesignJoin {
  return plan.joins.find((j) => (j.a === a && j.b === b) || (j.a === b && j.b === a)) as RenderRobotDesignJoin;
}
