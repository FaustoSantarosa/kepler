// @file The history told in the game (decision 0086): whoever knows a part of it (a people, stranded astronauts, their robots, things that keep a record) tells it line by line to the crew member who asks (gameTalk).
//
// Event `tell`: speaker, teller (its place in the history's list), line (0 = greeting, then one per event it knows, last
// its offer); every browser puts it into words in its own language (app/appTales). How far each got: nature.told.
// A book, a black box and a dead robot's computation system are drawn as such (gameTales_drawn). Placeholders: every other
// record is one plain thing (painting, carving, layers of the ground); nobody can be asked or answered yet; what a teller does once it has told all is only the change of heart.
import { chronicleCycle_last } from '../story/chronicleCycle';
import type { ChronicleTypesTeller } from '../story/chronicleTypes';
import { gameBoss_SPECIES, gameBoss_silences } from './gameBoss';
import { gameCast_ALIEN, gameCast_GONE } from './gameCast';
import { gameCave_opening } from './gameCave';
import { gameColony_GROUP } from './gameColony';
import { gameEvents_KIND } from './gameEvents';
import { gamePast_CONFIG, gamePast_chronicle } from './gamePast';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import { gameShip_find } from './gameShip';
import type { GameState, GameStateThing } from './gameState';
import { gameState_blocked, gameState_event, gameState_spawn } from './gameState';
import { gameStoryPlan_all, gameStoryPlan_num, gameStoryPlan_of } from './gameStoryPlan';
import { gameTalesText_line } from './gameTalesText';
import { gameWorld_underSea } from './gameWorld';
import { hexGrid_ring } from './hexGrid';
import { lifeOpinion_change, lifeOpinion_felt } from './lifeOpinion';
import { thingTypes_get, thingTypes_id } from './thingTypes';

const TUNING = {
  /** Ticks whoever told a line stays where it is, for the next one. */
  pause: 160,
  /** The living tell only those they feel at least this for (0–14, 7 neutral). */
  trust: 6,
  /** Records lie this many rings from the ship at most (elsewhere than its planet: anywhere). */
  recordRings: 14,
} as const;

const LIVING = ['people', 'astronaut', 'robot', 'book', 'archive', 'lesson', 'errand'];
/** Notes left for whoever lands (gameClue) lie this near the ship: the first thing the crew finds. */
const CLUE_RINGS = 6;
const CLUE_WIDEST = 40;

let cache: { run: unknown; tellers: Map<string, number[]>; records: Set<number> } = { run: null, tellers: new Map(), records: new Set() };

function gameTales_key(thing: GameStateThing): string {
  return thingTypes_get(thing.type).key === 'record' ? `record:${thing.value}` : `${thing.type}:${thing.species}`;
}

/** Which tellers speak through which things (gameTales_key), in the order they do; and those that need a record to do it. */
function gameTales_tellers(state: GameState): typeof cache {
  const run = gameStoryPlan_of(state);
  if (cache.run === run) return cache;
  const tellers = new Map<string, number[]>();
  const records = new Set<number>();
  gamePast_chronicle(state.system, state.past).tellers.forEach((teller, i) => {
    const who = teller.who.id;
    let keys: string[] = [];
    if (gameTales_lives(teller)) {
      const people = state.species.find((s) => s.societies?.includes(who));
      const group = gameTales_group(state, who);
      // How life works (gameCycle) is explained by the robot itself.
      if (people && teller.kind === 'lesson') keys = [`${thingTypes_id('otherRobot')}:${gameCast_ALIEN + people.index}`];
      else if (people) keys = [0, 1, gameBoss_SPECIES].map((suited) => `${thingTypes_id(people.typeKey)}:${suited}`);
      else if (group >= 0) keys = [`${thingTypes_id(teller.kind === 'astronaut' ? 'astronaut' : 'otherRobot')}:${group}`];
    }
    if (!keys.length && teller.kind !== 'lesson' && teller.kind !== 'errand') {
      records.add(i);
      keys = [`record:${i}`];
    }
    for (const key of keys) tellers.set(key, [...(tellers.get(key) ?? []), i]);
  });
  cache = { run, tellers, records };
  return cache;
}

/** The group of a mission's people and things, or of the species a people belongs to (gameCast); -1 = none in this run. */
export function gameTales_group(state: GameState, who: number): number {
  const run = gameStoryPlan_of(state);
  const crew = gameStoryPlan_all(run, 'crew').find((e) => e.facts.chronicle === who);
  if (crew) return gameColony_GROUP.otherCrew + gameStoryPlan_num(crew, 'index');
  if (run.game.facts.colonyMission === who) return gameColony_GROUP.colony;
  const species = state.species.find((s) => s.societies?.includes(who));
  return species ? gameCast_ALIEN + species.index : -1;
}

function gameTales_lives(teller: ChronicleTypesTeller): boolean {
  return LIVING.includes(teller.kind) && ['people', 'mission'].includes(teller.who.type);
}

/** Puts the records of the entered planet on it, once, when it is first populated. */
export function gameTales_populate(state: GameState): void {
  const ship = gameShip_find(state);
  const { records } = gameTales_tellers(state);
  const near = ship && ship.body === state.here ? hexGrid_ring(state.grid, ship.cell, TUNING.recordRings) : null;
  const close = ship && near ? hexGrid_ring(state.grid, ship.cell, CLUE_RINGS) : null;
  gamePast_chronicle(state.system, state.past).tellers.forEach((teller, i) => {
    if (!records.has(i) || teller.body?.facts.bodyIndex !== state.planet.bodyIndex) return;
    const around = near && teller.clue ? close : near;
    // The notes always find a place: near, or else on the nearest ground there is.
    const wide = ship && teller.clue && near ? hexGrid_ring(state.grid, ship.cell, CLUE_WIDEST) : [];
    for (let attempt = 0; attempt < 60 + wide.length; attempt++) {
      const pick = gameRandom_below(around?.length ?? state.grid.cellCount, state.header.seed, i, 9000 + attempt, gameRandom_PURPOSE.colony);
      const cell = attempt >= 60 ? wide[attempt - 60] : around ? around[pick] : pick;
      if (gameState_blocked(state, 1, cell, 0) || gameCave_opening(state, cell) || gameWorld_underSea(state, cell)) continue;
      gameState_spawn(state, thingTypes_id('record'), cell, { value: i });
      return;
    }
  });
}

/** Every teller that speaks through this thing here, in the order they do. */
export function gameTales_mine(state: GameState, thing: GameStateThing): number[] {
  const list = gamePast_chronicle(state.system, state.past).tellers;
  const mine = gameTales_tellers(state).tellers.get(gameTales_key(thing)) ?? [];
  if (gameBoss_silences(state, thing)) return [];
  if (thingTypes_get(thing.type).key === 'record') return mine; // wherever it was taken
  return mine.filter((i) => list[i].who.type !== 'people' || list[i].body?.facts.bodyIndex === state.planet.bodyIndex);
}

/** The nearest teller before (step -1) or after (1) this one, through the same thing, that has told something; -1 = none. */
export function gameTales_beside(state: GameState, thing: GameStateThing, teller: number, step: -1 | 1): number {
  const mine = gameTales_mine(state, thing);
  for (let i = mine.indexOf(teller) + step; i >= 0 && i < mine.length; i += step) if (gameTales_told(state, mine[i]) > 0) return mine[i];
  return -1;
}

/** The teller of a record told to its end, to be read or heard again; -1 = none, or not a record. */
export function gameTales_again(state: GameState, thing: GameStateThing): number {
  if (thingTypes_get(thing.type).key !== 'record') return -1;
  return gameTales_mine(state, thing).find((i) => gameTales_told(state, i) > 0) ?? -1;
}

/** The teller that would speak now through this thing (its place in the history's list), or −1: none, all told, or no trust. */
export function gameTales_next(state: GameState, thing: GameStateThing): number {
  const { nature } = state;
  if (!nature) return -1;
  const list = gamePast_chronicle(state.system, state.past).tellers;
  const teller = gameTales_mine(state, thing).find((i) => gameTales_worded(state, i, gameTales_told(state, i)) >= 0);
  if (teller === undefined) return -1;
  const { kind, temper } = list[teller];
  // Who means harm tells first: that is what sets it off.
  const wary = ['people', 'astronaut', 'book'].includes(kind) && (gamePast_CONFIG.telling[temper]?.bond ?? 0) >= 0;
  return wary && lifeOpinion_felt(state, thing, 0) < TUNING.trust ? -1 : teller;
}

/** Its next line; after the last one its heart changes. Whoever tells stays a while (gameNatureThings). */
export function gameTales_tell(state: GameState, thing: GameStateThing, teller: number): void {
  const { nature } = state;
  if (!nature) return;
  const who = gamePast_chronicle(state.system, state.past).tellers[teller];
  const bond = gamePast_CONFIG.telling[who.temper]?.bond ?? 0;
  const line = gameTales_worded(state, teller, gameTales_told(state, teller));
  if (line < 0) return;
  nature.told.set(teller, line + 1);
  nature.quiet = state.header.tick + TUNING.pause;
  gameState_event(state, gameEvents_KIND.tell, thing.id, teller, line);
  if (bond && gameTales_worded(state, teller, line + 1) < 0) lifeOpinion_change(state, thing, 0, bond);
}

/** The first line from this one on (or back, step -1) that has words: some have no greeting (layers of the ground, some black boxes) or no offer (books, archives). -1 = none. */
export function gameTales_worded(state: GameState, teller: number, line: number, step: -1 | 1 = 1): number {
  const last = chronicleCycle_last(gamePast_chronicle(state.system, state.past).tellers[teller]);
  for (let i = line; i >= 0 && i <= last; i += step) if (gameTalesText_line(state, teller, i, 'en')) return i;
  return -1;
}

/** How many of its lines this teller has told (with the empty ones before them). */
export function gameTales_told(state: GameState, teller: number): number {
  return state.nature?.told.get(teller) ?? 0;
}

/** A line it already told, again: nothing changes. */
export function gameTales_repeat(state: GameState, thing: GameStateThing, teller: number, line: number): void {
  gameState_event(state, gameEvents_KIND.tell, thing.id, teller, line);
}

/** How one asks for the line after this one (ui/uiText verb_…): a record's next page or entry; of the living and robots, what happened after or before that. */
export function gameTales_step(state: GameState, teller: number, line: number, next: number): string {
  const { tellers, events } = gamePast_chronicle(state.system, state.past);
  const { kind, knows } = tellers[teller];
  if (kind === 'book' || kind === 'treatise' || kind === 'clue') return 'talkPage';
  if (kind === 'lesson') return 'talkOn';
  if (kind === 'blackBox' || kind === 'deadRobot' || kind === 'archive') return 'talkEntry';
  if (next > knows.length) return 'talkMore';
  const [last, then] = [knows[line - 1], knows[next - 1]].map((k) => (k ? events[k.event].minute : -1));
  if (last < 0 || last === then) return 'talkOn';
  return then > last ? 'talkAfter' : 'talkBefore';
}

/** A guest heard a line: what is left to tell stays right between keyframes. */
export function gameTales_heard(state: GameState, teller: number, line: number): void {
  state.nature?.told.set(teller, Math.max(state.nature.told.get(teller) ?? 0, line + 1));
}

/** A record that is a book: drawn as one, and read instead of listened to. */
export function gameTales_isBook(state: GameState, thing: GameStateThing): boolean {
  return gameTales_drawn(state, thing).key === 'book';
}

/** A book, a black box or a dead robot: something to take or to read. */
export function gameTales_isObject(state: GameState, thing: GameStateThing): boolean {
  return thingTypes_get(thing.type).key === 'record' && gameTales_drawn(state, thing).key !== 'record' && gameTales_drawn(state, thing).key !== 'immortal';
}

/** Whether an alien people (or an immortal) made this record: its words need a translator. */
export function gameTales_isAlien(state: GameState, thing: GameStateThing): boolean {
  if (thingTypes_get(thing.type).key !== 'record') return false;
  const teller = gamePast_chronicle(state.system, state.past).tellers[thing.value];
  return teller?.clue ? teller.clue.author !== 'probe' : ['people', 'immortal'].includes(teller?.who.type ?? '');
}

/** What an immortal was before: its place is its model (renderImmortal). */
const FORMS = ['astronaut', 'alien', 'animal', 'robot'];

/** What a record is drawn as (renderShapes), and in whose design (group): each people's and mission's books are their own; a black box and a dead robot are their makers' computation system, its lights black or lit. */
export function gameTales_drawn(state: GameState, thing: GameStateThing): { key: string; group: number } {
  const { key } = thingTypes_get(thing.type);
  const teller = key === 'record' ? gamePast_chronicle(state.system, state.past).tellers[thing.value] : undefined;
  if (teller?.clue?.author === 'probe') return { key: 'deadRobot', group: gameCast_GONE + teller.who.id }; // its lights are still on
  if (teller?.kind === 'immortal') return { key: 'immortal', group: Math.max(0, FORMS.indexOf(String(teller.who.facts.form))) };
  if (teller?.kind === 'book' || teller?.kind === 'treatise' || teller?.kind === 'clue') return { key: 'book', group: gameTales_maker(state, teller.who.id) };
  if (teller?.kind !== 'blackBox' && teller?.kind !== 'deadRobot') return { key, group: 0 };
  return { key: teller.kind, group: gameTales_maker(state, teller.who.id) };
}

/** Whose design a record has: a group of the run with robots of its own, or, for those long gone, one only records have. */
function gameTales_maker(state: GameState, who: number): number {
  const group = gameTales_group(state, who);
  const species = group >= gameCast_ALIEN ? state.species.find((s) => gameCast_ALIEN + s.index === group) : undefined;
  return group < 0 || (group >= gameCast_ALIEN && !species?.assets.robotSeed) ? gameCast_GONE + who : group;
}
