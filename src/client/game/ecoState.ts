// @file An ecosystem's state: who lives where (a slot per individual, eggs too), what lies on the ground, how many there are of each species, and the matter's bookkeeping: units only move between bodies, ground, airs and seas.
import type { EcoIceWalker } from './ecoIce';
import { ecoIce_atSea, ecoIce_open } from './ecoIce';
import { ecoMatter_COUNT, ecoMatter_SOLIDS, ecoMatter_give, ecoMatter_state } from './ecoMatter';
import type { EcoPackTable } from './ecoPack';
import { ecoPack_leave, ecoPack_table } from './ecoPack';
import type { EcoPlace } from './ecoPlace';
import { ecoPlace_NEAR, ecoPlace_RINGS, ecoPlace_ring } from './ecoPlace';
import { ecoRules_CONFIG } from './ecoRules';
import type { EcoSpecies } from './ecoSpecies';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';

export const ecoState_MOST = 4000;

/** A unit in a gut is one number: the step it is due × this + its ingredient (ecoGut). */
export const ecoState_GUT = 256;

/** What one can die of, in the order they are counted. */
export const ecoState_CAUSES = ['hunger', 'cold or heat', 'bad air', 'old age', 'eaten', 'egg dried up', 'hit by its prey', 'drowned', 'killed from outside'] as const;

export interface EcoStateEvent {
  step: number;
  kind: 'air' | 'sea' | 'extinct';
  /** Zone, or species when extinct. */
  who: number;
  /** The new leader (an ingredient, or none). */
  now: number;
}

export interface EcoState {
  place: EcoPlace;
  species: EcoSpecies[];
  seed: number;
  step: number;
  /** One past the last slot in use. */
  top: number;
  /** By slot: species (-1 = empty), node, belly (units kept so far), energy, birth step, egg (1) or not. */
  kind: Int8Array;
  node: Int16Array;
  fed: Uint8Array;
  energy: Int16Array;
  born: Int32Array;
  egg: Uint8Array;
  /** Step until which it hibernates, 0 = awake. */
  asleep: Int32Array;
  /** Step until which it digests its last meal. */
  digests: Int32Array;
  /** What it ate and cannot use, still in it (ecoGut). */
  gut: number[][];
  /** What each individual thinks of each species, −7 … 7 (slot × species count); in a pack, the pack's counts (ecoPack_opinion). */
  opinion: Int8Array;
  packs: EcoPackTable;
  /** Individuals on a node: the first slot, and the next one by slot (-1 = none). */
  first: Int16Array;
  next: Int16Array;
  free: number[];
  /** By slot: how its limits of cold and heat differ from its species' (a code of ecoVariant, 0 = not at all); and the copies of species with such limits. */
  gene: Uint8Array;
  variants: Map<number, EcoSpecies>;
  /** Units of each material lying on each node. */
  ground: Uint8Array;
  /** Out of their eggs, and in them, by species. */
  living: Int32Array;
  eggs: Int32Array;
  /** By species: the last one that called for a partner, and when. */
  caller: Int16Array;
  called: Int32Array;
  /** By species: the last one that ate one of them (-1 = nobody yet). */
  eater: Int32Array;
  /** Children so far, by species. */
  births: Int32Array;
  /** Deaths so far: species × causes (ecoState_CAUSES). */
  deaths: Int32Array;
  events: EcoStateEvent[];
  /** Units that left the ecosystem, or came into it, by the hand of someone who is not in it (ecoActs): out − in. */
  gone: number;
  /** By slot: a number of its own (never used twice), so whoever follows one knows when it is another. */
  serial: Int32Array;
  made: number;
  /** By slot, what it did in the last step (ecoDeed): act, what came of it (bits), node it was busy with (-1 = none). Only to be shown. */
  act: Uint8Array;
  done: Uint8Array;
  aim: Int16Array;
  /** By slot: what the last one there to die died of (ecoState_CAUSES). Only to be shown. */
  fell: Uint8Array;
  /** Added to the steps' ticks for the sky: a past ends where the game's sky begins. */
  sky: number;
  /** Units that found no room (nobody left to live, ground full): should stay 0. */
  lost: number;
}

/** A repeatable whole number in [0, n) for a slot at this step; `salt` keeps choices apart. */
export function ecoState_dice(state: EcoState, slot: number, salt: number, n: number): number {
  return gameRandom_below(n, state.seed, state.step, slot * 16 + salt, gameRandom_PURPOSE.ecology);
}

/** A place with its species and nobody in it. */
export function ecoState_blank(place: EcoPlace, species: EcoSpecies[]): EcoState {
  const nodes = place.zone.length;
  return {
    place, species, seed: place.system.seed * 31 + place.index, step: 0, top: 0, kind: new Int8Array(ecoState_MOST).fill(-1), node: new Int16Array(ecoState_MOST), fed: new Uint8Array(ecoState_MOST),
    energy: new Int16Array(ecoState_MOST), born: new Int32Array(ecoState_MOST), egg: new Uint8Array(ecoState_MOST), asleep: new Int32Array(ecoState_MOST), digests: new Int32Array(ecoState_MOST), gut: Array.from({ length: ecoState_MOST }, () => []), opinion: new Int8Array(ecoState_MOST * species.length), packs: ecoPack_table(ecoState_MOST, species.length), first: new Int16Array(nodes).fill(-1),
    next: new Int16Array(ecoState_MOST).fill(-1), free: [], gene: new Uint8Array(ecoState_MOST), variants: new Map(), ground: new Uint8Array(nodes * ecoMatter_SOLIDS), living: new Int32Array(species.length), eggs: new Int32Array(species.length), caller: new Int16Array(species.length).fill(-1), called: new Int32Array(species.length), births: new Int32Array(species.length), eater: new Int32Array(species.length).fill(-1), deaths: new Int32Array(species.length * ecoState_CAUSES.length), events: [], lost: 0,
    gone: 0, serial: new Int32Array(ecoState_MOST), made: 0, sky: 0, act: new Uint8Array(ecoState_MOST), done: new Uint8Array(ecoState_MOST), aim: new Int16Array(ecoState_MOST).fill(-1), fell: new Uint8Array(ecoState_MOST),
  };
}

export function ecoState_make(place: EcoPlace, species: EcoSpecies[]): EcoState {
  const state = ecoState_blank(place, species);
  const nodes = place.zone.length;
  let salt = 0;
  const ecoState_below = (n: number): number => gameRandom_below(n, state.seed, 0x7000, ++salt, gameRandom_PURPOSE.ecology);
  for (const s of species) {
    const homes: number[] = [];
    for (let node = 0; node < nodes; node++) if (place.part[node] === s.part) homes.push(node);
    const mild = homes.filter((node) => place.mean[node] >= s.warm[0] && place.mean[node] <= s.warm[1]);
    const from = mild.length ? mild : homes;
    // Gregarious kinds start in packs: one place for several.
    const pack = s.pack;
    let at = 0;
    for (let i = 0; i < s.start; i++) {
      if (i % pack === 0) at = from[ecoState_below(from.length)];
      let node = at;
      for (let tries = 0; tries < (s.rooted ? 40 : 1) && (s.rooted ? ecoState_crowded(state, node) : i % pack > 0); tries++) node = s.rooted ? from[ecoState_below(from.length)] : ecoState_near(state, at, ecoState_below(7), s);
      if (s.rooted && ecoState_crowded(state, node)) continue; // no room left: fewer of them
      const slot = ecoState_add(state, s.id, node, false);
      if (slot < 0) break;
      // All ages, some with a meal in them.
      state.born[slot] = -ecoState_below(Math.max(1, s.life >> 1));
    }
    // Loose rocks of what it eats, so nobody starts with nothing.
    if (!s.rooted) continue;
    for (let i = 0; i < ecoMatter_SOLIDS; i++) if (s.diet[i] || species.some((o) => o.web === s.web && o.diet[i])) for (let k = 0; k < ecoRules_CONFIG.start.rocks; k++) ecoState_drop(state, homes[ecoState_below(homes.length)], i, s);
  }
  return state;
}

/** The i-th cell around a node if the species can go there, else the node itself. */
export function ecoState_near(state: EcoState, node: number, i: number, s: EcoIceWalker): number {
  const { cells, near } = state.place;
  const layer = node >= cells ? cells : 0;
  const cell = near[(node - layer) * (near.length / cells) + i];
  const other = cell + layer;
  return cell >= 0 && ecoIce_open(state.place, node, other, s) ? other : node;
}

/** Whether something rooted already stands on a node. */
export function ecoState_rootedAt(state: EcoState, node: number): boolean {
  for (let slot = state.first[node]; slot >= 0; slot = state.next[slot]) if (state.species[state.kind[slot]].rooted) return true;
  return false;
}

/**
 * Whether a node is too near a grown rooted one (of any species, on land or in the sea) for another to stand there:
 * `rooted.gap` cells stay free between two. From 1 on nothing takes root in a narrow way through either
 * (EcoPlace.narrow), so rooted life never closes a ring nobody could walk out of, nor beside the game's trees and rocks.
 */
export function ecoState_crowded(state: EcoState, node: number): boolean {
  const { cells, near, narrow, taken } = state.place;
  const { gap } = ecoRules_CONFIG.rooted;
  if (gap > 0 && (narrow[node] || taken[node])) return true;
  const layer = node >= cells ? cells : 0;
  const from = (node - layer) * ecoPlace_NEAR;
  const count = ecoPlace_ring(Math.min(ecoPlace_RINGS, gap) + 1);
  for (let k = 0; k < count; k++) {
    if (near[from + k] < 0) continue;
    for (let slot = state.first[near[from + k] + layer]; slot >= 0; slot = state.next[slot]) if (!state.egg[slot] && state.species[state.kind[slot]].rooted) return true;
  }
  return false;
}

/** A new individual (an egg or not); its slot, or -1 when the world is full. */
export function ecoState_add(state: EcoState, species: number, node: number, egg: boolean): number {
  const slot = state.free.pop() ?? (state.top < ecoState_MOST ? state.top++ : -1);
  if (slot < 0) return -1;
  const s = state.species[species];
  state.kind[slot] = species;
  state.serial[slot] = ++state.made;
  state.node[slot] = node;
  state.fed[slot] = 0;
  state.gene[slot] = 0;
  state.energy[slot] = s.stomach;
  state.born[slot] = state.step;
  state.egg[slot] = egg ? 1 : 0;
  state.asleep[slot] = 0;
  state.digests[slot] = 0;
  state.gut[slot] = [];
  state.act[slot] = state.done[slot] = 0;
  state.opinion.fill(0, slot * state.species.length, (slot + 1) * state.species.length);
  state.next[slot] = state.first[node];
  state.first[node] = slot;
  if (egg) state.eggs[species]++;
  else state.living[species]++;
  return slot;
}

function ecoState_unlink(state: EcoState, slot: number): void {
  const node = state.node[slot];
  if (state.first[node] === slot) state.first[node] = state.next[slot];
  else for (let at = state.first[node]; at >= 0; at = state.next[at]) if (state.next[at] === slot) {
    state.next[at] = state.next[slot];
    break;
  }
}

export function ecoState_move(state: EcoState, slot: number, node: number): void {
  if (node === state.node[slot]) return;
  ecoState_unlink(state, slot);
  state.node[slot] = node;
  state.next[slot] = state.first[node];
  state.first[node] = slot;
}

/** Takes an individual out, with its matter: whoever calls has already decided where its units go (ecoState_units). */
export function ecoState_remove(state: EcoState, slot: number, cause: number): void {
  const species = state.kind[slot];
  ecoPack_leave(state, slot);
  state.fell[slot] = cause;
  state.deaths[species * ecoState_CAUSES.length + cause]++;
  ecoState_unlink(state, slot);
  if (state.egg[slot]) state.eggs[species]--;
  else state.living[species]--;
  state.kind[slot] = -1;
  state.free.push(slot);
  if (state.living[species] + state.eggs[species] === 0) state.events.push({ step: state.step, kind: 'extinct', who: species, now: 0 });
}

/** The ingredient of a body's u-th unit: what is in its belly is already turning into the next child's body. */
export function ecoState_unit(s: EcoSpecies, u: number): number {
  let left = u % s.units;
  for (let i = 0; i < ecoMatter_COUNT; i++) {
    left -= s.body[i];
    if (left < 0) return i;
  }
  return 0;
}

/** A unit one sets free on a node: a solid lies there, a gas or a liquid goes to the place's scores. */
export function ecoState_drop(state: EcoState, node: number, ingredient: number, by: EcoIceWalker): void {
  const zone = state.place.zones[state.place.zone[node]];
  const what = ecoMatter_state(ingredient);
  if (what === 'gas') ecoMatter_give(zone.air, ingredient);
  else if (what === 'liquid') ecoMatter_give(zone.sea, ingredient);
  else ecoState_lay(state, ecoIce_atSea(state.place, node, by) ? ecoState_ashore(state, node) : node, ingredient);
}

/** Where what is left on the ice, or in the water, by one of the land ends: washed up on the nearest land, or too far from any, on the sea floor. */
function ecoState_ashore(state: EcoState, node: number): number {
  const { near, cells, ice } = state.place;
  const seen = near.length / cells;
  for (let k = 1; k < seen; k++) if (near[node * seen + k] >= 0 && ice.shore[near[node * seen + k]] === 0) return near[node * seen + k];
  return node;
}

/** One solid unit on a node, or beside it when the pile is full. */
function ecoState_lay(state: EcoState, node: number, material: number): void {
  // As a root would reach: within the patch.
  const s: EcoIceWalker = { part: state.place.part[node], wet: state.place.wet[node], rooted: true };
  for (let i = 0; i < 37; i++) {
    const at = i === 0 ? node : ecoState_near(state, node, i, s);
    if (state.ground[at * ecoMatter_SOLIDS + material] >= 250) continue;
    state.ground[at * ecoMatter_SOLIDS + material]++;
    return;
  }
  state.lost++;
}

/** It dies where it stands: its body, its belly and its gut come apart. */
export function ecoState_die(state: EcoState, slot: number, cause: number): void {
  const s = state.species[state.kind[slot]];
  const node = state.node[slot];
  const units = s.units + state.fed[slot];
  const gut = state.gut[slot];
  ecoState_remove(state, slot, cause);
  for (let u = 0; u < units; u++) ecoState_drop(state, node, ecoState_unit(s, u), s);
  for (const unit of gut) ecoState_drop(state, node, unit % ecoState_GUT, s);
}

/** All matter there is, in units (bodies, bellies, ground; airs and seas without their own gas): for checking. */
export function ecoState_matter(state: EcoState): number {
  let sum = 0;
  for (let slot = 0; slot < state.top; slot++) if (state.kind[slot] >= 0) sum += state.species[state.kind[slot]].units + state.fed[slot] + state.gut[slot].length;
  for (const n of state.ground) sum += n;
  for (const zone of state.place.zones) sum += zone.air.sum + zone.sea.sum;
  return sum + state.lost + state.gone;
}
