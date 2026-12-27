// @file How an ecosystem's species have children: one means each (LIFE.md §13), whatever their level. Rooted life: runners from its roots, seeds, spores, fruit (seeds one can see, take and eat). Animals: splitting in two, eggs, live birth; from one parent or two; many children left alone or few looked after. A child costs a whole body of matter, so a bigger litter takes a longer time to eat for.
import { ecoDeed_DONE, ecoDeed_done } from './ecoDeed';
import { ecoEase_of } from './ecoEase';
import { ecoPack_merged, ecoPack_opinion } from './ecoPack';
import { ecoPlace_RINGS, ecoPlace_ring } from './ecoPlace';
import { ecoRules_CONFIG } from './ecoRules';
import type { EcoSpecies } from './ecoSpecies';
import type { EcoState } from './ecoState';
import { ecoState_add, ecoState_crowded, ecoState_dice, ecoState_die, ecoState_near, ecoState_rootedAt } from './ecoState';
import { ecoVariant_inherit } from './ecoVariant';

export type EcoBreedMeans = 'runners' | 'seeds' | 'spores' | 'fruit' | 'splitting' | 'eggs' | 'live birth';
/** What is rolled; some of those with seeds bear fruit instead (ecoSpecies_make). */
export const ecoBreed_ROOTED: readonly EcoBreedMeans[] = ['runners', 'seeds', 'spores'];
export const ecoBreed_ANIMAL: readonly EcoBreedMeans[] = ['splitting', 'eggs', 'live birth'];

/** Whether it has grown up. */
export function ecoBreed_adult(state: EcoState, slot: number, s: EcoSpecies): boolean {
  return !state.egg[slot] && (state.step - state.born[slot]) * 100 > s.life * ecoRules_CONFIG.breed.adult;
}

/** Whether an animal would have children now: grown, well fed, at ease, with a litter in its belly (one child will do late in life). */
export function ecoBreed_ready(state: EcoState, slot: number, s: EcoSpecies, ease: number): boolean {
  const { breed, folk } = ecoRules_CONFIG;
  // A society has as many as its land holds.
  if (s.folk && state.living[s.id] * folk.room >= state.place.cells) return false;
  const age = (state.step - state.born[slot]) * 100;
  const wanted = age > s.life * breed.late ? 1 : s.litter;
  return state.fed[slot] >= s.units * wanted && ease >= breed.ease && state.energy[slot] * 100 >= s.stomach * breed.energy && age > s.life * breed.adult;
}

/** Whether another of its kind would be the second parent: grown, not starving; its belly does not matter. */
export function ecoBreed_partner(state: EcoState, slot: number, s: EcoSpecies): boolean {
  return ecoBreed_adult(state, slot, s) && state.energy[slot] * 100 >= s.stomach * ecoRules_CONFIG.breed.partner;
}

/** Ready, with nobody in sight: it calls, and answers the last other one that called (its slot, -1 = none). Calls carry as far as they need to. */
export function ecoBreed_call(state: EcoState, slot: number, s: EcoSpecies): number {
  const other = state.caller[s.id];
  if (other >= 0 && other !== slot && state.step - state.called[s.id] <= 4 && state.kind[other] === s.id && !state.egg[other] && !state.asleep[other]) return other;
  state.caller[s.id] = slot;
  state.called[s.id] = state.step;
  return -1;
}

/** Its children, as many as its belly makes. Two parents share the cost, and the children think as both. */
export function ecoBreed_litter(state: EcoState, slot: number, s: EcoSpecies, partner: number): void {
  const { breed } = ecoRules_CONFIG;
  const node = state.node[slot];
  const count = Math.min(s.litter, Math.trunc(state.fed[slot] / s.units));
  const n = state.species.length;
  const splits = s.means === 'splitting';
  let made = 0;
  for (; made < count; made++) {
    const child = ecoState_add(state, s.id, node, s.means === 'eggs');
    if (child < 0) break;
    ecoVariant_inherit(state, child, slot, partner);
    if (splits) state.energy[child] = state.energy[slot] >> 1;
    else if (s.means === 'live birth') state.energy[child] = Math.trunc((s.stomach * breed.born) / 100);
    for (let i = 0; i < n; i++) state.opinion[child * n + i] = partner < 0 ? ecoPack_opinion(state, slot, i) : ecoPack_merged(ecoPack_opinion(state, slot, i), ecoPack_opinion(state, partner, i));
  }
  if (!made) return;
  state.fed[slot] -= made * s.units;
  state.births[s.id] += made;
  ecoDeed_done(state, slot, ecoDeed_DONE.bred);
  if (partner >= 0) ecoDeed_done(state, partner, ecoDeed_DONE.wooed, node);
  // Both halves start their life anew.
  if (splits) {
    state.energy[slot] >>= 1;
    state.born[slot] = state.step;
    return;
  }
  const cost = Math.trunc((s.stomach * (s.means === 'eggs' ? breed.eggCost : breed.birthCost)) / 100);
  for (const parent of partner < 0 ? [slot] : [slot, partner]) state.energy[parent] = Math.max(1, state.energy[parent] - (partner < 0 ? cost : cost >> 1));
}

/** One that has enough gives some of its energy to a hungry one beside it: its young, or one of its pack. */
export function ecoBreed_feed(state: EcoState, slot: number, hungry: number, s: EcoSpecies): void {
  const { breed } = ecoRules_CONFIG;
  if (state.energy[slot] * 2 < s.stomach || state.energy[hungry] * 2 > s.stomach) return;
  const gift = Math.trunc((s.stomach * breed.gift) / 100);
  state.energy[slot] -= gift;
  state.energy[hungry] += gift;
  ecoDeed_done(state, slot, ecoDeed_DONE.gave, state.node[hungry]);
  ecoDeed_done(state, hungry, ecoDeed_DONE.ate, state.node[slot]);
}

/** An egg, a seed or a fruit waits for a good moment, some of them long, and dries up if none comes. */
export function ecoBreed_egg(state: EcoState, slot: number, s: EcoSpecies): void {
  const { breed } = ecoRules_CONFIG;
  const age = state.step - state.born[slot];
  if (age > breed.eggLife) return ecoState_die(state, slot, 5);
  if (state.asleep[slot] > state.step) return; // carried where its young could not come out (gameNatureThings)
  const [least, most] = s.means === 'fruit' ? breed.fruit : breed.egg;
  // Each its own: a multiple of a prime spreads them out.
  const sleeps = (slot * 7919 + state.born[slot]) % 100 < s.sleep;
  if (age < least + (sleeps ? (slot * 104729) % (breed.eggLife >> 1) : slot % (most - least + 1))) return;
  if (ecoEase_of(state, state.node[slot], s) < breed.hatch) return;
  if (s.rooted && ecoState_crowded(state, state.node[slot])) return;
  state.egg[slot] = 0;
  state.born[slot] = state.step;
  state.eggs[s.id]--;
  state.living[s.id]++;
}

/** A rooted one with a full belly: a runner next to it (alive at once), a seed near it or on the wind, a spore anywhere; always `rooted.gap` cells away from the grown ones. */
export function ecoBreed_sprout(state: EcoState, slot: number, s: EcoSpecies): void {
  const { rooted } = ecoRules_CONFIG;
  const { place } = state;
  const node = state.node[slot];
  const layer = node >= place.cells ? place.cells : 0;
  // Places it can reach: from the first ring past the gap to the last one.
  const first = Math.min(ecoPlace_RINGS, rooted.gap + 1);
  const near = ecoPlace_ring(first);
  const reach = ecoPlace_ring(Math.min(ecoPlace_RINGS, Math.max(first, s.means === 'runners' ? rooted.runner : rooted.spread)) + 1) - near;
  const far = s.means === 'runners' ? 0 : s.means === 'spores' ? 100 : rooted.far;
  for (let t = 0; t < rooted.tries; t++) {
    const flies = ecoState_dice(state, slot, t * 2, 100) < far;
    const at = flies ? layer + ecoState_dice(state, slot, t * 2 + 1, place.cells) : ecoState_near(state, node, near + ecoState_dice(state, slot, t * 2 + 1, reach), s);
    // Where it is never the right temperature nothing takes root.
    if (at === node || place.part[at] !== s.part || place.mean[at] < s.warm[0] || place.mean[at] > s.warm[1] || ecoState_rootedAt(state, at) || ecoState_crowded(state, at)) continue;
    const child = ecoState_add(state, s.id, at, s.means !== 'runners');
    if (child < 0) return;
    ecoVariant_inherit(state, child, slot, -1);
    state.fed[slot] -= s.units;
    state.births[s.id]++;
    ecoDeed_done(state, slot, ecoDeed_DONE.bred);
    return;
  }
}
