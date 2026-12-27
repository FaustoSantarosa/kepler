// @file The crew's robot as first rolled: from the story's seed, raised to what the difficulty promises (gameDifficulty_robotLeast) and rolled again until its design has a place for all of it. No 3D. Decisions 0093, 0120.
import type { config_ROBOT_KINDS } from '../../shared/config';
import type { RenderRobotBuildPart } from './renderRobotBuild';
import type { RenderRobotDesignConfig } from './renderRobotDesign';
import { renderRobotDesign_KINDS, renderRobotDesign_pair } from './renderRobotDesign';
import type { RenderRobotGameBodyMade } from './renderRobotGameBody';
import { renderRobotGrowth_can, renderRobotGrowth_spreads } from './renderRobotGrowth';
import { renderRobotPlan_make } from './renderRobotPlan';
import { renderRobotStorage_key, renderRobotStorage_make } from './renderRobotStorage';
import type { RenderVariationParam, RenderVariationValues } from './renderVariation';
import { renderVariation_reference } from './renderVariation';

export type RenderRobotFirstKind = (typeof config_ROBOT_KINDS)[number];

/** What the crew's robot has at least, all its parts of a kind together (the game's difficulty; zeros: whatever the dice say). */
export interface RenderRobotFirstLeast {
  computing: number;
  battery: number;
  /** The most computing (0: no limit). */
  computingMost: number;
  /** How many storages, and the least level of each. */
  storages: number;
  storageLevel: number;
  /** Kinds it has at least one part of. */
  kinds: readonly RenderRobotFirstKind[];
  /** It can grow in more than one direction (renderRobotGrowth_spreads). */
  spreads: boolean;
}

/** Whatever the dice say. */
export const renderRobotFirst_NONE: RenderRobotFirstLeast = { computing: 0, computingMost: 0, battery: 0, storages: 0, storageLevel: 0, kinds: [], spreads: false };

/** What it is never without, so it can craft in every run (user 2026-12-25). */
const NEEDS: readonly RenderRobotFirstKind[] = ['storage', 'laser'];
/** From one roll's seed to the next, and the most rolls (about six in ten designs have room for a storage and a laser, three in ten for one of each part and two big storages). */
const REROLL = 0x9e3779b1;
const MOST_ROLLS = 60;

/** What a part is to the game's rules. */
export function renderRobotFirst_kind(part: RenderRobotBuildPart): RenderRobotFirstKind {
  return part.look.kind === 'sensor' ? part.look.design.type : part.type === 'energy' ? 'battery' : (part.type as RenderRobotFirstKind);
}

/** The values of the crew's robot. `body`: a robot of these values as parts. */
export function renderRobotFirst_roll(c: RenderRobotDesignConfig, params: readonly RenderVariationParam[], seed: number, least: RenderRobotFirstLeast, body: (values: RenderVariationValues) => RenderRobotGameBodyMade): RenderVariationValues {
  for (let roll = 0; ; roll++) {
    const values = renderVariation_reference(params, seed + roll * REROLL);
    renderRobotFirst_ask(c, values, least);
    if (roll === MOST_ROLLS || (renderRobotFirst_planned(c, values, least) && renderRobotFirst_built(c, body(values), least))) return values;
  }
}

/** Raises the values to what is asked; whether all of it finds a place is another matter. */
function renderRobotFirst_ask(c: RenderRobotDesignConfig, values: RenderVariationValues, least: RenderRobotFirstLeast): void {
  for (const kind of [...NEEDS, ...least.kinds]) {
    const count = `count.${kind === 'battery' ? 'energy' : kind}`;
    if (count in values) values[count] = Math.max(1, values[count]);
    else values[`has.${kind}`] = 1; // a sensor
  }
  if (least.kinds.length) renderRobotFirst_open(values);
  values['count.computation'] = Math.max(values['count.computation'], Math.ceil(least.computing / c.level.computation[1]));
  values['count.storage'] = Math.max(values['count.storage'], least.storages);
  for (let i = 1; i <= least.storages; i++) renderRobotFirst_widen(c, values, i, least.storageLevel);
  renderRobotFirst_raise(c, values, 'computation', least.computing);
  renderRobotFirst_raise(c, values, 'energy', least.battery);
  if (least.computingMost) renderRobotFirst_lower(c, values, least.computingMost);
}

/** One arm of each kind, arms and storages beside the body: over and under it stays free for the helix, the wheels and the sensors (without this, one design in seventeen has a place for one of each). */
function renderRobotFirst_open(values: RenderVariationValues): void {
  for (const type of ['grabbing', 'laser', 'storage'] as const) {
    if (type !== 'storage') values[`count.${type}`] = 1;
    for (const to of ['energy', 'computation'] as const) values[`${renderRobotDesign_pair(to, type)}.kind`] = renderRobotDesign_KINDS.indexOf('line');
  }
}

const renderRobotFirst_keys = (values: RenderVariationValues, type: 'computation' | 'energy') => Array.from({ length: values[`count.${type}`] }, (_, i) => `level.${type}${i + 1}`);

/** Raises the levels of a kind's parts, the first ones first, until they add up to `least`. */
function renderRobotFirst_raise(c: RenderRobotDesignConfig, values: RenderVariationValues, type: 'computation' | 'energy', least: number): void {
  const keys = renderRobotFirst_keys(values, type);
  let missing = least - keys.reduce((sum, key) => sum + values[key], 0);
  for (const key of keys) {
    const more = Math.max(0, Math.min(missing, c.level[type][1] - values[key]));
    values[key] += more;
    missing -= more;
  }
}

/** Lowers the computation systems, the last ones first, until they add up to `most`. */
function renderRobotFirst_lower(c: RenderRobotDesignConfig, values: RenderVariationValues, most: number): void {
  const keys = renderRobotFirst_keys(values, 'computation');
  let over = keys.reduce((sum, key) => sum + values[key], 0) - most;
  for (const key of keys.reverse()) {
    const less = Math.max(0, Math.min(over, values[key] - c.level.computation[0]));
    values[key] -= less;
    over -= less;
  }
}

/** Widens a storage, as little as it takes, until it is of this level; one whose shape cannot be gets more sides, as they all share. */
function renderRobotFirst_widen(c: RenderRobotDesignConfig, values: RenderVariationValues, number: number, level: number): void {
  const at = renderRobotStorage_key(number);
  const rolled = { x: values[`${at}.radiusX`], y: values[`${at}.radiusY`] };
  const { radiusX, radiusY, segments } = c.storage;
  for (; ; values['storage.segments']++) {
    for (let step = 0; step <= 10; step++) {
      values[`${at}.radiusX`] = rolled.x + ((radiusX[1] - rolled.x) * step) / 10;
      values[`${at}.radiusY`] = rolled.y + ((radiusY[1] - rolled.y) * step) / 10;
      if (renderRobotStorage_make(c, values, number).level >= level) return;
    }
    if (values['storage.segments'] >= segments[1]) return;
  }
}

/** Whether the design found a place for all of it (quicker than building it). */
function renderRobotFirst_planned(c: RenderRobotDesignConfig, values: RenderVariationValues, least: RenderRobotFirstLeast): boolean {
  const { parts, units, sensors } = renderRobotPlan_make(c, values);
  const has = new Set<string>([...parts, ...units.map(({ kind }) => ({ type: kind })), ...sensors].map(({ type }) => (type === 'energy' ? 'battery' : type)));
  const renderRobotFirst_levels = (type: string) => parts.reduce((sum, part) => sum + (part.type === type ? part.level : 0), 0);
  return renderRobotFirst_levels('computation') >= least.computing && renderRobotFirst_levels('energy') >= least.battery
    && parts.filter((part) => part.type === 'storage').length >= least.storages && [...NEEDS, ...least.kinds].every((kind) => has.has(kind));
}

/** Whether the robot as built, once it was given room to grow (renderRobotGrowth_build), can grow and has it all. */
function renderRobotFirst_built(c: RenderRobotDesignConfig, { build, growth }: RenderRobotGameBodyMade, least: RenderRobotFirstLeast): boolean {
  const kinds = new Set(build.parts.map(renderRobotFirst_kind));
  return renderRobotGrowth_can(c, build, growth) && [...NEEDS, ...least.kinds].every((kind) => kinds.has(kind))
    && build.parts.filter((part) => part.type === 'storage' && part.level >= least.storageLevel).length >= least.storages
    && (!least.spreads || renderRobotGrowth_spreads(c, build, growth));
}
