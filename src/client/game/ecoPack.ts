// @file Packs of an ecosystem's animals (LIFE.md §13): those of a kind that meet form one, up to the size their kind likes; from level 2 on a pack has one opinion of each species, and what happens to one member reaches all at once. A pack also shares its prey and its leader's way. Hungry members spread out to search and gather where one finds something. Whoever strays too far leaves with a copy of what the pack thinks.
import type { EcoSpecies } from './ecoSpecies';
import type { EcoState } from './ecoState';
import { hexGrid_SCALE } from './hexGrid';

export interface EcoPackTable {
  /** Pack of each individual, -1 = alone. */
  of: Int16Array;
  /** By pack: members, the one the others keep to (-1 = the next member that moves), the prey they are after and since when. */
  count: Int16Array;
  lead: Int16Array;
  prey: Int16Array;
  preyStep: Int32Array;
  /** Pack × species count, −7 … 7. */
  opinion: Int8Array;
  top: number;
  free: number[];
}

export function ecoPack_table(slots: number, species: number): EcoPackTable {
  const most = slots >> 1;
  return { of: new Int16Array(slots).fill(-1), count: new Int16Array(most), lead: new Int16Array(most).fill(-1), prey: new Int16Array(most).fill(-1), preyStep: new Int32Array(most), opinion: new Int8Array(most * species), top: 0, free: [] };
}

/** Two opinions become one: neutral takes the other's, same sign the stronger, opposite signs the middle. */
export function ecoPack_merged(a: number, b: number): number {
  if (a === 0 || b === 0 || a > 0 === b > 0) return Math.abs(a) > Math.abs(b) ? a : b;
  return Math.trunc((a + b) / 2);
}

/** Whether a pack of this kind thinks as one. */
function ecoPack_shares(s: EcoSpecies): boolean {
  return s.level >= 2;
}

/** What an individual thinks of a species: its pack's opinion, if it has one. */
export function ecoPack_opinion(state: EcoState, slot: number, about: number): number {
  const n = state.species.length;
  const pack = state.packs.of[slot];
  return pack >= 0 && ecoPack_shares(state.species[state.kind[slot]]) ? state.packs.opinion[pack * n + about] : state.opinion[slot * n + about];
}

/** Something happened to an individual (or before its eyes): it thinks better or worse of a species, and so does its pack. */
export function ecoPack_judge(state: EcoState, slot: number, about: number, change: number): void {
  const n = state.species.length;
  const pack = state.packs.of[slot];
  const [list, at] = pack >= 0 && ecoPack_shares(state.species[state.kind[slot]]) ? [state.packs.opinion, pack * n + about] : [state.opinion, slot * n + about];
  list[at] = Math.max(-7, Math.min(7, list[at] + change));
}

function ecoPack_enter(state: EcoState, slot: number, pack: number): void {
  const { packs, opinion } = state;
  const n = state.species.length;
  packs.of[slot] = pack;
  packs.count[pack]++;
  if (ecoPack_shares(state.species[state.kind[slot]])) for (let i = 0; i < n; i++) packs.opinion[pack * n + i] = ecoPack_merged(packs.opinion[pack * n + i], opinion[slot * n + i]);
}

/** Out of its pack (lost, dead, or off to a bigger one), taking along what the pack thinks. */
export function ecoPack_leave(state: EcoState, slot: number): void {
  const { packs, opinion } = state;
  const n = state.species.length;
  const pack = packs.of[slot];
  if (pack < 0) return;
  if (ecoPack_shares(state.species[state.kind[slot]])) for (let i = 0; i < n; i++) opinion[slot * n + i] = packs.opinion[pack * n + i];
  packs.of[slot] = -1;
  if (packs.lead[pack] === slot) packs.lead[pack] = -1;
  if (--packs.count[pack] === 0) packs.free.push(pack);
}

/** Two of a kind are close: they form a pack, or the one alone (or of the smaller pack) joins, while there is room. */
export function ecoPack_meet(state: EcoState, slot: number, other: number, s: EcoSpecies): void {
  const { packs } = state;
  if (s.pack < 2) return;
  const mine = packs.of[slot];
  const theirs = packs.of[other];
  if (mine >= 0 && mine === theirs) return;
  if (mine < 0 && theirs < 0) {
    const pack = packs.free.pop() ?? (packs.top < packs.count.length ? packs.top++ : -1);
    if (pack < 0) return;
    const n = state.species.length;
    packs.count[pack] = 0;
    packs.lead[pack] = slot;
    packs.prey[pack] = -1;
    packs.opinion.fill(0, pack * n, (pack + 1) * n);
    ecoPack_enter(state, slot, pack);
    ecoPack_enter(state, other, pack);
  } else if (theirs >= 0 && packs.count[theirs] < s.pack && (mine < 0 || packs.count[mine] < packs.count[theirs])) {
    ecoPack_leave(state, slot);
    ecoPack_enter(state, slot, theirs);
  } else if (theirs < 0 && packs.count[mine] < s.pack) ecoPack_enter(state, other, mine);
}

/** The one a member keeps to; itself when it leads or is alone. */
export function ecoPack_lead(state: EcoState, slot: number): number {
  const { packs } = state;
  const pack = packs.of[slot];
  if (pack < 0) return slot;
  if (packs.lead[pack] < 0) packs.lead[pack] = slot;
  return packs.lead[pack];
}

/** Whether two are within some rings of each other, near enough (a cell takes 4π ÷ cells of the unit ball). */
export function ecoPack_near(state: EcoState, a: number, b: number, rings: number): boolean {
  const { cells, grid } = state.place;
  const [i, j] = [(state.node[a] % cells) * 3, (state.node[b] % cells) * 3];
  let far = 0;
  for (let k = 0; k < 3; k++) far += (grid.positions[i + k] - grid.positions[j + k]) ** 2;
  return far * cells * 10 <= rings * rings * hexGrid_SCALE * hexGrid_SCALE * 145;
}

/** Tells the pack what it is after. */
export function ecoPack_chase(state: EcoState, slot: number, prey: number): void {
  const pack = state.packs.of[slot];
  if (pack < 0) return;
  state.packs.prey[pack] = prey;
  state.packs.preyStep[pack] = state.step;
}

/** The prey the pack is after, if someone saw it in the last steps; -1 = none. */
export function ecoPack_prey(state: EcoState, slot: number): number {
  const { packs } = state;
  const pack = packs.of[slot];
  if (pack < 0 || packs.prey[pack] < 0 || state.step - packs.preyStep[pack] > 4) return -1;
  const prey = packs.prey[pack];
  return state.kind[prey] >= 0 && !state.asleep[prey] && state.born[prey] < packs.preyStep[pack] ? prey : -1;
}
