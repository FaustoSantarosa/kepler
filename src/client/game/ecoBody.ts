// @file The body of an ecosystem's species: a parametric creature's genome (LIFE.md §18) rolled from the species' own seed until it fits its way of life: rooted life has roots, animals do not, its intelligence is the species' level, and what it excretes is what it leaves of its food.
import { ecoMatter_COUNT, ecoMatter_LIST, ecoMatter_state } from './ecoMatter';
import type { EcoSpecies } from './ecoSpecies';
import type { LifeBiotaValues } from './lifeBiota';
import { lifeBiota_GASES, lifeBiota_LIQUIDS, lifeBiota_SOLIDS, lifeBiota_WASTE } from './lifeBiota';
import { lifeBiotaGlow_give } from './lifeBiotaGlow';
import { lifeBiotaPlan_make } from './lifeBiotaPlan';
import { lifeBiotaRoll_genome } from './lifeBiotaRoll';

/** Most bodies tried before the last one is taken as it is. */
const TRIES = 40;

/** What an animal leaves of the species it eats, by ingredient (units, all its foods together). Rooted life leaves nothing. */
export function ecoBody_waste(s: EcoSpecies, all: readonly EcoSpecies[]): number[] {
  const left = new Array<number>(ecoMatter_COUNT).fill(0);
  if (s.rooted) return left;
  for (const food of ecoBody_foods(s, all)) food.body.forEach((units, i) => (left[i] += s.diet[i] ? 0 : units));
  return left;
}

/** The species it can eat: they live where it lives, hold something it keeps, and are not too big for it. */
export function ecoBody_foods(s: EcoSpecies, all: readonly EcoSpecies[]): EcoSpecies[] {
  return all.filter((o) => s.eats[o.id]);
}

/** Its genome: the same species always gets the same body. */
export function ecoBody_genome(s: EcoSpecies, all: readonly EcoSpecies[]): LifeBiotaValues {
  let made: LifeBiotaValues = {};
  for (let attempt = 0; attempt < TRIES; attempt++) {
    made = lifeBiotaRoll_genome(s.seed + attempt * 1000003, s.level);
    if ((lifeBiotaPlan_make(made).locomotion === 'rooted') === s.rooted) break;
  }
  const left = ecoBody_waste(s, all);
  const most = left.indexOf(Math.max(...left));
  if (left[most] > 0) ecoBody_excrete(made, most);
  lifeBiotaGlow_give(made, lifeBiotaPlan_make(made), s.body, s.zone > 0, s.seed); // zone 0 is the surface, the others caves
  return made;
}

function ecoBody_excrete(genome: LifeBiotaValues, i: number): void {
  const state = ecoMatter_state(i);
  const names: readonly string[] = state === 'solid' ? lifeBiota_SOLIDS : state === 'liquid' ? lifeBiota_LIQUIDS : lifeBiota_GASES;
  genome['waste.kind'] = lifeBiota_WASTE.indexOf(state);
  genome[`waste.${state}`] = Math.max(0, names.indexOf(ecoMatter_LIST[i]));
}
