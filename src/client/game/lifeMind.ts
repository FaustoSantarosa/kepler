// @file The one brain of everything that decides (LIFE.md §7b, §13, §14): animals, tied life and NPC astronauts score their options and do the best one.
//
// lifeMind_social gives the options they all share, toward any other group by what they feel for it (lifeOpinion):
// attack, chase, flee, follow, find their own kind, wander, stay. lifeBrain adds eating, lifeHumans and lifeCrew
// oxygen, home and ship. Integer scores; the highest wins (ties: the first), so every browser chooses the same.
// They act every `every` ticks (staggered by id) and hop on every `stride`-th act: walking is slower than acting.
import type { GameState, GameStateThing } from './gameState';
import { gameCrew_is } from './gameCrew';
import { gameHands_hit } from './gameHands';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import { hexGrid_distance2, hexGrid_ring } from './hexGrid';
import { lifeOpinion_felt, lifeOpinion_get, lifeOpinion_group } from './lifeOpinion';
import { lifeRelations_species } from './lifeRelations';
import type { LifeSpeciesDef } from './lifeSpecies';
import { lifeWalk_faceToward, lifeWalk_step } from './lifeWalk';
import { thingTypes_get, thingTypes_isGenerated } from './thingTypes';

/** thing.action. Append only (saves). */
export const lifeMind_ACTION = {
  idle: 0, wander: 1, eat: 2, flee: 3, attack: 4, follow: 5, home: 6, help: 7, take: 8, approach: 9, pack: 10, chase: 11, board: 12, forage: 13,
} as const;

export const lifeMind_TUNING = {
  /** How far (rings) an individual notices others (its own kind: anywhere on the planet). */
  senseRings: 5,
  /** Felt relation at or below which it attacks; at or above which it follows. */
  attackBelow: 3,
  followAbove: 10,
  /** Tied life acts this often (it only stings). */
  tiedEvery: 20,
} as const;

/** What the brain needs to know about whoever thinks. */
export interface LifeMind {
  level: number;
  tied: boolean;
  anger: number;
  gregarity: number;
  bite: number;
  /** Acts every this many ticks; hops on every stride-th act. */
  every: number;
  stride: number;
  /** Felt relation toward humans / anyone else at or below which it runs (unless its anger is 4 or more). */
  fleeCrew: number;
  fleeOthers: number;
  species?: LifeSpeciesDef;
}

export interface LifeMindOption {
  action: number;
  score: number;
  to?: GameStateThing;
}

/** Other missions' people: they stand their ground, and stay near home rather than in packs. */
const PEOPLE: LifeMind = { level: 3, tied: false, anger: 4, gregarity: 2, bite: 1, every: 6, stride: 2, fleeCrew: 0, fleeOthers: 4 };
/** NPC crew mates walk at a player's pace, stay with the players and run from danger. */
const MATE: LifeMind = { level: 3, tied: false, anger: 3, gregarity: 0, bite: 1, every: 5, stride: 1, fleeCrew: 0, fleeOthers: 4 };

export function lifeMind_of(state: GameState, thing: GameStateThing): LifeMind | undefined {
  if (thingTypes_get(thing.type).key === 'astronaut') return gameCrew_is(thing) ? MATE : PEOPLE;
  const species = lifeRelations_species(state, thing);
  return species && {
    level: species.intelligence, tied: species.tied, anger: species.anger, gregarity: species.gregarity, bite: species.bite,
    every: species.tied ? lifeMind_TUNING.tiedEvery : Math.max(1, species.moveEvery), stride: 2, fleeCrew: 6, fleeOthers: 4, species,
  };
}

/** Its turn to act this tick. */
export function lifeMind_acts(state: GameState, thing: GameStateThing, mind: LifeMind): boolean {
  return (state.header.tick + thing.id) % mind.every === 0;
}

/** Everyone who can be met on the entered planet: astronauts and life that moves, in id order. */
export function lifeMind_beings(state: GameState): GameStateThing[] {
  const list: GameStateThing[] = [];
  for (const thing of state.things.values()) {
    if (thing.holder !== 0 || thing.body !== state.here || thing.health <= 0) continue;
    const type = thingTypes_get(thing.type);
    if (type.key === 'astronaut' || (thingTypes_isGenerated(thing.type) && !type.tied)) list.push(thing);
  }
  return list;
}

/** Approximate hop count between two cells (adjacent ≈ 1). */
export function lifeMind_hops(state: GameState, a: number, b: number): number {
  return Math.round(Math.sqrt(hexGrid_distance2(state.grid, a, b) / 256));
}

/** The nearest being on its layer that passes the test, and how far. */
export function lifeMind_nearest(
  state: GameState, thing: GameStateThing, beings: readonly GameStateThing[], rings: number, test: (other: GameStateThing) => boolean,
): { thing: GameStateThing; hops: number } | undefined {
  let best: { thing: GameStateThing; hops: number } | undefined;
  for (const other of beings) {
    if (other.id === thing.id || other.layer !== thing.layer || other.health <= 0 || !test(other)) continue;
    const hops = lifeMind_hops(state, thing.cell, other.cell);
    if (hops <= rings && (!best || hops < best.hops)) best = { thing: other, hops };
  }
  return best;
}

/** The options everyone has: staying, wandering, its own kind, and those it hates, fears or likes within sense range. */
export function lifeMind_social(state: GameState, thing: GameStateThing, mind: LifeMind, beings: readonly GameStateThing[]): LifeMindOption[] {
  const T = lifeMind_TUNING;
  const A = lifeMind_ACTION;
  const options: LifeMindOption[] = [];
  if (!mind.tied) options.push({ action: A.wander, score: 10 + gameRandom_below(10, state.header.seed, state.header.tick, thing.id, gameRandom_PURPOSE.behavior) });
  options.push({ action: A.idle, score: 8 });
  const own = lifeOpinion_group(thing);
  for (const other of beings) {
    if (other.id === thing.id || other.layer !== thing.layer || other.health <= 0) continue;
    const group = lifeOpinion_group(other);
    if (group === own) continue;
    const hops = lifeMind_hops(state, thing.cell, other.cell);
    if (hops > (mind.tied ? 1 : T.senseRings)) continue;
    const felt = lifeOpinion_felt(state, thing, group);
    const hate = T.attackBelow + 1 - felt;
    // Tied life only stings those it has learned to hate, not by temper.
    if (hops <= 1 && hate > 0 && (!mind.tied || lifeOpinion_get(state, thing, group) < 0)) options.push({ action: A.attack, score: hate * 15 + mind.anger * 5 + (thing.hunger > 70 ? 20 : 0), to: other });
    if (mind.tied) continue;
    const fear = (group === 0 ? mind.fleeCrew : mind.fleeOthers) + 1 - felt;
    if (hops <= 2 && fear > 0 && mind.anger < 4) options.push({ action: A.flee, score: fear * 10, to: other });
    if (hops > 1 && hate > 0 && thing.pack) options.push({ action: A.chase, score: 15 + hate * 5, to: other }); // a pack hunts together
    if (hops > 1 && felt >= T.followAbove && thingTypes_get(other.type).key === 'astronaut') options.push({ action: A.follow, score: felt * 3, to: other });
  }
  if (!mind.tied && mind.gregarity > 0) {
    // Stronger the farther its kind is, weaker with hunger (packs spread out to feed).
    const kin = lifeMind_nearest(state, thing, beings, Infinity, (other) => lifeOpinion_group(other) === own);
    if (kin && kin.hops > 2) options.push({ action: A.pack, score: Math.floor((Math.min(35, mind.gregarity * 3 + kin.hops) * (100 - Math.floor(thing.hunger / 2))) / 100), to: kin.thing });
  }
  return options;
}

export function lifeMind_best(options: readonly LifeMindOption[]): LifeMindOption {
  let best = options[0];
  for (const option of options) if (option.score > best.score) best = option;
  return best;
}

/** Does a shared option (and remembers it on the thing). False for actions only its own kind of brain knows. */
export function lifeMind_perform(state: GameState, thing: GameStateThing, mind: LifeMind, option: LifeMindOption): boolean {
  const A = lifeMind_ACTION;
  const to = option.to;
  thing.action = option.action;
  thing.target = to?.id ?? 0;
  switch (option.action) {
    case A.idle: return true;
    case A.wander: {
      const near = hexGrid_ring(state.grid, thing.cell, 1);
      lifeMind_walk(state, thing, mind, near[gameRandom_below(near.length, state.header.seed, state.header.tick, thing.id + 7, gameRandom_PURPOSE.behavior)]);
      return true;
    }
    case A.flee:
      if (to) lifeMind_walk(state, thing, mind, to.cell, -1);
      return true;
    case A.follow: case A.pack: case A.chase: case A.home: case A.approach:
      if (to) lifeMind_walk(state, thing, mind, to.cell);
      return true;
    case A.attack:
      if (to) {
        thing.facing = lifeWalk_faceToward(state, thing, to.cell);
        gameHands_hit(state, thing, to, mind.bite);
      }
      return true;
    default: return false;
  }
}

/** One hop toward (or away from) a cell, on the acts it hops on. */
export function lifeMind_walk(state: GameState, thing: GameStateThing, mind: LifeMind, cell: number, sign: 1 | -1 = 1): void {
  if (mind.tied || Math.floor((state.header.tick + thing.id) / mind.every) % mind.stride !== 0) return;
  lifeWalk_step(state, thing, mind.species, cell, sign);
}

/** Ticks one of its hops lasts (for drawing). */
export function lifeMind_hopTicks(mind: LifeMind): number {
  return mind.every * mind.stride;
}
