// @file A whole run of an ecosystem, from a seed and a body to its last minute: simulated in slices (so a page can draw meanwhile), with a frame kept every few steps (who is where, how many, airs and seas), and a verdict at the end. Same seed, same run.
import { ecoEase_of } from './ecoEase';
import { ecoMatter_COUNT, ecoMatter_points } from './ecoMatter';
import type { EcoPlace } from './ecoPlace';
import { ecoPlace_make } from './ecoPlace';
import { ecoRules_CONFIG } from './ecoRules';
import type { EcoSpecies } from './ecoSpecies';
import { ecoSpecies_make } from './ecoSpecies';
import type { EcoState } from './ecoState';
import { ecoState_make } from './ecoState';
import { ecoStep_run } from './ecoStep';
import { ecoVariant_of } from './ecoVariant';
import type { WorldSystem } from './worldSystem';

export interface EcoRunFrame {
  step: number;
  /** −100 … 100: + is the north's summer. */
  season: number;
  /** By species: living, in eggs, and their mean latitude (‰, + = north). */
  living: number[];
  eggs: number[];
  latitude: number[];
  /** By species: how well the living are where they stand (0 … 100: temperature and air, ecoEase), and how many of them are in a pack. */
  ease: number[];
  packed: number[];
  /** Mean surface temperature of the northern and the southern half (what lives there feels). */
  warm: [number, number];
  /** Share of the sea that is frozen (%), and by species how many of the land are out on the ice or on another land. */
  ice: number;
  away: number[];
  /** Points of every ingredient (and none) in each zone's air and sea, and who leads. */
  airs: { points: number[]; lead: number }[];
  seas: { points: number[]; lead: number }[];
  /** Everyone up and about: species and node, by slot order (eggs and those that hibernate left out), and by species how many hibernate. */
  asleep: number[];
  who: Uint8Array;
  where: Int16Array;
  /** The pack of each of them, -1 = alone. */
  pack: Int16Array;
}

/** balanced = all are alive; losses = some died out; takeover = one is left; collapse = none. */
export type EcoRunVerdict = 'balanced' | 'losses' | 'takeover' | 'collapse';

export interface EcoRun {
  state: EcoState;
  species: EcoSpecies[];
  frames: EcoRunFrame[];
  steps: number;
  /** Steps between frames. */
  every: number;
}

/** A new run; null for a sun, or where no web fits. */
export function ecoRun_start(system: WorldSystem, body: number, variant = 0): EcoRun | null {
  const place = ecoPlace_make(system, body);
  const species = place ? ecoSpecies_make(place, variant) : [];
  if (!place || !species.length) return null;
  const { time } = ecoRules_CONFIG;
  const steps = Math.trunc((time.minutes * 1200) / time.stepTicks);
  const run: EcoRun = { state: ecoState_make(place, species), species, frames: [], steps, every: Math.max(1, Math.trunc(steps / time.frames)) };
  run.frames.push(ecoRun_frame(run.state));
  return run;
}

/** Up to `count` steps more. True when the run is over. */
export function ecoRun_go(run: EcoRun, count: number): boolean {
  for (let i = 0; i < count && run.state.step < run.steps; i++) {
    ecoStep_run(run.state);
    if (run.state.step % run.every === 0) run.frames.push(ecoRun_frame(run.state));
  }
  return run.state.step >= run.steps;
}

function ecoRun_frame(state: EcoState): EcoRunFrame {
  const { place, species } = state;
  const latitude = species.map(() => 0);
  const ease = species.map(() => 0);
  const packed = species.map(() => 0);
  const asleep = species.map(() => 0);
  const away = species.map(() => 0);
  let count = 0;
  for (let slot = 0; slot < state.top; slot++) if (state.kind[slot] >= 0 && !state.egg[slot]) {
    if (state.asleep[slot]) asleep[state.kind[slot]]++;
    else count++;
  }
  const who = new Uint8Array(count);
  const where = new Int16Array(count);
  const pack = new Int16Array(count);
  let n = 0;
  for (let slot = 0; slot < state.top; slot++) {
    const kind = state.kind[slot];
    if (kind < 0 || state.egg[slot] || state.asleep[slot]) continue;
    who[n] = kind;
    pack[n] = state.packs.of[slot];
    where[n++] = state.node[slot];
    if (place.part[state.node[slot]] !== species[kind].part) away[kind]++;
    ease[kind] += ecoEase_of(state, state.node[slot], ecoVariant_of(state, slot));
    if (state.packs.of[slot] >= 0) packed[kind]++;
    latitude[kind] += place.grid.positions[(state.node[slot] % place.cells) * 3 + 1] >> 6;
  }
  const ecoRun_score = (kind: 'air' | 'sea') => place.zones.map((z) => ({ points: Array.from({ length: ecoMatter_COUNT + 1 }, (_, i) => ecoMatter_points(z[kind], i)), lead: z[kind].lead }));
  return { step: state.step, season: place.season, living: [...state.living], eggs: [...state.eggs], latitude: latitude.map((sum, i) => Math.trunc((sum * 1000) / 1024 / Math.max(1, state.living[i] - asleep[i]))), ease: ease.map((sum, i) => Math.trunc(sum / Math.max(1, state.living[i] - asleep[i]))), packed, asleep, warm: ecoRun_halves(place), ice: place.ice.percent, away, airs: ecoRun_score('air'), seas: ecoRun_score('sea'), who, where, pack };
}

/** The surface's mean temperature now, north and south (every fourth cell is enough). */
function ecoRun_halves(place: EcoPlace): [number, number] {
  const sum = [0, 0];
  const count = [0, 0];
  for (let c = 0; c < place.cells; c += 4) {
    if (place.zone[c] !== 0) continue;
    const half = place.grid.positions[c * 3 + 1] >= 0 ? 0 : 1;
    sum[half] += place.over[c];
    count[half]++;
  }
  return [Math.trunc(sum[0] / Math.max(1, count[0])), Math.trunc(sum[1] / Math.max(1, count[1]))];
}

export function ecoRun_verdict(run: EcoRun): EcoRunVerdict {
  const last = run.frames[run.frames.length - 1];
  const alive = run.species.filter((s) => last.living[s.id] + last.eggs[s.id] > 0).length;
  return alive === 0 ? 'collapse' : alive === run.species.length ? 'balanced' : alive === 1 ? 'takeover' : 'losses';
}

/** How many species are left (alive, or in their eggs). */
export function ecoRun_alive(run: EcoRun): number {
  return run.species.filter((s) => run.state.living[s.id] + run.state.eggs[s.id] > 0).length;
}

/** The most often one air or sea changed. Five times or more: it comes and goes (a significant cycle, user 2026-12-26). */
export function ecoRun_cycles(run: EcoRun): number {
  const turns = new Map<string, number>();
  for (const e of run.state.events) if (e.kind !== 'extinct') turns.set(e.kind + e.who, (turns.get(e.kind + e.who) ?? 0) + 1);
  return Math.max(0, ...turns.values());
}

/** How much a species' number goes up and down after the first quarter: most ÷ least, × 100 (eggs not counted). */
export function ecoRun_swing(run: EcoRun, species: number): number {
  const seen = run.frames.slice(run.frames.length >> 2).map((f) => f.living[species]);
  return Math.trunc((Math.max(...seen) * 100) / Math.max(1, Math.min(...seen)));
}

/** How much a species' number follows the year (0 = not at all), in the half (north, south) where more of it live, as the two halves' years are opposite: all years laid over each other, most − least of the twelfths, % of the mean. -1 = too few to tell, or a year too short to see. */
export function ecoRun_yearly(run: EcoRun, species: number): number {
  const { system, index, grid, cells } = run.state.place;
  const year = system.bodies[index].orbitTicks;
  if (year < ecoRules_CONFIG.time.stepTicks * run.every * 24) return -1;
  const halves = [new Array<number>(12).fill(0), new Array<number>(12).fill(0)];
  const seen = new Array<number>(12).fill(0);
  for (const f of run.frames.slice(run.frames.length >> 2)) {
    const part = Math.trunc((((f.step * ecoRules_CONFIG.time.stepTicks) % year) * 12) / year);
    for (let i = 0; i < f.who.length; i++) if (f.who[i] === species) halves[grid.positions[(f.where[i] % cells) * 3 + 1] >= 0 ? 0 : 1][part]++;
    seen[part]++;
  }
  if (seen.some((n) => n < 3)) return -1;
  const ecoRun_total = (list: number[]): number => list.reduce((a, b) => a + b, 0);
  const means = (ecoRun_total(halves[0]) >= ecoRun_total(halves[1]) ? halves[0] : halves[1]).map((sum, i) => Math.trunc((sum * 100) / seen[i]));
  const mean = Math.trunc(ecoRun_total(means) / 12);
  return mean < 500 ? -1 : Math.trunc(((Math.max(...means) - Math.min(...means)) * 100) / mean);
}

/** What a species is, in words, to see which kinds last (the ecology test and the lab's sweep). */
export function ecoRun_traits(s: EcoSpecies): string[] {
  return s.rooted ? [`plants: ${s.means}`] : [s.means, s.pack > 1 ? 'packs' : 'loners', s.brave ? 'brave' : 'shy', s.parents === 2 ? 'two parents' : 'one parent', s.care ? 'looks after its young' : 'leaves its young'];
}
