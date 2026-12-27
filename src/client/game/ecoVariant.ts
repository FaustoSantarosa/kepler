// @file Individuals that bear a little more or less cold, or heat, than their species (ECOLOGY.md §14): two inherited numbers, in steps of `vary.degrees`. A birth very rarely changes one of them by a step; children take after their parents. Who bears more grows on less, so nothing bears everything in the end.
//
// Both numbers are one code per slot (EcoState.gene): 0 = as the species. What an individual bears is a copy of its
// species with other limits, made once per code and kept in the state; almost everyone is the species itself.
import { ecoRules_CONFIG } from './ecoRules';
import type { EcoSpecies } from './ecoSpecies';
import type { EcoState } from './ecoState';
import { ecoState_dice } from './ecoState';

/** Steps from the species a limit can go, each way. */
export const ecoVariant_MOST = 2;
const SIDE = ecoVariant_MOST * 2 + 1;

/** Steps more of cold and of heat than its species bears (negative = less). */
export interface EcoVariant {
  cold: number;
  heat: number;
}

export function ecoVariant_code({ cold, heat }: EcoVariant): number {
  return cold || heat ? 1 + (cold + ecoVariant_MOST) * SIDE + heat + ecoVariant_MOST : 0;
}

export function ecoVariant_read(code: number): EcoVariant {
  return code ? { cold: Math.trunc((code - 1) / SIDE) - ecoVariant_MOST, heat: ((code - 1) % SIDE) - ecoVariant_MOST } : { cold: 0, heat: 0 };
}

function ecoVariant_range(s: EcoSpecies, { cold, heat }: EcoVariant): [number, number] {
  const { degrees } = ecoRules_CONFIG.vary;
  return [s.warm[0] - cold * degrees, s.warm[1] + heat * degrees];
}

/** The species as this individual is one of it: with its own limits. Societies go by what they know and wear instead. */
export function ecoVariant_of(state: EcoState, slot: number): EcoSpecies {
  const s = state.species[state.kind[slot]];
  const code = state.gene[slot];
  if (code === 0 || s.folk) return s;
  const key = s.id * 256 + code;
  const known = state.variants.get(key);
  // A society that comes changes who eats whom, for all: those copies are old.
  if (known?.eats === s.eats) return known;
  const variant = ecoVariant_read(code);
  const made: EcoSpecies = { ...s, warm: ecoVariant_range(s, variant), pace: Math.max(20, 100 - (variant.cold + variant.heat) * ecoRules_CONFIG.vary.cost) };
  state.variants.set(key, made);
  return made;
}

/** A child's own limits: each as one of its parents' (`other` = -1: it has only one), and very rarely one of the two a step off, either way. */
export function ecoVariant_inherit(state: EcoState, child: number, parent: number, other: number): void {
  const s = state.species[state.kind[child]];
  const { rare, least } = ecoRules_CONFIG.vary;
  if (s.folk) return;
  let code = state.gene[parent];
  if (other >= 0 && state.gene[other] !== code) {
    const [a, b] = [ecoVariant_read(code), ecoVariant_read(state.gene[other])];
    const from = ecoState_dice(state, child, 12, 4);
    const mixed = { cold: from & 1 ? a.cold : b.cold, heat: from & 2 ? a.heat : b.heat };
    if (ecoVariant_fits(s, mixed, least)) code = ecoVariant_code(mixed);
  }
  if (ecoState_dice(state, child, 14, 10000) < rare) {
    const next = ecoVariant_read(code);
    const way = ecoState_dice(state, child, 15, 4);
    next[way & 1 ? 'cold' : 'heat'] += way & 2 ? 1 : -1;
    if (ecoVariant_fits(s, next, least)) code = ecoVariant_code(next);
  }
  state.gene[child] = code;
}

/** Within the steps there are, and with some degrees left to live in. */
function ecoVariant_fits(s: EcoSpecies, variant: EcoVariant, least: number): boolean {
  const [cold, heat] = ecoVariant_range(s, variant);
  return Math.abs(variant.cold) <= ecoVariant_MOST && Math.abs(variant.heat) <= ecoVariant_MOST && heat - cold >= least;
}
