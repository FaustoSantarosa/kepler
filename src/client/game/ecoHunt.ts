// @file How an ecosystem's animals eat, hunt and fight: alone or as a pack (more to catch with, but the meat is shared), prey that herds, bites back or stands together, stolen eggs, and what everyone around learns from it: its kind fears the eater, the eater's victims fear bold prey, and those the prey used to hunt think better of the eater.
import { ecoMatter_SOLIDS } from './ecoMatter';
import { ecoBreed_adult } from './ecoBreed';
import { ecoDeed_DONE, ecoDeed_done } from './ecoDeed';
import { ecoGut_hold, ecoGut_units } from './ecoGut';
import { ecoPack_chase, ecoPack_judge, ecoPack_opinion } from './ecoPack';
import { ecoPlace_NEAR, ecoPlace_ring } from './ecoPlace';
import { ecoRules_CONFIG } from './ecoRules';
import type { EcoSpecies } from './ecoSpecies';
import type { EcoState } from './ecoState';
import { ecoState_dice, ecoState_die, ecoState_move, ecoState_near, ecoState_remove, ecoState_unit } from './ecoState';

/** Those of one kind (of one pack: `pack` ≥ 0) within a ring of a node, `self` left out. */
function ecoHunt_beside(state: EcoState, node: number, kind: number, self: number, pack = -1): number[] {
  const out: number[] = [];
  const s = state.species[kind];
  for (let i = 0; i < 7; i++) {
    const at = ecoState_near(state, node, i, s);
    if (i > 0 && at === node) continue;
    for (let other = state.first[at]; other >= 0; other = state.next[other]) if (other !== self && state.kind[other] === kind && !state.egg[other] && !state.asleep[other] && (pack < 0 || state.packs.of[other] === pack)) out.push(other);
  }
  return out;
}

/** A unit lying on the ground, at a place of its near list. */
export function ecoHunt_pick(state: EcoState, slot: number, s: EcoSpecies, k: number, material: number): void {
  const { place, ground } = state;
  const node = state.node[slot];
  const layer = node >= place.cells ? place.cells : 0;
  const at = place.near[(node - layer) * ecoPlace_NEAR + k] + layer;
  ground[at * ecoMatter_SOLIDS + material]--;
  state.aim[slot] = at;
  ecoHunt_swallow(state, slot, s, material);
}

/** Tries to catch a living thing (or an egg) within reach, and eats it with its pack. */
export function ecoHunt_strike(state: EcoState, slot: number, s: EcoSpecies, prey: number): void {
  const { animal, folk, pack } = ecoRules_CONFIG;
  const p = state.species[state.kind[prey]];
  const mine = state.packs.of[slot];
  const helpers = p.rooted || mine < 0 ? [] : ecoHunt_beside(state, state.node[prey], s.id, slot, mine);
  if (!p.rooted && !state.egg[prey]) {
    ecoPack_chase(state, slot, prey);
    const herd = ecoHunt_beside(state, state.node[prey], p.id, prey);
    const chance = animal.catch + (s.folk ? folk.hunt[s.folk.tech] : 0) + helpers.length * pack.help + (ecoBreed_adult(state, prey, p) ? 0 : animal.young) + (state.asleep[prey] ? 100 : 0) - Math.min(pack.herdMost, herd.length * pack.herd);
    if (ecoState_dice(state, slot, 3, 100) >= Math.max(1, Math.min(95, chance))) {
      ecoDeed_done(state, slot, ecoDeed_DONE.missed, state.node[prey]);
      if (p.brave) ecoHunt_hurt(state, slot, p.id, 1 + (herd.length >> 1));
      return;
    }
    ecoHunt_witness(state, prey, s.id);
  }
  const units = p.units + state.fed[prey];
  const gut = ecoGut_units(state, prey);
  ecoState_move(state, slot, state.node[prey]);
  ecoState_remove(state, prey, 4);
  state.eater[p.id] = s.id;
  const table = [slot, ...helpers];
  for (let u = 0; u < units; u++) ecoHunt_swallow(state, table[u % table.length], s, ecoState_unit(p, u));
  gut.forEach((ingredient, u) => ecoHunt_swallow(state, table[(units + u) % table.length], s, ingredient));
}

/** Hit by a species, `times` over: it loses energy and learns to keep away from it. */
export function ecoHunt_hurt(state: EcoState, slot: number, by: number, times: number): void {
  ecoDeed_done(state, slot, ecoDeed_DONE.hurt);
  state.energy[slot] -= ecoRules_CONFIG.pack.hit * Math.min(4, times);
  ecoPack_judge(state, slot, by, -1);
  if (state.energy[slot] <= 0) ecoState_die(state, slot, 6);
}

/** One unit eaten: its diet stays (energy, and the next children) while there is room; the rest comes out later (ecoGut). */
export function ecoHunt_swallow(state: EcoState, slot: number, s: EcoSpecies, ingredient: number): void {
  ecoDeed_done(state, slot, ecoDeed_DONE.ate);
  if (s.diet[ingredient]) {
    state.digests[slot] = Math.max(state.step, state.digests[slot]) + Math.trunc(ecoRules_CONFIG.animal.digestion / s.step);
    state.energy[slot] = Math.min(s.stomach, state.energy[slot] + Math.trunc((ecoRules_CONFIG.animal.perUnit * s.pace) / 100));
    if (state.fed[slot] < s.units * s.litter) {
      state.fed[slot]++;
      return;
    }
  }
  ecoGut_hold(state, slot, s, ingredient);
}

/** Those around see it eaten: its own kind thinks worse of the eater, for good; those that fear the victim's kind, better. */
function ecoHunt_witness(state: EcoState, prey: number, eater: number): void {
  const victim = state.species[state.kind[prey]];
  const { fear } = ecoRules_CONFIG.mind;
  // A pack hears of it once.
  let told = -1;
  for (let i = 0; i < ecoPlace_ring(3); i++) {
    const at = ecoState_near(state, state.node[prey], i, victim);
    if (i > 0 && at === state.node[prey]) continue;
    for (let other = state.first[at]; other >= 0; other = state.next[other]) {
      const o = state.species[state.kind[other]];
      if (o.wet !== victim.wet || o.rooted || state.egg[other] || state.asleep[other] || o.id === eater) continue;
      const pack = state.packs.of[other];
      if (pack >= 0 && pack === told && o.level >= 2) continue;
      if (o.id === victim.id) ecoPack_judge(state, other, eater, -1);
      else if (ecoPack_opinion(state, other, victim.id) <= fear && !state.species[eater].eats[o.id]) ecoPack_judge(state, other, eater, 1);
      else continue;
      told = pack;
    }
  }
}
