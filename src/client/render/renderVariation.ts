// @file Variations of a parametric model (decision 0026): a reference rolled from a seed, and variations that differ from their base in `degree` parameters.
//
// General rules, for every generated model (ships, domes, robots, dwellings; suits later):
// - A model is a list of parameters, each with a range. The reference rolls every parameter from its seed.
// - A variation has a base (the reference or an earlier variation) and a degree, an integer: how many parameters
//   differ from the base. They are picked at random among the parameters that matter for the base, never twice.
// - Each picked parameter rolls its own die inside its range (it may land on the base's value again: it was still
//   picked), except a yes/no parameter, which does not roll: it flips. Every other parameter keeps the base's value.
// The game decides at the start which variations a run needs, in order, each with its base, degree and seed (the
// missions' timeline, gameVariations); drawing applies them here.

/** From one roll's seed to the next, for a model that does not fit, and the most rolls. */
const REROLL = 0x9e3779b1;
const MOST_ROLLS = 60;

/** One number of a model: its key (as the parametric lab names it), its range, whole or not, and yes/no (0 or 1). */
export interface RenderVariationParam {
  key: string;
  min: number;
  max: number;
  integer: boolean;
  bool?: boolean;
}

/** A model's numbers by parameter key. */
export type RenderVariationValues = Record<string, number>;

/** A variation asked for by the game: which one (a mission's group), the group it varies from (0 = the reference), its degree and the seed of its dice. */
export interface RenderVariationAsk {
  group: number;
  base: number;
  degree: number;
  seed: number;
}

/** Numbers 0 ≤ n < 1 from a seed (mulberry32): the same in every browser. */
export function renderVariation_rand(start: number): () => number {
  let a = start >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** One die inside a parameter's range: whole numbers include both ends. */
export function renderVariation_roll(param: RenderVariationParam, rand: () => number): number {
  if (!param.integer && !param.bool) return param.min + rand() * (param.max - param.min);
  return Math.min(param.max, Math.floor(param.min + rand() * (param.max - param.min + 1)));
}

/** The reference: every parameter rolled from the seed, in list order. */
export function renderVariation_reference(params: readonly RenderVariationParam[], seed: number): RenderVariationValues {
  const rand = renderVariation_rand(seed);
  const values: RenderVariationValues = {};
  for (const param of params) values[param.key] = renderVariation_roll(param, rand);
  return values;
}

/**
 * A variation: its base with `degree` different parameters, picked from `choices` (those that matter for the base),
 * each rolled again, or flipped when yes/no. A degree above the number of choices changes them all; 0 is the base.
 */
export function renderVariation_make(base: RenderVariationValues, choices: readonly RenderVariationParam[], degree: number, seed: number): RenderVariationValues {
  const rand = renderVariation_rand(seed);
  const values = { ...base };
  const pool = choices.slice();
  const count = Math.min(pool.length, Math.max(0, Math.floor(degree)));
  for (let i = 0; i < count; i++) {
    const j = i + Math.min(pool.length - i - 1, Math.floor(rand() * (pool.length - i))); // not picked yet
    [pool[i], pool[j]] = [pool[j], pool[i]];
    const param = pool[i];
    values[param.key] = param.bool ? 1 - (base[param.key] === 1 ? 1 : 0) : renderVariation_roll(param, rand);
  }
  return values;
}

/** A model of its own design (an alien species' ship, dome, robot or dwelling): a reference from its own seed, no base. */
export interface RenderVariationOwn {
  group: number;
  seed: number;
}

/**
 * A model's whole family in a run: group 0 is the reference (from `seed`); each ask, in order, varies from its base's
 * values (asked earlier, or the reference), picking among the parameters `used` says matter for that base. `own`:
 * other designs (aliens'), each a reference from its own seed under its group. `first`: the reference, when it was not just rolled. `fits`: a model
 * (but the reference) that does not is rolled again from another seed.
 */
export function renderVariation_family(
  params: readonly RenderVariationParam[], used: (values: RenderVariationValues) => Set<string>, seed: number, asks: readonly RenderVariationAsk[],
  own: readonly RenderVariationOwn[] = [], first = renderVariation_reference(params, seed), fits: (values: RenderVariationValues) => boolean = () => true,
): Map<number, RenderVariationValues> {
  const family = new Map<number, RenderVariationValues>([[0, first]]);
  const renderVariation_fitting = (make: (seed: number) => RenderVariationValues, from: number) => {
    let values = make(from);
    for (let roll = 1; roll < MOST_ROLLS && !fits(values); roll++) values = make(from + roll * REROLL);
    return values;
  };
  for (const design of own) family.set(design.group, renderVariation_fitting((roll) => renderVariation_reference(params, roll), design.seed));
  for (const ask of asks) {
    const base = family.get(ask.base) ?? family.get(0)!;
    const matter = used(base);
    const choices = params.filter((param) => matter.has(param.key));
    family.set(ask.group, renderVariation_fitting((roll) => renderVariation_make(base, choices, ask.degree, roll), ask.seed));
  }
  return family;
}

/** The keys whose values differ between two sets of numbers (for checks and the info panel). */
export function renderVariation_changed(reference: RenderVariationValues, variation: RenderVariationValues): string[] {
  return Object.keys(variation).filter((key) => variation[key] !== reference[key]);
}
