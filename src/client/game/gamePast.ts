// @file The past of a flight (decision 0086): the history of the system (story/chronicleRun) and the ecosystem of every CB lived together, year by year, before the crew arrives. Dice only make things happen (a meteorite, a discovery, a landing); they change the simulation, and the simulation decides who lives, who dies and of what (decision 0087). The history writes it all down.
//
// What is kept (keyframes, saves): `log`, what nature told, from which everybody rolls the same history again; and the
// ecosystems as they are now (gameNature). A flight without a past (tests, labs) begins at the ecosystems' first minute
// with a history rolled by dice alone.
import chronicleConfig from '../story/chronicle.config.json';
import type { ChronicleNature } from '../story/chronicleNature';
import { chronicleNature_CAUSES } from '../story/chronicleNature';
import type { ChronicleRunSession } from '../story/chronicleRun';
import { chronicleRun_begin, chronicleRun_end, chronicleRun_roll, chronicleRun_year } from '../story/chronicleRun';
import type { ChronicleTypesConfig, ChronicleTypesRun } from '../story/chronicleTypes';
import { ecoRules_CONFIG } from './ecoRules';
import { gameClue_add } from './gameClue';
import { gameCycle_add } from './gameCycle';
import type { GamePastFolk, GamePastFolkAct } from './gamePastFolk';
import { gamePastFolk_acts, gamePastFolk_list } from './gamePastFolk';
import type { GamePastNatureReport } from './gamePastNature';
import { gamePastNature_digest, gamePastNature_make, gamePastNature_report, gamePastNature_year } from './gamePastNature';
import { gameStoryWorld_make } from './gameStoryWorld';
import { lifeNature_names } from './lifeNature';
import type { WorldBodyGameAir } from './worldBodyGame';
import { worldBodyGame_first } from './worldBodyGame';
import type { WorldSystem } from './worldSystem';

export const gamePast_CONFIG = chronicleConfig as unknown as ChronicleTypesConfig;

/** Simulated minutes before a flight. */
export const gamePast_MINUTES = ecoRules_CONFIG.time.minutes;

/** What nature told, each time something was new, in bare numbers (gamePast_write): year, body, life, species, airs, species lost, societies; on the first day also who a people can grow out of. */
export type GamePastLog = GamePastRow[];
type GamePastRow = [number, number, number, number, string[], number[][], number[][], ...number[]];

export interface GamePast {
  /** Simulated minutes. */
  minutes: number;
  log: GamePastLog;
}

/** Told years, and ecology steps in each. */
export function gamePast_length(minutes = ecoRules_CONFIG.time.minutes): { years: number; steps: number } {
  const { scale, yearMinutes } = gamePast_CONFIG.time;
  const years = Math.trunc((minutes * scale) / yearMinutes);
  return { years, steps: Math.trunc((minutes * 1200) / ecoRules_CONFIG.time.stepTicks / years) };
}

export interface GamePastSession {
  chronicle: ChronicleRunSession;
  past: GamePast;
  names: Names;
  /** By body: what the last year did to it. */
  acts: GamePastFolkAct[][];
  /** The societies as the simulation has them, by key. */
  folks: Map<number, GamePastFolk>;
}

/** The name of a species of a CB. */
type Names = (body: number, species: number) => string;

/** Life is told in fives: small changes are no news. */
const NEWS = 5;
/** More life by the hand of the history (a guardian, an immortal): this many of the weakest species. */
const SAVED = 12;

/** `reports`: how every CB with a place for life stands at the beginning. */
export function gamePast_begin(system: WorldSystem, reports: readonly GamePastNatureReport[], minutes = ecoRules_CONFIG.time.minutes): GamePastSession {
  const log: GamePastLog = [];
  for (const r of reports) log.push(gamePast_write(0, gamePast_round(r)));
  const { chronicle, names } = gamePast_open(system, log, minutes);
  const s: GamePastSession = { chronicle, names, past: { minutes, log }, acts: [], folks: new Map() };
  gamePast_acts(s, null);
  return s;
}

/** The history at its first minute. */
function gamePast_open(system: WorldSystem, log: GamePastLog, minutes: number): { chronicle: ChronicleRunSession; names: Names } {
  const first = log.filter(([year]) => year === 0).map(gamePast_read);
  const all = lifeNature_names(system.seed, first.reduce((sum, r) => sum + r.species, 0));
  const gamePast_name: Names = (body, species) => all[first.filter((r) => r.body < body).reduce((sum, r) => sum + r.species, 0) + species] ?? '';
  return { chronicle: chronicleRun_begin(gamePast_CONFIG, gameStoryWorld_make(system), system.seed, minutes, first.map((r) => ({ ...r, lost: [], folks: [] }))), names: gamePast_name };
}

function gamePast_write(year: number, r: GamePastNatureReport): GamePastRow {
  const row: GamePastRow = [year, r.body, r.life, r.species, r.airs, r.lost.map((l) => [l.species, l.step, l.cause, l.eater]), r.folks.map((f) => [f.key, f.living, f.births, f.choking, f.eater, ...f.dead])];
  return year ? row : [...row, r.top, r.topLiving];
}

function gamePast_read([, body, life, species, airs, lost, folks, top = -1, topLiving = 0]: GamePastRow): GamePastNatureReport {
  return {
    body, life, species, airs, top, topLiving, lost: lost.map(([id, step, cause, eater]) => ({ species: id, step, cause, eater })),
    folks: folks.map(([key, living, births, choking, eater, ...dead]) => ({ key, living, births, choking, eater, dead })),
  };
}

function gamePast_round(r: GamePastNatureReport): GamePastNatureReport {
  return { ...r, life: r.life < NEWS ? r.life : Math.trunc(r.life / NEWS) * NEWS };
}

/** The report in the history's words. */
function gamePast_told(run: ChronicleTypesRun, names: Names, r: GamePastNatureReport): ChronicleNature {
  const gamePast_who = (id: number): string => (id === -1 ? '' : id < -1 ? String(run.entities[(-2 - id) >> 1]?.facts.name ?? '') : names(r.body, id));
  return { ...r, lost: r.lost.map((l) => ({ name: names(r.body, l.species), step: l.step, cause: chronicleNature_CAUSES[l.cause], eater: gamePast_who(l.eater) })), folks: r.folks.map((f) => ({ ...f, eater: gamePast_who(f.eater) })) };
}

/** Whether a society's year is news: few people count one by one, many by quarters. */
function gamePast_folkNews(s: GamePastSession, body: number, f: GamePastNatureReport['folks'][number]): boolean {
  const old = s.folks.get(f.key);
  // Who has just left is no longer theirs to tell of.
  if (old?.body !== body) return false;
  const { facts } = s.chronicle.run.entities[f.key >> 1];
  return f.living === 0 || (f.key & 1) === 1 || f.dead[0] >= 4 || Math.abs(f.living - old.count) >= Math.max(old.folk.kind === 'human' ? 1 : 2, old.count >> 2) || (facts.souls !== undefined && f.choking !== (Number(facts.choking) || 0));
}

/** One year more, with what nature reports of it. Leaves in `acts` what the history does to each CB. */
export function gamePast_year(s: GamePastSession, reports: readonly GamePastNatureReport[]): void {
  const { world, run } = s.chronicle;
  const year = s.chronicle.year + 1;
  const news: GamePastNatureReport[] = [];
  for (const r of reports) {
    const { life, species } = world[r.body].facts;
    const folks = r.folks.filter((f) => gamePast_folkNews(s, r.body, f));
    if (!r.airs.length && !folks.length && r.species === species && Math.abs(r.life - Number(life)) < NEWS) continue;
    news.push(gamePast_round({ ...r, folks }));
    for (const f of folks) s.folks.get(f.key)!.count = f.living;
  }
  for (const r of news) s.past.log.push(gamePast_write(year, r));
  // What the cards change is told apart from what nature has changed by itself.
  const before = world.map((e) => ({ life: Number(e.facts.life) || 0, air: e.facts.air }));
  for (const n of news) before[n.body] = { life: n.life, air: n.airs.length ? n.airs[n.airs.length - 1] : before[n.body].air };
  chronicleRun_year(s.chronicle, news.map((r) => gamePast_told(run, s.names, r)));
  gamePast_acts(s, before);
}

/** What the cards of a year do to the simulation. */
function gamePast_acts(s: GamePastSession, before: { life: number; air: unknown }[] | null): void {
  const { world, run } = s.chronicle;
  s.acts = world.map((e, i) => {
    const acts: GamePastFolkAct[] = [];
    if (!before) return acts;
    const life = Number(e.facts.life) || 0;
    if (e.facts.struck) acts.push({ t: 'strike', percent: Number(e.facts.struck) });
    e.facts.struck = 0;
    if (life < before[i].life) acts.push({ t: 'kill', percent: Math.trunc(((before[i].life - life) * 100) / before[i].life) });
    if (life > before[i].life) acts.push({ t: 'save', count: SAVED });
    if (e.facts.air !== before[i].air) acts.push({ t: 'air', air: String(e.facts.air) as WorldBodyGameAir });
    return acts;
  });
  const now = gamePastFolk_list(run);
  gamePastFolk_acts(s.folks, now, run, (body, act) => s.acts[body].push(act));
  s.folks = new Map(now.map((n) => [n.folk.key, n]));
}

/** The past is over: astronauts and their robots leave the simulation, from here on they are the game's own (lifeHumans, lifeRobots). The peoples stay in it. */
export function gamePast_close(s: GamePastSession): void {
  for (const { folk, body, count } of s.folks.values()) if ((folk.kind === 'human' || folk.kind === 'robot') && count > 0) s.acts[body].push({ t: 'cull', key: folk.key, count: 1, of: 1, away: true });
}

let cache: { system: WorldSystem | null; past: GamePast | null; run: ChronicleTypesRun | null } = { system: null, past: null, run: null };

/** The history this past gave, rolled again from its log (without a past: by dice alone). The same in every browser. */
export function gamePast_chronicle(system: WorldSystem, past: GamePast | null): ChronicleTypesRun {
  if (cache.system === system && cache.run && cache.past === past) return cache.run;
  const run = past ? gamePast_replay(system, past) : chronicleRun_roll(gamePast_CONFIG, gameStoryWorld_make(system), system.seed);
  gameCycle_add(gamePast_CONFIG, system, run);
  gameClue_add(system, run);
  cache = { system, past, run };
  return run;
}

/** The airs the past ended with, where they are not the CB's first. */
export function gamePast_airs(system: WorldSystem, past: GamePast | null): Map<number, WorldBodyGameAir> {
  const airs = new Map<number, WorldBodyGameAir>();
  for (const { facts } of gamePast_chronicle(system, past).entities) {
    if (typeof facts.bodyIndex !== 'number' || typeof facts.air !== 'string') continue;
    if (facts.air !== worldBodyGame_first(system, facts.bodyIndex)?.air) airs.set(facts.bodyIndex, facts.air as WorldBodyGameAir);
  }
  return airs;
}

function gamePast_replay(system: WorldSystem, past: GamePast): ChronicleTypesRun {
  const { chronicle: s, names } = gamePast_open(system, past.log, past.minutes);
  const told = new Map<number, GamePastNatureReport[]>();
  for (const row of past.log) told.set(row[0], [...(told.get(row[0]) ?? []), gamePast_read(row)]);
  while (s.year < s.lastYear) {
    for (const e of s.world) e.facts.struck = 0;
    chronicleRun_year(s, told.get(s.year + 1)?.map((r) => gamePast_told(s.run, names, r)));
  }
  return chronicleRun_end(s);
}

/** The whole past at once, in line (tests and labs; the browser spreads it over workers: app/appPast). */
export function gamePast_simulate(system: WorldSystem, minutes = ecoRules_CONFIG.time.minutes): { past: GamePast; nature: Map<number, Uint8Array> } {
  const { years, steps } = gamePast_length(minutes);
  const bodies = system.bodies.filter((b) => b.kind !== 'star').map((b) => gamePastNature_make(system, b.index, years * steps));
  const s = gamePast_begin(system, bodies.map(gamePastNature_report), minutes);
  for (let y = 0; y < years; y++) gamePast_year(s, bodies.map((n) => gamePastNature_year(n, s.acts[n.body], steps)));
  // What the last year did is still done to nature.
  gamePast_close(s);
  return { past: s.past, nature: new Map(bodies.map((n) => [n.body, (gamePastNature_year(n, s.acts[n.body], 0), gamePastNature_digest(n))])) };
}
