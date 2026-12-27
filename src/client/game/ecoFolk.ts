// @file Societies in an ecosystem (decision 0087): a native people is one of its own top hunters; whoever came from outside (settlers, foreign aliens, astronauts, robots) is a species added when it arrives. They eat, breed, starve, choke, age and are eaten by the same rules as everyone; what they know and build only changes their numbers: a better hunt, clothes, fields, domes.
import { ecoBreed_adult } from './ecoBreed';
import { ecoDeed_DONE, ecoDeed_allowed, ecoDeed_done } from './ecoDeed';
import { ecoEase_AIR, ecoEase_air } from './ecoEase';
import { ecoGut_passes } from './ecoGut';
import { ecoMatter_COUNT, ecoMatter_SOLIDS, ecoMatter_of } from './ecoMatter';
import type { EcoRulesRange } from './ecoRules';
import { ecoRules_CONFIG } from './ecoRules';
import type { EcoSpecies } from './ecoSpecies';
import { ecoSpecies_eats } from './ecoSpecies';
import type { EcoState } from './ecoState';
import { ecoState_CAUSES, ecoState_add, ecoState_near } from './ecoState';
import { gameMaterials_id } from './gameMaterials';
import { gameRandom_PURPOSE, gameRandom_below, gameRandom_range } from './gameRandom';
import type { WorldBodyGameAir } from './worldBodyGame';

/** What changes in the life of a society, by what it knows and has. */
export interface EcoFolkTraits {
  /** 0 myths, 1 early science, 2 computation. */
  tech: number;
  /** Domes or caves of its own: no air harms it, no weather either. */
  shelter: number;
  /** The animals take it for one of theirs. */
  tame: number;
}

export interface EcoFolk extends EcoFolkTraits {
  /** Which society of the history (gamePastFolk). */
  key: number;
  kind: 'native' | 'alien' | 'human' | 'robot';
  /** What it breathes. */
  air: WorldBodyGameAir;
}

/** The species a society is, -1 = none here. */
export function ecoFolk_find(state: EcoState, key: number): number {
  return state.species.findIndex((s) => s.folk?.key === key);
}

/** The web top a people can grow out of: of the dry surface, the most numerous one. */
export function ecoFolk_top(state: EcoState): number {
  let best = -1;
  for (const s of state.species) {
    if (s.rooted || s.folk || s.wet || !ecoFolk_surface(state, s.part) || state.species.some((o) => o.web === s.web && o.step > s.step)) continue;
    if (state.living[s.id] > (best < 0 ? 0 : state.living[best])) best = s.id;
  }
  return best;
}

function ecoFolk_surface(state: EcoState, part: number): boolean {
  const { place } = state;
  for (let node = 0; node < place.cells; node++) if (place.part[node] === part) return true;
  return false;
}

/** A species of the ecosystem turns out to be a people. */
export function ecoFolk_wake(state: EcoState, id: number, folk: EcoFolk): void {
  // Its own copies: the species of a place are shared by all who ask for them.
  const bare = state.species[id];
  state.species = state.species.map((s) => ({ ...s }));
  state.species[id] = { ...bare, folk, level: 3, bare };
  ecoFolk_dress(state, id);
}

/** What it knows or has became other: its numbers follow. */
export function ecoFolk_change(state: EcoState, id: number, traits: EcoFolkTraits): void {
  const s = state.species[id];
  state.species[id] = { ...s, folk: { ...s.folk!, ...traits } };
  ecoFolk_dress(state, id);
}

function ecoFolk_dress(state: EcoState, id: number): void {
  const s = state.species[id];
  const { bare } = s;
  const folk = s.folk!;
  const { folk: T } = ecoRules_CONFIG;
  const wider = T.clothes[folk.tech] + (folk.shelter ? T.dome : 0);
  s.warm = [bare!.warm[0] - wider, bare!.warm[1] + wider];
  s.airs = folk.shelter || folk.kind === 'robot' ? bare!.airs.map((a) => (a === ecoEase_AIR.harms ? ecoEase_AIR.borne : a)) : bare!.airs;
  state.species.forEach((o) => {
    o.eats = Uint8Array.from(state.species, (prey) => (ecoFolk_eats(o, prey) ? 1 : 0));
  });
}

/** Societies do not eat each other, and who is taken for one of theirs is left alone. */
function ecoFolk_eats(s: EcoSpecies, prey: EcoSpecies): boolean {
  if (prey.folk && (s.folk || prey.folk.tame)) return false;
  return s.folk?.kind !== 'robot' && ecoSpecies_eats(s, prey);
}

/** The biggest stretch of dry ground under the sky; without any, the biggest place there is. */
function ecoFolk_home(state: EcoState): number {
  const { place } = state;
  const sizes = new Map<number, number>();
  for (let node = 0; node < place.zone.length; node++) {
    if (place.part[node] < 0) continue;
    const dry = !place.wet[node] && node < place.cells;
    sizes.set(place.part[node], (sizes.get(place.part[node]) ?? 0) + (dry ? 100000 : 1));
  }
  let best = -1;
  for (const [part, size] of sizes) if (best < 0 || size > sizes.get(best)!) best = part;
  return best;
}

/** A society from outside, as a species of its own here; -1 = there is nowhere to stand. */
export function ecoFolk_guest(state: EcoState, folk: EcoFolk): number {
  const { place, species } = state;
  const { folk: T } = ecoRules_CONFIG;
  const part = ecoFolk_home(state);
  if (part < 0) return -1;
  const node = place.part.indexOf(part);
  const id = species.length;
  let counter = 0;
  const ecoFolk_roll = ([least, most]: EcoRulesRange): number => gameRandom_range(least, most, place.system.seed, place.index * 4096 + folk.key, ++counter, gameRandom_PURPOSE.ecologyFolk);
  // Made of what the animals of the place are made of: whoever hunts those can eat them. Robots are iron.
  const game = species.find((s) => s.part === part && !s.rooted && !s.folk);
  const flesh = game ? game.body.indexOf(Math.max(...game.body.slice(0, ecoMatter_SOLIDS))) : gameMaterials_id('carbon');
  const numbers = T[folk.kind === 'native' ? 'alien' : folk.kind];
  const body = new Array<number>(ecoMatter_COUNT).fill(0);
  body[folk.kind === 'robot' ? gameMaterials_id('iron') : flesh] = numbers.units;
  // They eat whatever grows or runs there.
  const diet = new Uint8Array(ecoMatter_COUNT);
  if (folk.kind !== 'robot') for (const s of species) if (!s.folk) for (let i = 0; i < ecoMatter_SOLIDS; i++) if (s.body[i]) diet[i] = 1;
  const warmth = folk.kind === 'human' ? T.human.middle : place.mean[node];
  const airs = new Uint8Array(ecoMatter_COUNT + 1);
  airs[ecoMatter_of(folk.air)] = ecoEase_AIR.good;
  const guest: EcoSpecies = {
    id, rooted: false, web: -1, step: 3, twin: -1, level: 3, body, units: numbers.units, diet, solids: [], digest: T.digest, passes: 0, eats: new Uint8Array(0), zone: place.zone[node], wet: place.wet[node], part,
    realm: place.wet[node] || node >= place.cells ? part : 10000 + place.ice.realm[node], warm: [warmth - T.bears, warmth + T.bears], pace: 100, airs, stomach: numbers.stomach, life: ecoFolk_roll(numbers.life), gregarity: 6, pack: 6, brave: true,
    means: 'live birth', parents: 2, litter: 1, care: true, hibernates: false, sleep: 0, start: 0, seed: ecoFolk_roll([1, 999999]), folk, bare: null,
  };
  for (let i = 0; i < ecoMatter_SOLIDS; i++) if (diet[i]) guest.solids.push(i);
  guest.passes = ecoGut_passes(guest.seed);
  guest.bare = { ...guest };
  ecoFolk_room(state, guest);
  ecoFolk_dress(state, id);
  return id;
}

/** Every table by species gets a place for one more. */
function ecoFolk_room(state: EcoState, guest: EcoSpecies): void {
  const n = state.species.length;
  state.species = [...state.species.map((s) => ({ ...s })), guest];
  const ecoFolk_wider = (table: Int8Array): Int8Array => {
    const rows = table.length / Math.max(1, n);
    const next = new Int8Array(rows * (n + 1));
    for (let row = 0; row < rows; row++) next.set(table.subarray(row * n, (row + 1) * n), row * (n + 1));
    return next;
  };
  state.opinion = n ? ecoFolk_wider(state.opinion) : new Int8Array(state.kind.length);
  state.packs.opinion = n ? ecoFolk_wider(state.packs.opinion) : new Int8Array(state.packs.count.length);
  const ecoFolk_longer = (list: Int32Array, more: number): Int32Array => {
    const next = new Int32Array(list.length + more);
    next.set(list);
    return next;
  };
  state.living = ecoFolk_longer(state.living, 1);
  state.eggs = ecoFolk_longer(state.eggs, 1);
  state.called = ecoFolk_longer(state.called, 1);
  state.births = ecoFolk_longer(state.births, 1);
  state.eater = ecoFolk_longer(state.eater, 1);
  state.eater[n] = -1;
  state.deaths = ecoFolk_longer(state.deaths, ecoState_CAUSES.length);
  state.caller = Int16Array.from([...state.caller, -1]);
}

/** `count` of a society come, all to one place where the weather suits them best; `lived` = how long the oldest have lived already, in steps. */
export function ecoFolk_arrive(state: EcoState, id: number, count: number, lived = 0): void {
  const { place } = state;
  const s = state.species[id];
  const ecoFolk_dice = (salt: number, n: number): number => gameRandom_below(n, state.seed + s.folk!.key, state.step, salt, gameRandom_PURPOSE.ecologyFolk);
  const middle = (s.warm[0] + s.warm[1]) >> 1;
  let at = -1;
  // Beside their own, or the best of a few landing places.
  for (let slot = 0; slot < state.top && at < 0; slot++) if (state.kind[slot] === id) at = state.node[slot];
  if (at < 0) {
    const nodes: number[] = [];
    for (let node = 0; node < place.part.length; node++) if (place.part[node] === s.part) nodes.push(node);
    for (let t = 0; t < 8; t++) {
      const node = nodes[ecoFolk_dice(t, nodes.length)];
      if (at < 0 || Math.abs(place.mean[node] - middle) < Math.abs(place.mean[at] - middle)) at = node;
    }
  }
  for (let i = 0; i < count; i++) {
    const slot = ecoState_add(state, id, ecoState_near(state, at, ecoFolk_dice(100 + i, 19), s), false);
    if (slot < 0) return;
    state.gone -= s.units;
    state.born[slot] = state.step - Math.min(Math.trunc(s.life / 2), Math.trunc(s.life / 6) + (lived ? ecoFolk_dice(200 + i, lived + 1) : 0));
  }
}

/** Each step of one of a society: fields feed it up to a share of its hunger, domes with machines also make room for children, a robot needs nothing. */
export function ecoFolk_live(state: EcoState, slot: number, s: EcoSpecies): void {
  const { folk: T } = ecoRules_CONFIG;
  const { kind, tech, shelter } = s.folk!;
  if (kind === 'robot') {
    state.energy[slot] = s.stomach;
    return;
  }
  // Nothing grows for who cannot breathe, nor for who has nobody to work with.
  if (tech === 0 || (kind === 'human' && !shelter) || ecoEase_air(state, state.node[slot], s) === ecoEase_AIR.harms) return;
  if (state.energy[slot] * 100 < s.stomach * T.fields[tech]) {
    state.energy[slot] += 2;
    if (ecoDeed_allowed('tools', s.level)) ecoDeed_done(state, slot, ecoDeed_DONE.worked);
  }
  if (tech < 2 || state.living[s.id] >= T.domeMost || (state.step + slot) % T.domeEvery !== 0 || state.fed[slot] >= s.units * s.litter || !ecoBreed_adult(state, slot, s)) return;
  // What the machines dig out of the depths.
  state.fed[slot]++;
  state.gone--;
}
