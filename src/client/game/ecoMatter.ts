// @file What an ecosystem is made of: 17 ingredients (nine materials, five gases, three liquids), and the scores that say which gas or liquid a place has (ECOLOGY.md §2).
//
// A score keeps only the intruders: the place's own gas is `start` minus their sum, so giving off one is a single write
// and the total cannot drift. The highest leads; a new leader needs `margin` more than the old one, so it never flickers.
import { gameMaterials_LIST } from './gameMaterials';
import type { WorldBodyGameAmbient } from './worldBodyGame';

export const ecoMatter_GASES = ['nitrogen', 'methane', 'helium', 'oxygen', 'co2'] as const;
export const ecoMatter_LIQUIDS = ['seaWater', 'seaMethane', 'seaAmmonia'] as const;
/** Every ingredient, in order: a composition is one count for each. */
export const ecoMatter_LIST = [...gameMaterials_LIST, ...ecoMatter_GASES, ...ecoMatter_LIQUIDS] as const;
export type EcoMatterKey = (typeof ecoMatter_LIST)[number];
export const ecoMatter_SOLIDS = gameMaterials_LIST.length;
const FIRST_LIQUID = ecoMatter_SOLIDS + ecoMatter_GASES.length;
export const ecoMatter_COUNT = ecoMatter_LIST.length;
/** No air, or no liquid. */
export const ecoMatter_NONE = ecoMatter_COUNT;

export function ecoMatter_state(i: number): 'solid' | 'gas' | 'liquid' {
  return i < ecoMatter_SOLIDS ? 'solid' : i < FIRST_LIQUID ? 'gas' : 'liquid';
}

/** The ingredient of an ambient; `ecoMatter_NONE` for none and lava. */
export function ecoMatter_of(ambient: WorldBodyGameAmbient | null): number {
  const i = (ecoMatter_LIST as readonly string[]).indexOf(ambient ?? '');
  return i < 0 ? ecoMatter_NONE : i;
}

/** The air or the liquid of one place. */
export interface EcoMatterScore {
  /** What it had at the start: an ingredient, or none. */
  own: number;
  start: number;
  /** Points of each ingredient that is not its own (by ingredient). */
  others: Int32Array;
  sum: number;
  lead: number;
}

export function ecoMatter_score(own: number, start: number): EcoMatterScore {
  return { own, start, others: new Int32Array(ecoMatter_COUNT + 1), sum: 0, lead: own };
}

export function ecoMatter_points(score: EcoMatterScore, i: number): number {
  return i === score.own ? Math.max(0, score.start - score.sum) : score.others[i];
}

/** One unit given off. Its own gas changes nothing. Past `start` the own gas is simply gone: the units are kept, so they can come back. */
export function ecoMatter_give(score: EcoMatterScore, i: number): void {
  if (i === score.own) return;
  score.others[i]++;
  score.sum++;
}

/** One unit taken in: false when there is none. */
export function ecoMatter_take(score: EcoMatterScore, i: number): boolean {
  if (i === score.own) return true;
  if (score.others[i] <= 0) return false;
  score.others[i]--;
  score.sum--;
  return true;
}

/** Looks who leads now: true when it changed. */
export function ecoMatter_settle(score: EcoMatterScore, margin: number): boolean {
  let best = score.lead;
  let most = ecoMatter_points(score, best) + margin - 1;
  for (let i = ecoMatter_SOLIDS; i <= ecoMatter_NONE; i++) {
    const points = ecoMatter_points(score, i);
    if (points > most) [best, most] = [i, points];
  }
  const changed = best !== score.lead;
  score.lead = best;
  return changed;
}
