// @file What each living thing (or its pack) thinks of others: opinions −7…+7 per group, added to its temperament.
//
// LIFE.md §13. Felt relation (0 enmity … 7 neutral … 14 friendship) = temperament + opinion − hunger while it lasts.
// Temperament toward the player crew is thing.relation (rolled at birth, never changes); toward any other group it
// follows from the seed. Opinions start at 0 (knows nothing), never fade, and only they are shared: in a pack there is
// one list, under the pack's number (thing.pack), so what happens to one member reaches all at once.
// They are part of the keyframe, not of motion (only the host's rules read them).
import type { GameState, GameStateThing } from './gameState';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import { thingTypes_FIXED, thingTypes_get, thingTypes_isGenerated } from './thingTypes';

export const lifeOpinion_RANGE = { most: 7, neutral: 7, max: 14 } as const;

export const lifeOpinion_TUNING = {
  /** Hunger from here on lowers what is felt for the crew by 1, and by 1 more every hungerStep. */
  desperateHunger: 60,
  hungerStep: 15,
  /** Suited visitors are far from home: they get desperate sooner. */
  visitorHunger: 20,
  /** Temperament toward other groups: neutral ± this. */
  spread: 2,
} as const;

/** Groups of alien species: this + the species' index (the same numbers as their models, gameCast_ALIEN). */
const ALIEN = 100;
/** Keys of the opinions map: who × this + the group it is about. */
const GROUPS = 4096;

/** Whom a thing belongs to: 0 the player crew, 1… other human missions, 100… a species; −1 nobody's. */
export function lifeOpinion_group(thing: GameStateThing): number {
  if (thingTypes_isGenerated(thing.type)) return ALIEN + thing.type - thingTypes_FIXED.length;
  const key = thingTypes_get(thing.type).key;
  if (key === 'astronaut' || key === 'egg' || key === 'otherRobot') return thing.species;
  return key === 'robot' ? 0 : -1;
}

/** Whose list a thing reads and writes: its pack's, or its own. */
function lifeOpinion_owner(thing: GameStateThing): number {
  return thing.pack || thing.id;
}

export function lifeOpinion_get(state: GameState, thing: GameStateThing, group: number): number {
  return state.opinions.get(lifeOpinion_owner(thing) * GROUPS + group) ?? 0;
}

/** What it feels for a group now, 0..14 (7 neutral). */
export function lifeOpinion_felt(state: GameState, thing: GameStateThing, group: number): number {
  const T = lifeOpinion_TUNING;
  let felt = lifeOpinion_get(state, thing, group);
  if (group === 0) {
    const visitor = thing.species === 1 && thingTypes_isGenerated(thing.type);
    const over = thing.hunger - (visitor ? T.visitorHunger : T.desperateHunger);
    felt += thing.relation - (over >= 0 ? Math.min(3, 1 + Math.floor(over / T.hungerStep)) : 0);
  } else {
    const own = lifeOpinion_group(thing);
    felt += lifeOpinion_RANGE.neutral + gameRandom_below(2 * T.spread + 1, state.header.seed, own, group, gameRandom_PURPOSE.opinion) - T.spread;
  }
  return Math.max(0, Math.min(lifeOpinion_RANGE.max, felt));
}

/** Something happened to it (or its pack): its opinion of a group changes for good. */
export function lifeOpinion_change(state: GameState, thing: GameStateThing, group: number, amount: number): void {
  if (group < 0 || group === lifeOpinion_group(thing)) return; // no opinion of its own kind
  const most = lifeOpinion_RANGE.most;
  lifeOpinion_set(state, lifeOpinion_owner(thing), group, Math.max(-most, Math.min(most, lifeOpinion_get(state, thing, group) + amount)));
}

/** Everyone of a group changes their opinion of another (a pack once): something was done to what is theirs. */
export function lifeOpinion_changeGroup(state: GameState, whose: number, group: number, amount: number): void {
  const done = new Set<number>();
  for (const thing of state.things.values()) {
    if (lifeOpinion_group(thing) !== whose || done.has(lifeOpinion_owner(thing))) continue;
    done.add(lifeOpinion_owner(thing));
    lifeOpinion_change(state, thing, group, amount);
  }
}

function lifeOpinion_set(state: GameState, who: number, group: number, value: number): void {
  if (value === 0) state.opinions.delete(who * GROUPS + group);
  else state.opinions.set(who * GROUPS + group, value);
}

/** Two opinions meet: a neutral one takes the other's; same sign, the stronger; opposite signs, the average toward 0. */
export function lifeOpinion_meet(a: number, b: number): number {
  if (a === 0 || b === 0) return a + b;
  if (a > 0 === b > 0) return Math.abs(a) >= Math.abs(b) ? a : b;
  return Math.trunc((a + b) / 2);
}

/** One owner's list as group → value. */
function lifeOpinion_list(state: GameState, who: number): Map<number, number> {
  const list = new Map<number, number>();
  for (const [key, value] of state.opinions) if (Math.floor(key / GROUPS) === who) list.set(key % GROUPS, value);
  return list;
}

/** `to` gets a copy of `from`'s list (a member leaving its pack, a child or an egg from its parent). Owners are thing ids or pack numbers. */
export function lifeOpinion_copy(state: GameState, from: number, to: number): void {
  if (from === to) return;
  lifeOpinion_forget(state, to);
  for (const [group, value] of lifeOpinion_list(state, from)) lifeOpinion_set(state, to, group, value);
}

/** Two lists become one, under `into`, group by group (lifeOpinion_meet). */
export function lifeOpinion_merge(state: GameState, a: number, b: number, into: number): void {
  const first = lifeOpinion_list(state, a);
  const second = lifeOpinion_list(state, b);
  lifeOpinion_forget(state, a);
  lifeOpinion_forget(state, b);
  for (const group of new Set([...first.keys(), ...second.keys()])) {
    lifeOpinion_set(state, into, group, lifeOpinion_meet(first.get(group) ?? 0, second.get(group) ?? 0));
  }
}

export function lifeOpinion_forget(state: GameState, who: number): void {
  for (const key of [...state.opinions.keys()]) if (Math.floor(key / GROUPS) === who) state.opinions.delete(key);
}

/** Drops the lists of the dead and of packs nobody is in. */
export function lifeOpinion_sweep(state: GameState): void {
  if (state.opinions.size === 0) return;
  const owners = new Set<number>();
  for (const thing of state.things.values()) owners.add(lifeOpinion_owner(thing));
  for (const key of [...state.opinions.keys()]) if (!owners.has(Math.floor(key / GROUPS))) state.opinions.delete(key);
}

/** The opinions as the keyframe carries them, and back. */
export function lifeOpinion_write(state: GameState): { who: number; toward: number; value: number }[] {
  return [...state.opinions].map(([key, value]) => ({ who: Math.floor(key / GROUPS), toward: key % GROUPS, value }));
}

export function lifeOpinion_read(state: GameState, list: readonly { who: number; toward: number; value: number }[]): void {
  state.opinions = new Map(list.map((o) => [o.who * GROUPS + o.toward, o.value]));
}
