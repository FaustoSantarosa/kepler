// @file One CB's ecosystem during the past (decisions 0086, 0087): it lives through the years of the history with every society that is on it, takes what the history does to it, and reports who lives, who was born and who died, and of what. Runs in a worker of its own in the browser (app/appPastWorker), in line everywhere else.
import { ecoActs_air, ecoActs_airOf, ecoActs_clear, ecoActs_cull, ecoActs_kill, ecoActs_save, ecoActs_strike } from './ecoActs';
import { ecoDigest_write } from './ecoDigest';
import { ecoFolk_arrive, ecoFolk_change, ecoFolk_find, ecoFolk_guest, ecoFolk_top, ecoFolk_wake } from './ecoFolk';
import { ecoEase_AIR } from './ecoEase';
import { ecoPlace_make } from './ecoPlace';
import { ecoRules_CONFIG } from './ecoRules';
import { ecoSpecies_make } from './ecoSpecies';
import type { EcoState } from './ecoState';
import { ecoState_CAUSES, ecoState_make } from './ecoState';
import { ecoStep_run } from './ecoStep';
import type { GamePastFolkAct } from './gamePastFolk';
import type { WorldSystem } from './worldSystem';

/** A year of a society, and a species that died out: numbers only (gamePast gives them names). */
export interface GamePastNatureFolk {
  key: number;
  living: number;
  births: number;
  /** By cause (chronicleNature_CAUSES). */
  dead: number[];
  choking: number;
  /** Species that ate them last (GamePastNatureLost.eater). */
  eater: number;
}

export interface GamePastNatureLost {
  species: number;
  step: number;
  cause: number;
  /** A species of the CB, or −2 − key for a society; −1 = nobody. */
  eater: number;
}

export interface GamePastNatureReport {
  body: number;
  life: number;
  species: number;
  lost: GamePastNatureLost[];
  airs: string[];
  top: number;
  topLiving: number;
  folks: GamePastNatureFolk[];
}

export interface GamePastNature {
  body: number;
  /** null: nothing can stand here. */
  eco: EcoState | null;
  /** Its own species (guests come after), those alive, and how many lived at the start: 100 % of life. */
  own: number;
  species: number;
  first: number;
  alive: boolean[];
  top: number;
  /** Deaths and births counted up to the last report, and deaths some years ago: what a species is dying of. */
  deaths: Int32Array;
  births: Int32Array;
  before: Int32Array[];
}

/** ecoState_CAUSES → chronicleNature_CAUSES: an egg dries up for want of good weather; prey that hits back is a hunt too. */
const CAUSE = [0, 1, 2, 3, 4, 1, 4, 5, 6];
const CAUSES = 7;
/** Years that one written count of deaths covers (two are kept). */
const COUNT_YEARS = 10;

export function gamePastNature_make(system: WorldSystem, body: number, steps: number): GamePastNature {
  const place = ecoPlace_make(system, body);
  const species = place ? ecoSpecies_make(place) : [];
  const eco = place ? ecoState_make(place, species) : null;
  // The past ends where the game's sky begins.
  if (eco) eco.sky = -steps * ecoRules_CONFIG.time.stepTicks;
  const n: GamePastNature = { body, eco, own: species.length, species: species.length, first: 1, alive: species.map(() => true), top: eco ? ecoFolk_top(eco) : -1, deaths: new Int32Array(0), births: new Int32Array(0), before: [] };
  n.first = Math.max(1, gamePastNature_living(n));
  return n;
}

function gamePastNature_living(n: GamePastNature): number {
  return n.eco ? n.eco.living.subarray(0, n.own).reduce((a, b) => a + b, 0) : 0;
}

/** A year: what the history did, then `steps` steps. */
export function gamePastNature_year(n: GamePastNature, acts: readonly GamePastFolkAct[], steps: number): GamePastNatureReport {
  const { eco } = n;
  if (!eco) return gamePastNature_report(n);
  for (const act of acts) gamePastNature_act(eco, act);
  const was = ecoActs_airOf(eco);
  // Where nobody lives nothing happens.
  if (eco.living.some((count) => count > 0) || eco.eggs.some((count) => count > 0)) for (let i = 0; i < steps; i++) ecoStep_run(eco);
  else eco.step += steps;
  if (steps) ecoActs_clear(eco);
  const now = ecoActs_airOf(eco);
  return { ...gamePastNature_report(n), airs: now === was ? [] : [now] };
}

function gamePastNature_act(eco: EcoState, act: GamePastFolkAct): void {
  if (act.t === 'air') ecoActs_air(eco, act.air);
  else if (act.t === 'strike') ecoActs_strike(eco, act.percent);
  else if (act.t === 'kill') ecoActs_kill(eco, act.percent);
  else if (act.t === 'save') ecoActs_save(eco, act.count);
  else if (act.t === 'wake') ecoFolk_wake(eco, act.species, act.folk);
  else if (act.t === 'change') {
    const id = ecoFolk_find(eco, act.key);
    if (id >= 0) ecoFolk_change(eco, id, act.traits);
  } else if (act.t === 'cull') {
    const id = ecoFolk_find(eco, act.key);
    if (id >= 0) ecoActs_cull(eco, id, Math.ceil(((eco.living[id] + eco.eggs[id]) * act.count) / act.of), act.away);
  } else {
    let id = ecoFolk_find(eco, act.folk.key);
    if (id < 0) id = ecoFolk_guest(eco, act.folk);
    else ecoFolk_change(eco, id, act.folk);
    if (id >= 0) ecoFolk_arrive(eco, id, act.count, act.lived * 100);
  }
}

/** How it stands, and what happened since the last report. */
export function gamePastNature_report(n: GamePastNature): GamePastNatureReport {
  const { eco } = n;
  const report: GamePastNatureReport = { body: n.body, life: 0, species: 0, lost: [], airs: [], top: n.top, topLiving: n.top >= 0 && eco ? eco.living[n.top] : 0, folks: [] };
  if (!eco) return report;
  const width = ecoState_CAUSES.length;
  const gamePastNature_dead = (id: number, since: Int32Array): number[] => {
    const dead = new Array<number>(CAUSES).fill(0);
    for (let c = 0; c < width; c++) dead[CAUSE[c]] += eco.deaths[id * width + c] - (since[id * width + c] ?? 0);
    return dead;
  };
  const gamePastNature_eater = (id: number): number => {
    const by = eco.eater[id];
    return by < 0 ? -1 : eco.species[by].folk ? -2 - eco.species[by].folk.key : by;
  };
  for (const s of eco.species) {
    const here = eco.living[s.id] + eco.eggs[s.id] > 0;
    if (s.folk) {
      const dead = gamePastNature_dead(s.id, n.deaths);
      const births = eco.births[s.id] - (n.births[s.id] ?? 0);
      const choking = s.airs[eco.place.zones[s.zone][s.wet ? 'sea' : 'air'].lead] === ecoEase_AIR.harms ? 1 : 0;
      if (here || dead.some((d) => d > 0)) report.folks.push({ key: s.folk.key, living: eco.living[s.id] + eco.eggs[s.id], births, dead, choking, eater: gamePastNature_eater(s.id) });
    } else if (!here && n.alive[s.id]) {
      const dead = gamePastNature_dead(s.id, n.before[0] ?? new Int32Array(0));
      report.lost.push({ species: s.id, step: s.step, cause: dead.indexOf(Math.max(...dead)), eater: gamePastNature_eater(s.id) });
    }
    if (s.id < n.own) n.alive[s.id] = here;
  }
  n.deaths = eco.deaths.slice();
  n.births = eco.births.slice();
  if (eco.step % (COUNT_YEARS * 100) === 0) n.before = [...n.before, eco.deaths.slice()].slice(-2);
  report.species = n.species = n.alive.filter(Boolean).length;
  report.life = report.species === 0 ? 0 : Math.max(1, Math.min(100, Math.trunc((gamePastNature_living(n) * 100) / n.first)));
  return report;
}

/** Written down for the game; nothing where there has never been anybody. */
export function gamePastNature_digest(n: GamePastNature): Uint8Array {
  const { eco } = n;
  return eco && (n.own > 0 || eco.living.some((count) => count > 0)) ? ecoDigest_write(eco) : new Uint8Array(0);
}
