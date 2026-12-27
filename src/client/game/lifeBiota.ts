// @file Complex biota: the genome of every living thing of intelligence 1 to 3, animal or plant, as one list of whole numbers (openings, spines, neck, head, tail, up to 4 limb sets with sub-limbs, sensors, color), each with its range and default (LIFE.md §18).
//
// One schematic for everything. A creature is a way in (mouths) and a way out (anuses) joined by spines; it has one of
// one and N of the other. Three levels of parts: 0 = spines, 1 = limbs on spine links, 2 = sub-limbs on limb links.
// Parts of a level are the same but for that level's variance (vary.*), so symmetry is the rule and chaos is dosed.
// lifeBiotaPlan works out what a genome means (links, locomotion, intelligence), lifeBiotaRoll rolls one,
// renderBiota* draws it. Lengths are % of the body's length (its links between neck and anus); angles are degrees.
import config from './lifeBiota.config.json';

/** A genome: every number by its key (`lifeBiota_PARAMS`). */
export type LifeBiotaValues = Record<string, number>;
export type LifeBiotaRange = [number, number];

export interface LifeBiotaConfig {
  [section: string]: Record<string, LifeBiotaRange | number>;
}

export interface LifeBiotaParam {
  key: string;
  min: number;
  max: number;
  /** Where the range sits in lifeBiota.config.json ('' = fixed by the code). */
  range: string;
  group: string;
  start: number;
  /** What each value means, for choices. */
  names?: readonly string[];
}

export const lifeBiota_CONFIG = config as unknown as LifeBiotaConfig;
export const lifeBiota_SETS = ['A', 'B', 'C', 'D'] as const;
/** Shape of a link. */
export const lifeBiota_FORMS = ['tube', 'bead', 'cone', 'block', 'dome'] as const;
export const lifeBiota_SYMMETRY = ['mirrored pairs', 'around (radial)', 'spiral'] as const;
export const lifeBiota_TIPS = ['nothing', 'ball', 'cone', 'blade', 'foot'] as const;
export const lifeBiota_COLORS = ['skin', 'second color', 'light', 'dark'] as const;
/** What it gives off (decided by dice), and of what: solids as the game's rocks, liquids as its seas and molten cores, gases as its airs. */
export const lifeBiota_WASTE = ['solid', 'liquid', 'gas', 'laser'] as const;
export const lifeBiota_SOLIDS = ['dung', 'silicon', 'iron', 'sulfur', 'carbon', 'sodium', 'copper', 'nickel', 'lithium', 'uranium'] as const;
export const lifeBiota_LIQUIDS = ['seaWater', 'seaMethane', 'seaAmmonia', 'coreHydrogen', 'coreNickel', 'coreSilicate'] as const;
export const lifeBiota_GASES = ['oxygen', 'nitrogen', 'methane', 'co2', 'helium'] as const;
/** What makes it glow (its color: gameMaterials.config.json `biotaGlow`). */
export const lifeBiota_GLOWS = ['nothing', 'silicon', 'iron', 'sulfur', 'carbon', 'sodium', 'copper', 'nickel', 'lithium', 'uranium'] as const;
const NO_YES = ['no', 'yes'] as const;

type Row = [key: string, range: string, start: number, names?: readonly string[]];
const HEAD: [string, Row[]][] = [
  ['Openings (mouths and anuses)', [
    ['plan.openings', 'plan.openings', 1], ['plan.many', '', 0, ['mouths (one anus)', 'anuses (one mouth)']],
    ['plan.tips', '', 0, ['at the ends of the spines', 'on the tips of the limbs (roots, leaves)']],
  ]],
  ['Axis (direction, height)', [['axis.pitch', 'axis.pitch', 0], ['axis.raised', '', 1, ['lies on the ground', 'off the ground']], ['axis.height', 'axis.height', 50]]],
  ['Spines (level 0)', [
    ['spine.links', 'spine.links', 4], ['spine.vary', 'spine.vary', 0], ['spine.shared', 'spine.shared', 1], ['spine.girth', 'spine.girth', 40], ['spine.tall', 'spine.tall', 100],
    ['spine.front', 'spine.front', 90], ['spine.rear', 'spine.rear', 80], ['spine.arch', 'spine.arch', 0], ['spine.wave', 'spine.wave', 0], ['spine.form', '', 0, lifeBiota_FORMS],
    ['fan.open', 'fan.open', 35], ['fan.flat', '', 0, ['a cone', 'side by side']], ['fan.bend', 'fan.bend', 0], ['fan.girth', 'fan.girth', 70], ['vary.spines', 'vary.spines', 0],
  ]],
  ['Neck', [['neck.links', 'neck.links', 0], ['neck.length', 'neck.length', 25], ['neck.girth', 'neck.girth', 55], ['neck.bend', 'neck.bend', 35]]],
  ['Head (mouth link and links past it)', [
    ['head.size', 'head.size', 65], ['head.length', 'head.length', 100], ['head.bend', 'head.bend', 0], ['head.form', '', 1, lifeBiota_FORMS], ['head.color', '', 0, lifeBiota_COLORS],
    ['head.links', 'head.links', 0], ['head.snout', 'head.snout', 60], ['head.snoutGirth', 'head.snoutGirth', 55], ['head.taper', 'head.taper', 70], ['head.snoutForm', '', 0, lifeBiota_FORMS],
    ['head.snoutColor', '', 0, lifeBiota_COLORS], ['mouth.size', 'mouth.size', 45],
  ]],
  ['Anus link and tail', [
    ['vent.size', 'vent.size', 100], ['vent.length', 'vent.length', 100], ['vent.form', '', 0, lifeBiota_FORMS], ['vent.color', '', 0, lifeBiota_COLORS], ['vent.open', 'vent.open', 20],
    ['tail.links', 'tail.links', 0], ['tail.length', 'tail.length', 60], ['tail.girth', 'tail.girth', 35], ['tail.taper', 'tail.taper', 30], ['tail.lift', 'tail.lift', 0], ['tail.curl', 'tail.curl', 0],
    ['tail.form', '', 0, lifeBiota_FORMS], ['tail.color', '', 0, lifeBiota_COLORS],
  ]],
];
const LIMB: Row[] = [
  ['at', '', 25], ['to', '', 75], ['rows', 'limb.rows', 1], ['seat', '', 50], ['count', 'limb.count', 2], ['symmetry', '', 0, lifeBiota_SYMMETRY], ['roll', 'limb.roll', 60], ['step', 'limb.step', 30],
  ['angle', 'limb.angle', 90], ['grow', 'limb.grow', 0], ['links', 'limb.links', 2], ['length', 'limb.length', 60], ['girth', 'limb.girth', 12], ['taper', 'limb.taper', 70], ['flat', 'limb.flat', 100],
  ['across', '', 0, ['wide along the spine', 'wide across it']], ['bend', 'limb.bend', 0], ['curl', 'limb.curl', 0], ['knee', 'limb.knee', 0], ['form', '', 0, lifeBiota_FORMS], ['color', '', 0, lifeBiota_COLORS],
  ['stands', '', 0, NO_YES], ['tip', '', 0, lifeBiota_TIPS], ['tipSize', 'limb.tipSize', 15], ['tipColor', '', 0, lifeBiota_COLORS],
];
const SUB: Row[] = [
  ['sub.rows', 'sub.rows', 0], ['sub.count', 'sub.count', 2], ['sub.symmetry', '', 0, lifeBiota_SYMMETRY], ['sub.angle', 'sub.angle', 45], ['sub.length', 'sub.length', 35], ['sub.links', 'sub.links', 1],
  ['sub.girth', 'sub.girth', 60], ['sub.flat', 'sub.flat', 100], ['sub.bend', 'sub.bend', 0], ['sub.form', '', 0, lifeBiota_FORMS], ['sub.color', '', 0, lifeBiota_COLORS], ['sub.tip', '', 0, lifeBiota_TIPS],
  ['sub.tipSize', 'sub.tipSize', 40], ['sub.tipColor', '', 0, lifeBiota_COLORS],
];
const REST: [string, Row[]][] = [
  ['Sensors', [
    ['sense.at', '', 0], ['eyes.count', 'eyes.count', 2], ['eyes.size', 'eyes.size', 22], ['eyes.apart', 'eyes.apart', 50], ['eyes.turn', 'eyes.turn', 50], ['eyes.stalk', 'eyes.stalk', 0], ['eyes.white', '', 1, ['all dark', 'white with a pupil']],
    ['ears.count', 'ears.count', 0], ['ears.length', 'ears.length', 60], ['ears.width', 'ears.width', 45], ['ears.apart', 'ears.apart', 40],
    ['feelers.count', 'feelers.count', 0], ['feelers.length', 'feelers.length', 120], ['feelers.bend', 'feelers.bend', 40], ['nose.size', 'nose.size', 0],
  ]],
  ['Size and color', [
    ['look.size', 'look.size', 100], ['look.hue', 'look.hue', 30], ['look.sat', 'look.sat', 40], ['look.light', 'look.light', 45], ['look.hueShift', 'look.hueShift', 0], ['look.sat2', 'look.sat2', 35], ['look.light2', 'look.light2', 65], ['vary.seed', '', 1],
  ]],
  ['Waste (what it excretes)', [
    ['waste.kind', '', 0, lifeBiota_WASTE], ['waste.solid', '', 0, lifeBiota_SOLIDS], ['waste.liquid', '', 0, lifeBiota_LIQUIDS], ['waste.gas', '', 0, lifeBiota_GASES], ['waste.power', 'waste.power', 50],
  ]],
  // Last, and all choices: the dice of the rest stay as they were.
  ['Glow (bioluminescence)', [
    ['glow.material', '', 0, lifeBiota_GLOWS], ['glow.tips', '', 1, NO_YES], ['glow.feelers', '', 0, NO_YES], ['glow.eyes', '', 0, NO_YES], ['glow.nose', '', 0, NO_YES], ['glow.tail', '', 0, NO_YES],
    ['glow.limbs', '', 0, NO_YES], ['glow.body', '', 0, NO_YES],
  ]],
];

/** Fixed bounds of the numbers without a range in the config or names. `at`, `to`: 0 mouth … 100 anus … 200 tail's end. */
const FIXED: Record<string, LifeBiotaRange> = { at: [0, 200], to: [0, 200], seat: [0, 100], 'sense.at': [0, 100], 'vary.seed': [1, 9999] };

/** Every number of a genome, in order, with the ranges of a config (the game's own by default). */
export function lifeBiota_params(from: LifeBiotaConfig = lifeBiota_CONFIG): LifeBiotaParam[] {
  const out: LifeBiotaParam[] = [];
  const lifeBiota_add = (group: string, rows: Row[], head = ''): void => {
    for (const [key, range, start, names] of rows) {
      const [section, name] = range.split('.');
      const bounds = names ? [0, names.length - 1] : ((range ? from[section]?.[name] : FIXED[key]) as LifeBiotaRange);
      out.push({ key: head + key, min: bounds[0], max: bounds[1], range, group, start, names });
    }
  };
  for (const [group, rows] of HEAD) lifeBiota_add(group, rows);
  const sets = from.limb.sets as LifeBiotaRange;
  out.push({ key: 'limb.sets', min: sets[0], max: Math.min(sets[1], lifeBiota_SETS.length), range: 'limb.sets', group: 'Limbs', start: 0 });
  lifeBiota_add('Limbs', [['vary.limbs', 'vary.limbs', 0], ['vary.subs', 'vary.subs', 0]]);
  for (const set of lifeBiota_SETS) {
    lifeBiota_add(`Limb set ${set} (level 1)`, LIMB, `${set}.`);
    lifeBiota_add(`Sub-limbs of ${set} (level 2)`, SUB, `${set}.`);
  }
  for (const [group, rows] of REST) lifeBiota_add(group, rows);
  return out;
}

/** The genome with every number set: those given, defaults for the rest. */
export function lifeBiota_full(values: LifeBiotaValues): LifeBiotaValues {
  return { ...DEFAULTS, ...values };
}
const DEFAULTS: LifeBiotaValues = Object.fromEntries(lifeBiota_params().map((p) => [p.key, p.start]));

/** Whether a number changes anything in this genome (a full one): the lab hides the others and variations skip them. */
export function lifeBiota_matters(key: string, v: LifeBiotaValues): boolean {
  const [head, name] = key.split('.');
  const set = (lifeBiota_SETS as readonly string[]).indexOf(head);
  if (set >= 0) {
    if (set >= v['limb.sets']) return false;
    const own = key.slice(2);
    if (own === 'to' || own === 'grow') return v[`${head}.rows`] > 1;
    if (own === 'step') return v[`${head}.symmetry`] === 0 && v[`${head}.count`] > 2;
    if (own === 'across') return v[`${head}.flat`] < 100;
    if (own === 'bend' || own === 'curl' || own === 'knee') return v[`${head}.links`] > 1;
    if (own === 'tipSize' || own === 'tipColor') return v[`${head}.tip`] > 0;
    if (own === 'sub.tipSize' || own === 'sub.tipColor') return v[`${head}.sub.rows`] > 0 && v[`${head}.sub.tip`] > 0;
    if (own === 'sub.bend') return v[`${head}.sub.rows`] > 0 && v[`${head}.sub.links`] > 1;
    return !own.startsWith('sub.') || own === 'sub.rows' || v[`${head}.sub.rows`] > 0;
  }
  if (head === 'fan' || key === 'plan.many' || key === 'spine.vary' || key === 'spine.shared' || key === 'vary.spines') return v['plan.openings'] > 1;
  if (head === 'waste') return name === 'kind' || name === 'power' || name === lifeBiota_WASTE[v['waste.kind']];
  if (head === 'glow') return name === 'material' || v['glow.material'] > 0;
  if (key === 'vary.limbs') return v['limb.sets'] > 0;
  if (key === 'vary.subs') return lifeBiota_SETS.some((s, i) => i < v['limb.sets'] && v[`${s}.sub.rows`] > 0);
  if (key === 'axis.height') return v['axis.raised'] === 1;
  if (head === 'neck') return name === 'links' || v['neck.links'] > 0;
  if (name.startsWith('snout') || key === 'head.taper') return v['head.links'] > 0;
  if (head === 'tail') return name === 'links' || v['tail.links'] > 0;
  if (head === 'eyes' || head === 'ears' || head === 'feelers') return name === 'count' || v[`${head}.count`] > 0;
  return true;
}
