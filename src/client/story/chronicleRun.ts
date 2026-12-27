// @file Rolls a solar system's history: the cards of chronicle.config.json, year after year from the beginning to the crew's arrival, over the world the game generated. Same seed and same cards, same history. Integers only, no game state.
//
// Every card has its own dice (seed, card, entity, year), so changing one card changes only what follows from it.
import { random_range } from '../../shared/random';
import { chronicleKnow_tellers } from './chronicleKnow';
import type { ChronicleNature } from './chronicleNature';
import { chronicleNature_apply, chronicleNature_first } from './chronicleNature';
import type { ChronicleScopeRoll } from './chronicleScope';
import { chronicleScope_apply, chronicleScope_eval, chronicleScope_make, chronicleScope_number, chronicleScope_test } from './chronicleScope';
import type { ChronicleTypesCard, ChronicleTypesConfig, ChronicleTypesEvent, ChronicleTypesOption, ChronicleTypesRun, ChronicleTypesTone } from './chronicleTypes';
import { storyEngine_hash, storyEngine_inScope } from './storyEngine';
import { storyExpr_isEntity } from './storyExpr';
import type { StoryTypesEntity, StoryTypesWorld } from './storyTypes';

/** Random purpose of the history's dice (gameRandom_PURPOSE.chronicle). */
const PURPOSE = 48;
const MOST_ENTITIES = 400;

/** Dice of one card, for one entity, in one year. */
function chronicleRun_dice(seed: number, salt: number, entity: number, year: number): ChronicleScopeRoll {
  let calls = 0;
  return (min, max) => random_range(Math.min(min, max), Math.max(min, max), seed, salt + year * 7919, entity * 1024 + ++calls, PURPOSE);
}

/** A history on its way, year by year (chronicleRun_begin, _year, _end). */
export interface ChronicleRunSession {
  config: ChronicleTypesConfig;
  run: ChronicleTypesRun;
  cards: { card: ChronicleTypesCard; salt: number }[];
  /** The world's CBs, in the order given. */
  world: StoryTypesEntity[];
  year: number;
  lastYear: number;
}

export function chronicleRun_roll(config: ChronicleTypesConfig, world: StoryTypesWorld, seed: number): ChronicleTypesRun {
  const s = chronicleRun_begin(config, world, seed);
  while (s.year < s.lastYear) chronicleRun_year(s);
  return chronicleRun_end(s);
}

/** The first moment: the world and the start cards. `nature`: with a simulated nature, its first reports; it then lasts exactly `simulated` minutes. */
export function chronicleRun_begin(config: ChronicleTypesConfig, world: StoryTypesWorld, seed: number, simulatedMinutes = 0, nature: readonly ChronicleNature[] | null = null): ChronicleRunSession {
  const dice = chronicleRun_dice(seed, 1, 0, 0);
  const { time } = config;
  const rolled = dice(time.simulated[0], time.simulated[1]);
  const simulated = simulatedMinutes || rolled;
  const minutes = simulated * time.scale;
  const lastYear = Math.trunc(minutes / time.yearMinutes);
  const game: StoryTypesEntity = { id: 0, type: 'game', parent: null, target: null, facts: { seed, year: 0, lastYear, lead: dice(2, 10), habitables: 0, live: nature ? 1 : 0, tops: nature ? nature.filter((n) => n.topLiving > 0).length : 0 } };
  const run: ChronicleTypesRun = { seed, tone: chronicleRun_tone(config, dice), simulated, minutes, game, entities: [game], events: [], told: [], tellers: [], errors: [] };
  const made: StoryTypesEntity[] = [];
  for (const w of world.entities) {
    const entity: StoryTypesEntity = { id: run.entities.length, type: w.type, parent: made[w.parent] ?? game, target: null, facts: { ...w.facts } };
    run.entities.push(entity);
    made.push(entity);
  }
  const cards = config.cards.filter((c) => !c.off && !(nature && c.standIn)).map((card) => ({ card, salt: storyEngine_hash(card.key) }));
  const session: ChronicleRunSession = { config, run, cards, world: made, year: 0, lastYear };
  for (const { card, salt } of cards) {
    if (!card.start) continue;
    chronicleRun_card(run, card, salt, 0);
    // What the card rolled for each CB is known better now, before anyone is born there.
    if (nature && card.scope === 'body') for (const n of nature) chronicleNature_first(made[n.body], n);
  }
  return session;
}

/** One year more: first what nature did by itself, then the cards. */
export function chronicleRun_year(s: ChronicleRunSession, nature: readonly ChronicleNature[] = []): void {
  const { run, config, lastYear, world } = s;
  const { game } = run;
  const year = ++s.year;
  game.facts.year = year;
  // Fewer events than a history needs, so far: nature gets restless (game.quiet).
  game.facts.quiet = run.events.length * lastYear < (config.told.fewest + 4) * year ? 1 : 0;
  for (const n of nature) chronicleNature_apply(config, run, world, year, n, (card, who) => chronicleRun_happen(run, card, who, chronicleRun_dice(run.seed, 2 + storyEngine_hash(card.key), who.id, year), year));
  for (const { card, salt } of s.cards) {
    if (card.start) continue;
    // Counted again for every card: the last ones must see what this year did.
    if (card.scope === 'game') game.facts.habitables = world.filter((e) => e.type !== 'star' && e.facts.habitable).length;
    chronicleRun_card(run, card, salt, year);
  }
}

/** Who can tell what of it. */
export function chronicleRun_end(s: ChronicleRunSession): ChronicleTypesRun {
  const { run, config } = s;
  const chronicleRun_known = (): number => new Set(run.tellers.flatMap((t) => t.knows.map((k) => k.event))).size;
  // A quiet history also tells its small events, one more at a time, until enough of them have a witness.
  for (let small = 0; small <= config.told.most && (small === 0 || chronicleRun_known() < config.told.fewest); small++) {
    run.told = chronicleRun_told(config, run.events, small);
    run.tellers = chronicleKnow_tellers(config, run);
  }
  return run;
}

/** The heart of the history, at most `told.most` events: heaviest first, each bringing what caused it; nobody's story is left out. `small`: how many lighter ones come too. */
function chronicleRun_told(config: ChronicleTypesConfig, events: readonly ChronicleTypesEvent[], small: number): number[] {
  const { most, least } = config.told;
  const kept = new Set<number>();
  const order = events.filter((e) => e.weight >= least).sort((a, b) => b.weight - a.weight || b.id - a.id);
  // First, how each one ended and the heaviest thing that happened to it: missions, immortals, then peoples.
  for (const type of ['mission', 'immortal', 'people']) {
    for (const who of new Set(order.filter((e) => e.who.type === type).map((e) => e.who))) {
      const own = order.filter((e) => e.who === who);
      const last = own.reduce((a, b) => (b.id > a.id ? b : a));
      for (const e of [last, own[0]]) if (kept.size < most) kept.add(e.id);
    }
  }
  for (const e of order) {
    if (kept.size >= most) break;
    kept.add(e.id);
    if (e.cause >= 0 && kept.size < most && events[e.cause].weight >= least) kept.add(e.cause);
  }
  // Whoever tells a crime leaves its evidence for others to find; evidence of nothing told is left out.
  for (const e of events.filter((x) => x.secret)) {
    if (kept.has(e.cause) && kept.size < most) kept.add(e.id);
    else kept.delete(e.id);
  }
  for (const e of events.filter((x) => x.weight < least && x.public > 0).slice(0, small)) if (kept.size < most) kept.add(e.id);
  return [...kept].sort((a, b) => a - b);
}

/** The way everything of this game is told: rolled once, never changes a fact. */
function chronicleRun_tone(config: ChronicleTypesConfig, dice: ChronicleScopeRoll): ChronicleTypesTone {
  const tones = Object.entries(config.tones) as [ChronicleTypesTone, number][];
  let r = dice(1, tones.reduce((sum, [, w]) => sum + w, 0));
  for (const [key, weight] of tones) if ((r -= weight) <= 0) return key;
  return 'balanced';
}

function chronicleRun_card(run: ChronicleTypesRun, card: ChronicleTypesCard, salt: number, year: number): void {
  // Entities made by this very card wait for the next year.
  const count = run.entities.length;
  for (let i = 0; i < count; i++) {
    const entity = run.entities[i];
    if (!storyEngine_inScope(entity, card.scope) || entity.facts.gone || (card.once && entity.facts[`did_${card.key}`])) continue;
    const roll = chronicleRun_dice(run.seed, salt, entity.id, year);
    try {
      const scope = chronicleScope_make(run.game, entity, null, roll);
      if (!chronicleScope_test(card.when, scope)) continue;
      const times = card.repeat ? Number(chronicleScope_eval(card.repeat, scope)) || 0 : 1;
      for (let k = 0; k < times; k++) if (roll(0, 9999) < chronicleScope_number(card.chance, scope)) chronicleRun_happen(run, card, entity, roll, year);
    } catch (err) {
      run.errors.push(`${card.key}: ${(err as Error).message}`);
    }
  }
}

/** One of a weighted list, or null when nothing weighs. */
function chronicleRun_pick<T>(list: readonly T[], weigh: (item: T) => number, roll: ChronicleScopeRoll): T | null {
  const weights = list.map((item) => Math.max(0, Math.trunc(weigh(item))));
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0) return null;
  let r = roll(0, total - 1);
  return list[weights.findIndex((w) => (r -= w) < 0)];
}

function chronicleRun_happen(run: ChronicleTypesRun, card: ChronicleTypesCard, who: StoryTypesEntity, roll: ChronicleScopeRoll, year: number): void {
  const { game } = run;
  let target: StoryTypesEntity | null = null;
  if (card.from) {
    const from = card.from;
    const fits = run.entities.filter((e) => storyEngine_inScope(e, from) && !e.facts.gone && chronicleScope_test(card.where, chronicleScope_make(game, who, e, roll)));
    target = chronicleRun_pick(fits, (e) => (card.choose ? chronicleScope_number(card.choose, chronicleScope_make(game, who, e, roll)) : 1), roll);
    if (!target) return;
  }
  const scope = chronicleScope_make(game, who, target, roll);
  let option: ChronicleTypesOption | null = null;
  if (card.options) {
    option = chronicleRun_pick(card.options.filter((o) => chronicleScope_test(o.when, scope)), (o) => chronicleScope_number(o.weight, scope), roll);
    if (!option) return;
  }
  const before = who.facts.body;
  const airWas = (target?.facts.air && card.scope === 'game' ? target : who).facts.air ?? null;
  let made: StoryTypesEntity | null = null;
  if (card.creates && run.entities.length < MOST_ENTITIES) {
    made = { id: run.entities.length, type: card.creates, parent: who, target: null, facts: {} };
    chronicleScope_apply(card.makes, made, chronicleScope_make(game, made, target, roll));
    run.entities.push(made);
  }
  chronicleScope_apply(option?.sets, who, scope);
  chronicleScope_apply(card.sets, who, scope);
  const cause = chronicleRun_cause(run, card, who, target, before);
  who.facts[`did_${card.key}`] = Math.max(1, year);
  if (card.weight <= 0) return;
  const at = made?.facts.body ?? (target && storyEngine_inScope(target, 'body') ? target : null) ?? who.facts.body ?? (storyEngine_inScope(who, 'body') ? who : null) ?? target?.facts.body ?? null;
  const plain = Object.entries({ ...who.facts, ...(made ? made.facts : {}) }).filter(([key, value]) => !storyExpr_isEntity(value) && !key.startsWith('did_'));
  run.events.push({
    id: run.events.length, card: card.key, option: option?.key ?? '', minute: Math.min(run.minutes - 1, Math.max(run.events[run.events.length - 1]?.minute ?? 0, year * 10 + roll(0, 9))), who, target, made,
    body: storyExpr_isEntity(at) ? at : null, cause, then: { ...Object.fromEntries(plain), airWas }, weight: card.weight, public: card.public ?? 0, ...(card.secret ? { secret: true } : {}),
  });
}

/** The latest of the card's possible causes that touched the same being, its CB or its target. */
function chronicleRun_cause(run: ChronicleTypesRun, card: ChronicleTypesCard, who: StoryTypesEntity, target: StoryTypesEntity | null, before: unknown): number {
  if (!card.because) return -1;
  for (let i = run.events.length - 1; i >= 0; i--) {
    const e: ChronicleTypesEvent = run.events[i];
    if (!card.because.includes(e.card)) continue;
    const near = [e.who, e.target, e.made];
    if (near.includes(who) || (target && near.includes(target) && target.type !== 'planet' && target.type !== 'moon') || (e.body && (e.body === who || e.body === before) && e.public > 0)) return e.id;
  }
  return -1;
}
