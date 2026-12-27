// @file Who can tell the history when the crew arrives: every living people, astronaut, robot and immortal with what it knows and how it came to know it, the recordings that speak where nobody is left, and the ground for what nobody saw (HISTORY.md §8).
//
// Someone knows what happened to them, and what happened where they were. From afar: with instruments (robots) all that
// can be measured, without them only odd things in the sky of their own planet and moons. The most intimate comes last.
import { random_below } from '../../shared/random';
import type { ChronicleTypesConfig, ChronicleTypesEvent, ChronicleTypesHow, ChronicleTypesRun, ChronicleTypesTeller } from './chronicleTypes';
import { storyExpr_isEntity } from './storyExpr';
import type { StoryTypesEntity } from './storyTypes';

/** Random purpose of the telling (gameRandom_PURPOSE.chronicleTell). */
const PURPOSE = 50;

/** What bones, layers and ruins can still tell, and how many such stories one teller has. */
const DUG = ['speciesLost', 'collapse', 'extinct'];
const DUG_MOST = 2;

function chronicleKnow_body(entity: StoryTypesEntity): StoryTypesEntity | null {
  const at = entity.facts.body;
  return storyExpr_isEntity(at ?? null) ? (at as StoryTypesEntity) : null;
}

/** Whether two CBs hang in each other's sky: a planet and its moon, or two moons of one planet. */
export function chronicleKnow_neighbors(a: StoryTypesEntity, b: StoryTypesEntity): boolean {
  return a !== b && (a.parent === b || b.parent === a || (a.type === 'moon' && a.parent === b.parent));
}

/** Where a being was, by minute: from its own events. */
function chronicleKnow_stays(run: ChronicleTypesRun, who: StoryTypesEntity): { from: number; body: StoryTypesEntity | null }[] {
  const stays: { from: number; body: StoryTypesEntity | null }[] = [];
  for (const e of run.events) {
    if (e.made === who && e.body) stays.push({ from: e.minute, body: e.body });
    else if (e.who === who && (e.card === 'landing' || e.card === 'earlyVisit' || e.card === 'returns' || e.card === 'immortalJumps')) stays.push({ from: e.minute, body: e.body });
    else if (e.who === who && (e.card === 'travel' || e.card === 'earlyLeaves')) stays.push({ from: e.minute + 1, body: null });
  }
  // A group that comes from another one was there before with it (settlers, the one left behind).
  if (!stays.length) stays.push({ from: 0, body: chronicleKnow_body(who) });
  return stays;
}

function chronicleKnow_how(e: ChronicleTypesEvent, who: StoryTypesEntity, at: StoryTypesEntity | null, tech: number): ChronicleTypesHow | null {
  if (e.secret) return null;
  if (e.who === who || e.target === who || e.made === who) return 'own';
  if (!at || !e.body) return null;
  if (e.body === at) return e.public >= 1 ? 'saw' : null;
  if (e.public < 2) return null;
  return tech >= 2 ? 'instruments' : chronicleKnow_neighbors(e.body, at) ? 'sky' : null;
}

/** Whether its scholars can have worked it out from what is left: early science digs at home; who flies, everywhere it has been; astronauts who came to study, where they are. */
function chronicleKnow_digs(e: ChronicleTypesEvent, who: StoryTypesEntity, at: StoryTypesEntity | null, tech: number): boolean {
  if (!DUG.includes(e.card) || !e.body) return false;
  if (who.type === 'mission') return !!who.facts.did_studied && e.body === at;
  return who.type === 'people' && tech >= 1 && (e.body === at || (!!who.facts.flies && !!at && chronicleKnow_neighbors(e.body, at)));
}

/** What a being knows, in the order it tells it. Recordings, books and archives: as it happened. Robots: backwards from the latest.
 * The others by trust: what everyone saw, then its own, and what hurts (mood) last; and first what matters most to them. */
function chronicleKnow_list(config: ChronicleTypesConfig, run: ChronicleTypesRun, who: StoryTypesEntity, kind: ChronicleTypesTeller['kind'], tech: number, techThen: (minute: number) => number, start: number, end: number): ChronicleTypesTeller['knows'] {
  const stays = chronicleKnow_stays(run, who);
  const mood = new Map(config.cards.map((c) => [c.key, c.mood]));
  const knows: ChronicleTypesTeller['knows'] = [];
  // Settlers and those left behind remember what their own knew before they parted.
  const birth = run.events.find((e) => e.made === who);
  const past = birth && birth.who.type === who.type ? birth : null;
  const living = kind === 'people' || kind === 'astronaut' || kind === 'robot' || kind === 'immortal';
  const cares = kind === 'people' || kind === 'book' ? config.cares[tech] ?? {} : {};
  const spare: ChronicleTypesTeller['knows'] = [];
  const told = new Set(run.told);
  const dug: ChronicleTypesTeller['knows'] = [];
  for (const e of run.events) {
    if (e.id > end) break;
    if (e.id < start) continue;
    const stay = stays.filter((s) => s.from <= e.minute).pop();
    const how = chronicleKnow_how(e, who, stay?.body ?? null, techThen(e.minute)) ?? (past && !e.secret && e.minute < past.minute && e.who === past.who ? 'own' : null);
    if (how) (told.has(e.id) || (cares[e.card] ?? 0) >= 4 ? knows : spare).push({ event: e.id, how });
    else if (kind !== 'blackBox' && chronicleKnow_digs(e, who, chronicleKnow_body(who), tech)) dug.push({ event: e.id, how: 'dug' });
  }
  // Not the same bones for everyone.
  const chronicleKnow_luck = (id: number): number => run.events[id].weight * 100 + random_below(100, run.seed, who.id, id, PURPOSE);
  knows.push(...dug.sort((a, b) => chronicleKnow_luck(b.event) - chronicleKnow_luck(a.event)).slice(0, DUG_MOST));
  if (kind === 'book' || kind === 'archive') {
    // Written to be complete: also the small things, up to what its pages hold.
    spare.sort((a, b) => run.events[b.event].weight - run.events[a.event].weight || a.event - b.event);
    knows.push(...spare.splice(0, Math.max(0, config.books.most[tech] - knows.length)));
  }
  // Nobody alive is left without a story: smaller things, its own first.
  if (living) spare.sort((a, b) => Number(b.how === 'own') - Number(a.how === 'own') || b.event - a.event);
  while (living && knows.length < config.leastSaid && spare.length) knows.push(spare.shift()!);
  if (kind === 'robot') return knows.sort((a, b) => b.event - a.event);
  if (!living) return knows.sort((a, b) => a.event - b.event);
  const chronicleKnow_shy = (k: ChronicleTypesTeller['knows'][number]): number => {
    const e = run.events[k.event];
    const hurts = mood.get(e.card) === 'conflict' || mood.get(e.card) === 'lonely';
    return (k.how === 'own' ? 1 : 0) + (k.how === 'own' && hurts ? 1 : 0);
  };
  const chronicleKnow_cares = (k: ChronicleTypesTeller['knows'][number]): number => cares[run.events[k.event].card] ?? 0;
  return knows.sort((a, b) => chronicleKnow_shy(a) - chronicleKnow_shy(b) || chronicleKnow_cares(b) - chronicleKnow_cares(a) || a.event - b.event);
}

function chronicleKnow_temper(who: StoryTypesEntity, kind: ChronicleTypesTeller['kind']): string {
  const f = who.facts;
  if (kind === 'immortal') return f.temper === 'kill' ? 'killingImmortal' : 'helpingImmortal';
  if (kind === 'people') return 'people';
  if (kind === 'blackBox' || kind === 'deadRobot' || kind === 'paint' || kind === 'carving' || kind === 'book' || kind === 'archive') return 'recording';
  const mind = kind === 'robot' ? f.rmind : f.mind;
  if (kind === 'robot' && f.winner === 'nihilists') return 'lastNihilist';
  if (kind === 'robot' && f.destroyer) return 'destroyer';
  if (mind) return mind === 'good' ? 'goodCrazy' : 'badCrazy';
  return kind === 'robot' && (f.lastRobot || (f.robot === 1 && !f.astronauts)) ? 'loneRobot' : kind;
}

export function chronicleKnow_tellers(config: ChronicleTypesConfig, run: ChronicleTypesRun): ChronicleTypesTeller[] {
  const out: ChronicleTypesTeller[] = [];
  const chronicleKnow_add = (kind: ChronicleTypesTeller['kind'], who: StoryTypesEntity, tech: number, body = chronicleKnow_body(who), techThen = (_minute: number): number => tech, end = Infinity, start = 0): void => {
    out.push({ kind, temper: chronicleKnow_temper(who, kind), who, body, tech, knows: chronicleKnow_list(config, run, who, kind, tech, techThen, start, end) });
  };
  const chronicleKnow_offer = (add: () => void): void => {
    add();
    // Two pages are not a history.
    if (out[out.length - 1].knows.length < config.leastSaid) out.pop();
    else out[out.length - 1].offered = true;
  };
  const chronicleKnow_writes = (who: StoryTypesEntity, tech: number): boolean => random_below(100, run.seed, who.id, 7777, PURPOSE) < config.books.chance[tech];
  for (const who of run.entities) {
    const f = who.facts;
    if (f.gone && !f.lastRobot) continue;
    if (who.type === 'people') {
      // Before their robots they had no instruments.
      const wise = run.events.find((e) => e.who === who && e.card === 'computation')?.minute ?? (f.origin === 'native' ? Infinity : 0);
      const dark = run.events.filter((e) => e.who === who && e.card === 'darkAge').pop()?.minute ?? Infinity;
      const tech = Number(f.tech) || 0;
      const chronicleKnow_then = (minute: number): number => (minute >= wise && minute < dark ? 2 : 1);
      const robots = Number(f.robots) > 0 || !!f.lastRobot;
      if (!f.gone) chronicleKnow_add('people', who, tech, undefined, chronicleKnow_then);
      // A people of science has worked out also what happened before it had instruments.
      if (!f.gone && chronicleKnow_writes(who, tech)) chronicleKnow_offer(() => chronicleKnow_add('book', who, tech, undefined, tech >= 2 ? undefined : chronicleKnow_then));
      // Their robot remembers from the day it was switched on.
      const born = run.events.find((e) => (e.who === who && e.card === 'computation') || (e.made === who && f.origin !== 'native'));
      if (robots && born) chronicleKnow_add('robot', who, 2, undefined, undefined, undefined, born.id);
      // It keeps the files of its makers since they began to write, when they are older than itself.
      const written = run.events.find((e) => e.card === 'reason' && e.who.facts.name === f.name)?.id ?? 0;
      if (robots && born && written < born.id) {
        chronicleKnow_offer(() => chronicleKnow_add('archive', who, 2, undefined, undefined, undefined, written));
        const files = out[out.length - 1];
        if (files.kind === 'archive' && !files.knows.some((k) => k.event < born.id)) out.pop();
      }
    }
    if (who.type === 'mission' && f.landed) {
      if (Number(f.astronauts) > 0) chronicleKnow_add('astronaut', who, 2);
      if (Number(f.robot) > 0) chronicleKnow_add('robot', who, 2);
    }
    if (who.type === 'immortal' && f.present && f.did_back && f.wise) chronicleKnow_add('immortal', who, 2);
  }
  // Recordings, wherever a story would be left without anyone it happened to.
  for (const who of run.entities) {
    if ((who.type !== 'mission' && who.type !== 'people') || out.some((t) => t.who === who)) continue;
    const mine = run.events.filter((e) => (e.who === who || e.made === who || e.target === who) && e.body && !e.secret && run.told.includes(e.id));
    const last = mine[mine.length - 1];
    if (!last) continue;
    // They know nothing that came after them.
    // Machines leave a black box; before them, only what was written, or cut in stone.
    if (who.type === 'people') chronicleKnow_add(who.facts.tech !== 2 ? 'book' : who.facts.robots ? 'blackBox' : chronicleKnow_writes(who, 2) ? 'book' : 'carving', who, Number(who.facts.tech) || 0, last.body, undefined, last.id);
    else if (last.card === 'goHome') chronicleKnow_add('paint', who, 2, last.body, undefined, last.id);
    else chronicleKnow_add(['robotAlone', 'robotDies', 'robotWar', 'fight', 'destroyer', 'guardian'].includes(last.card) ? 'deadRobot' : 'blackBox', who, 2, last.body, undefined, last.id);
  }
  // What nobody saw is still written in the ground of its CB (also what only a gift would tell).
  const seen = new Set(out.filter((t) => !t.offered).flatMap((t) => t.knows.map((k) => k.event)));
  for (const body of run.entities) {
    const knows = run.told.filter((id) => !seen.has(id) && run.events[id].body === body).map((event) => ({ event, how: 'record' as const }));
    if (knows.length) out.push({ kind: 'ground', temper: 'recording', who: body, body, tech: 2, knows });
  }
  return out.filter((t) => t.knows.length > 0);
}
