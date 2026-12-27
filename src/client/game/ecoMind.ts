// @file What an animal of an ecosystem does with its step: it scores what it could do now (stand its ground, flee, find a bearable place, eat, breed, look for a partner, keep to its pack, watch its eggs, stay near a friend, wander) and does the highest, as every being of the game (lifeMind). It acts on what it, or its pack, has learned to think of each species.
import { ecoBreed_adult, ecoBreed_call, ecoBreed_feed, ecoBreed_litter, ecoBreed_partner, ecoBreed_ready } from './ecoBreed';
import type { EcoDeedAct } from './ecoDeed';
import { ecoDeed_act, ecoDeed_allowed } from './ecoDeed';
import { ecoEase_AIR, ecoEase_air, ecoEase_of, ecoEase_strain, ecoEase_warmth } from './ecoEase';
import { ecoFolk_live } from './ecoFolk';
import { ecoGut_leave } from './ecoGut';
import { ecoIce_atSea, ecoIce_near, ecoIce_open } from './ecoIce';
import { ecoHunt_hurt, ecoHunt_pick, ecoHunt_strike } from './ecoHunt';
import { ecoMatter_SOLIDS } from './ecoMatter';
import { ecoPack_chase, ecoPack_lead, ecoPack_leave, ecoPack_meet, ecoPack_near, ecoPack_opinion, ecoPack_prey } from './ecoPack';
import { ecoPlace_NEAR, ecoPlace_degrees, ecoPlace_ring } from './ecoPlace';
import { ecoRules_CONFIG } from './ecoRules';
import type { EcoSpecies } from './ecoSpecies';
import type { EcoState } from './ecoState';
import { ecoState_dice, ecoState_die, ecoState_move, ecoState_near } from './ecoState';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';

/** The nearest of each thing it sees: its place in the near list (0 = its own node, -1 = none) and its slot. */
interface EcoMindView {
  threat: number;
  threatSlot: number;
  prey: number;
  preySlot: number;
  rock: number;
  rockOf: number;
  kin: number;
  kinSlot: number;
  /** Its kind in sight, and those of its pack. */
  herd: number;
  mates: number;
  lead: number;
  partner: number;
  partnerSlot: number;
  young: number;
  /** One of its pack beside it that starves. */
  needy: number;
  nest: number;
  friend: number;
}

const NOTHING: EcoMindView = { threat: -1, threatSlot: -1, prey: -1, preySlot: -1, rock: -1, rockOf: -1, kin: -1, kinSlot: -1, herd: 0, mates: 0, lead: -1, partner: -1, partnerSlot: -1, young: -1, needy: -1, nest: -1, friend: -1 };
const view: EcoMindView = { ...NOTHING };

function ecoMind_look(state: EcoState, slot: number, s: EcoSpecies, share: number): EcoMindView {
  const { place, species, ground } = state;
  const { animal, mind } = ecoRules_CONFIG;
  const node = state.node[slot];
  const layer = node >= place.cells ? place.cells : 0;
  const from = (node - layer) * ecoPlace_NEAR;
  const reach = ecoPlace_ring(Math.min(5, animal.sight[s.level - 1]) + 1);
  const pack = state.packs.of[slot];
  const lead = ecoPack_lead(state, slot);
  Object.assign(view, NOTHING);
  const { near } = place;
  const { solids } = s;
  for (let k = 0; k < reach; k++) {
    const cell = near[from + k];
    if (cell < 0) continue;
    const at = cell + layer;
    let rock = -1;
    if (view.rock < 0) for (let i = 0; i < solids.length; i++) if (ground[at * ecoMatter_SOLIDS + solids[i]] > 0) rock = solids[i];
    // Most cells are bare.
    if ((rock < 0 && state.first[at] < 0) || !ecoIce_open(place, node, at, s)) continue;
    // What lies under the ice is the sea's.
    if (rock >= 0 && !ecoIce_atSea(place, at, s)) [view.rock, view.rockOf] = [k, rock];
    for (let other = state.first[at]; other >= 0; other = state.next[other]) {
      if (other === slot) continue;
      const o = species[state.kind[other]];
      // Those that hibernate are out of sight, but a hungry hunter digs out one beside it now and then.
      if (state.asleep[other]) {
        if (k < 7 && view.prey < 0 && s.eats[o.id] && ecoState_dice(state, slot, 8, 100) < animal.dig && !ecoMind_hidden(state, other, o)) [view.prey, view.preySlot] = [k, other];
        continue;
      }
      if (state.egg[other]) {
        if (o.id === s.id) view.nest = view.nest < 0 ? k : view.nest;
        // Eggs are found only from beside them.
        else if (k < 7 && view.prey < 0 && !o.rooted && s.eats[o.id] && ecoMind_stolen(state, slot, at, o)) [view.prey, view.preySlot] = [k, other];
        continue;
      }
      if (o.id === s.id) {
        view.herd++;
        if (pack >= 0 && state.packs.of[other] === pack) {
          view.mates++;
          if (view.needy < 0 && k < 7 && state.energy[other] * 4 < s.stomach) view.needy = other;
        }
        if (other === lead) view.lead = k;
        if (view.kin < 0) [view.kin, view.kinSlot] = [k, other];
        if (s.parents === 2 && view.partner < 0 && ecoBreed_partner(state, other, s)) [view.partner, view.partnerSlot] = [k, other];
        if (s.care && view.young < 0 && k < 7 && !ecoBreed_adult(state, other, s)) view.young = other;
        continue;
      }
      const opinion = o.rooted ? 0 : ecoPack_opinion(state, slot, o.id);
      if (view.threat < 0 && opinion <= mind.fear && o.eats[s.id]) [view.threat, view.threatSlot] = [k, other];
      if (view.friend < 0 && opinion >= mind.friend) view.friend = k;
      // Prey that hits back is left alone, until hunger is stronger.
      if (view.prey < 0 && s.eats[o.id] && (opinion > mind.fear || share < mind.dare) && !ecoMind_hidden(state, other, o)) [view.prey, view.preySlot] = [k, other];
    }
  }
  return view;
}

/** Whether it finds an egg beside it: not often, and hardly while a grown one looks after it. */
function ecoMind_stolen(state: EcoState, slot: number, node: number, o: EcoSpecies): boolean {
  const { breed, animal } = ecoRules_CONFIG;
  if (state.eggs[o.id] + state.living[o.id] < animal.hide || ecoState_dice(state, slot, 6, 100) >= breed.eggSeen) return false;
  if (!o.care) return true;
  for (let i = 0; i < 7; i++) for (let other = state.first[ecoState_near(state, node, i, o)]; other >= 0; other = state.next[other]) if (state.kind[other] === o.id && ecoBreed_adult(state, other, o)) return false;
  return true;
}

/** The fewer are left of a kind, the better they hide: each one is out of sight for a while (32 steps), then maybe not. */
function ecoMind_hidden(state: EcoState, slot: number, p: EcoSpecies): boolean {
  const { hide, refuge } = ecoRules_CONFIG.animal;
  const seen = Math.min(100, Math.trunc((state.living[p.id] * 100) / Math.max(1, p.rooted ? Math.max(hide * 2, Math.trunc((p.start * refuge) / 100)) : hide)));
  return seen < 100 && gameRandom_below(10000, state.seed, state.step >> 5, slot * 16 + 5, gameRandom_PURPOSE.ecology) >= seen * seen;
}

/** Hibernating: it hardly uses energy and does not age, and wakes after its time if the place is good again, or when it has little left. */
function ecoMind_sleeps(state: EcoState, slot: number, s: EcoSpecies): boolean {
  const { animal, breed } = ecoRules_CONFIG;
  state.born[slot]++;
  if ((state.step + slot) % animal.slow === 0) state.energy[slot]--;
  const starving = state.energy[slot] * 100 < s.stomach * 10;
  if (!starving && (state.step < state.asleep[slot] || ecoEase_of(state, state.node[slot], s) < breed.hatch)) return true;
  state.asleep[slot] = 0;
  return false;
}

export function ecoMind_act(state: EcoState, slot: number, s: EcoSpecies): void {
  const { animal, mind, pack } = ecoRules_CONFIG;
  if (state.asleep[slot] && ecoMind_sleeps(state, slot, s)) return ecoDeed_act(state, slot, 'hibernate');
  const node = state.node[slot];
  const atSea = ecoIce_atSea(state.place, node, s);
  if (atSea && !state.place.ice.frozen[node]) return ecoMind_swim(state, slot, s);
  const strain = ecoEase_strain(state, node, s);
  const harmed = ecoEase_air(state, node, s) === ecoEase_AIR.harms;
  if (s.folk) ecoFolk_live(state, slot, s);
  state.energy[slot] -= 1 + (strain >> 2) + (harmed ? animal.choke : 0);
  if (state.energy[slot] <= 0) return ecoState_die(state, slot, harmed ? 2 : strain > 3 ? 1 : 0);
  const ease = ecoEase_of(state, node, s);
  const share = Math.trunc((state.energy[slot] * 100) / s.stomach);
  const hungry = state.step >= state.digests[slot] && (share < animal.hungry || (state.fed[slot] < s.units * s.litter && share < 95));
  const seen = ecoMind_look(state, slot, s, share);
  if (!ecoDeed_allowed('hunt', s.level) && seen.preySlot >= 0 && !state.species[state.kind[seen.preySlot]].rooted) seen.prey = seen.preySlot = -1;
  // It sleeps only where it will be good again; from anywhere else it walks on.
  const middle = state.place.mean[node];
  if (s.hibernates && ecoDeed_allowed('hibernate', s.level) && !atSea && share < animal.drowsy && middle > s.warm[0] && middle < s.warm[1] && (ease === 0 || (seen.prey < 0 && seen.rock < 0))) {
    ecoPack_leave(state, slot);
    state.asleep[slot] = state.step + animal.hibernate[0] + ecoState_dice(state, slot, 7, animal.hibernate[1] - animal.hibernate[0] + 1);
    return ecoDeed_act(state, slot, 'hibernate');
  }
  // Together within two rings: a pack. Too far from the one that leads it: alone again.
  if (seen.kin >= 0 && seen.kin < ecoPlace_ring(3)) ecoPack_meet(state, slot, seen.kinSlot, s);
  if (!ecoPack_near(state, slot, ecoPack_lead(state, slot), pack.far)) ecoPack_leave(state, slot);
  const feeds = ecoDeed_allowed('feed', s.level);
  if (feeds && seen.young >= 0 && ecoBreed_adult(state, slot, s)) ecoBreed_feed(state, slot, seen.young, s);
  if (feeds && seen.needy >= 0) ecoBreed_feed(state, slot, seen.needy, s);
  const lead = ecoPack_lead(state, slot);
  // What the pack is after counts as seen.
  const chased = hungry ? ecoPack_prey(state, slot) : -1;
  let best = mind.wander + ecoState_dice(state, slot, 1, 10);
  let act = 'wander' as EcoDeedAct;
  const ecoMind_option = (name: EcoDeedAct, score: number): void => {
    if (score > best && ecoDeed_allowed(name, s.level)) [best, act] = [score, name];
  };
  if (seen.threat >= 0) ecoMind_option('flee', mind.flee);
  if (seen.threat >= 0 && seen.threat < ecoPlace_ring(3) && s.brave && seen.mates >= pack.stand) ecoMind_option('stand', mind.flee + 10);
  if (strain > 0) ecoMind_option('comfort', mind.comfort + strain * 3);
  else if (ease < 50 && !harmed) ecoMind_option('comfort', mind.comfort >> 1);
  if (hungry && (seen.prey >= 0 || seen.rock >= 0)) ecoMind_option('eat', mind.eat + ((100 - share) >> 1));
  else if (chased >= 0) ecoMind_option('join', mind.eat);
  // Its own pack is no crowd.
  let caller = -1;
  if (!atSea && (seen.herd - seen.mates) * s.step <= animal.crowd && ecoBreed_ready(state, slot, s, ease)) {
    if (s.parents === 1 || (seen.partner >= 0 && seen.partner < 7)) ecoMind_option('breed', mind.breed);
    else if (seen.partner >= 0) ecoMind_option('court', mind.breed);
    else {
      caller = ecoBreed_call(state, slot, s);
      if (caller >= 0) ecoMind_option('answer', mind.breed);
    }
  }
  if (atSea && !ecoIce_near(state.place, node)) ecoMind_option('ashore', mind.ashore);
  if (s.care && seen.nest > 6 && !hungry) ecoMind_option('nest', mind.nest);
  if (seen.friend > 6) ecoMind_option('friend', mind.near);
  const liking = Math.trunc((mind.pack * s.gregarity) / 4);
  if (lead !== slot) {
    // Hungry, they search apart, but not out of reach.
    if (hungry ? !ecoPack_near(state, slot, lead, pack.far - 2) : seen.lead < 0 || seen.lead >= ecoPlace_ring(3)) ecoMind_option('pack', liking);
  } else if (s.pack > 1 && seen.kin > 6) ecoMind_option('kin', liking);
  // What is due comes out where it stands, unless there is something to run from or to stand against.
  if (act !== 'flee' && act !== 'stand' && ecoGut_leave(state, slot, s)) return ecoDeed_act(state, slot, 'rest');
  ecoDeed_act(state, slot, act);
  const ecoMind_seen = (k: number): number => state.place.near[(node % state.place.cells) * ecoPlace_NEAR + k];
  if (act === 'flee') ecoMind_walk(state, slot, s, ecoMind_seen(seen.threat), -1);
  else if (act === 'stand') {
    if (seen.threat < 7) ecoHunt_hurt(state, seen.threatSlot, s.id, 1);
    else ecoMind_walk(state, slot, s, ecoMind_seen(seen.threat), 1);
  } else if (act === 'comfort') ecoMind_ease(state, slot, s);
  else if (act === 'ashore') ecoMind_ashore(state, slot, s);
  else if (act === 'eat') {
    const hunts = seen.prey >= 0 && (seen.rock < 0 || seen.prey <= seen.rock);
    const k = hunts ? seen.prey : seen.rock;
    if (hunts && !state.species[state.kind[seen.preySlot]].rooted) ecoPack_chase(state, slot, seen.preySlot);
    if (k > 6) ecoMind_walk(state, slot, s, ecoMind_seen(k), 1);
    else if (hunts) ecoHunt_strike(state, slot, s, seen.preySlot);
    else ecoHunt_pick(state, slot, s, k, seen.rockOf);
  } else if (act === 'join') ecoMind_walk(state, slot, s, state.node[chased] % state.place.cells, 1);
  else if (act === 'breed') ecoBreed_litter(state, slot, s, s.parents === 2 ? seen.partnerSlot : -1);
  else if (act === 'court') ecoMind_walk(state, slot, s, ecoMind_seen(seen.partner), 1);
  else if (act === 'answer') ecoMind_walk(state, slot, s, state.node[caller] % state.place.cells, 1);
  else if (act === 'nest') ecoMind_walk(state, slot, s, ecoMind_seen(seen.nest), 1);
  else if (act === 'friend') ecoMind_walk(state, slot, s, ecoMind_seen(seen.friend), 1);
  else if (act === 'pack') ecoMind_walk(state, slot, s, state.node[lead] % state.place.cells, 1);
  else if (act === 'kin') ecoMind_walk(state, slot, s, ecoMind_seen(seen.kin), 1);
  else {
    // It searches in long straight stretches: the same way for 16 steps, a pack that is not hungry all the same way, another when something is in the way.
    const way = 1 + gameRandom_below(6, state.seed, state.step >> 4, (hungry ? slot : lead) * 16 + 2, gameRandom_PURPOSE.ecology);
    const ahead = ecoState_near(state, node, way, s);
    ecoState_move(state, slot, ahead === node ? ecoState_near(state, node, 1 + ecoState_dice(state, slot, 4, 6), s) : ahead);
  }
}

/** One of the land in open water, as the ice under it melted: it swims for the nearest land, and drowns if that is far. */
function ecoMind_swim(state: EcoState, slot: number, s: EcoSpecies): void {
  ecoDeed_act(state, slot, 'swim');
  state.energy[slot] -= ecoRules_CONFIG.ice.drown;
  if (state.energy[slot] <= 0) return ecoState_die(state, slot, 7);
  ecoMind_ashore(state, slot, s);
}

/** A cell nearer to land. */
function ecoMind_ashore(state: EcoState, slot: number, s: EcoSpecies): void {
  const { shore } = state.place.ice;
  let best = state.node[slot];
  for (let i = 1; i < 7; i++) {
    const at = ecoState_near(state, state.node[slot], i, s);
    if (shore[at] >= 0 && shore[at] < shore[best]) best = at;
  }
  ecoState_move(state, slot, best);
}

/** One cell toward (1) or away from (-1) a cell, however far. */
function ecoMind_walk(state: EcoState, slot: number, s: EcoSpecies, goal: number, way: number): void {
  const { cells, grid } = state.place;
  const node = state.node[slot];
  const p = grid.positions;
  let best = node;
  let bestScore = -Infinity;
  for (let i = 0; i < 7; i++) {
    const at = ecoState_near(state, node, i, s);
    const c = at % cells;
    // Unit directions ÷ 16: the closer, the bigger their product.
    const dot = (p[c * 3] >> 4) * (p[goal * 3] >> 4) + (p[c * 3 + 1] >> 4) * (p[goal * 3 + 1] >> 4) + (p[c * 3 + 2] >> 4) * (p[goal * 3 + 2] >> 4);
    if (dot * way > bestScore) [best, bestScore] = [at, dot * way];
  }
  ecoState_move(state, slot, best);
}

/** To the cell around with the best temperature; where all are the same, straight toward or away from the equator (a migration). */
function ecoMind_ease(state: EcoState, slot: number, s: EcoSpecies): void {
  const { place } = state;
  const { cells, grid } = place;
  const node = state.node[slot];
  const cold = ecoPlace_degrees(place, node, s.wet) * 2 < s.warm[0] + s.warm[1];
  const ecoMind_bad = (at: number): number => (ecoEase_strain(state, at, s) * 100 + 100 - ecoEase_warmth(ecoPlace_degrees(place, at, s.wet), s.warm)) * 2048 + Math.abs(grid.positions[(at % cells) * 3 + 1]) * (cold ? 1 : -1);
  let best = node;
  let bestScore = ecoMind_bad(node);
  for (let i = 1; i < 7; i++) {
    const at = ecoState_near(state, node, i, s);
    const score = ecoMind_bad(at);
    if (score < bestScore) [best, bestScore] = [at, score];
  }
  ecoState_move(state, slot, best);
}
