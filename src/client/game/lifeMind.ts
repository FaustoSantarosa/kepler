// @file The one brain of everything that decides (LIFE.md §7b, §13, §14): animals, tied life and NPC astronauts score their options and do the best one.
//
// lifeMind_social gives the options they all share, toward any other group by what they feel for it (lifeOpinion):
// attack, chase, flee, follow, find their own kind, wander, stay. lifeBrain adds eating, lifeHumans and lifeCrew
// oxygen, home and ship. Integer scores; the highest wins (ties: the first), so every browser chooses the same.
// They act every `every` ticks (staggered by id) and hop on every `stride`-th act: walking is slower than acting.
import type { GameState, GameStateThing } from './gameState';
import { gameCrew_is } from './gameCrew';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import { gameWeapons_reach, gameWeapons_strike } from './gameWeapons';
import { hexGrid_distance2, hexGrid_ring } from './hexGrid';
import config from './lifeNpc.config.json';
import { lifeOpinion_felt, lifeOpinion_get, lifeOpinion_group } from './lifeOpinion';
import { lifeRelations_species } from './lifeRelations';
import type { LifeSpeciesDef } from './lifeSpecies';
import { lifeWalk_faceToward, lifeWalk_step } from './lifeWalk';
import { thingTypes_get, thingTypes_isGenerated } from './thingTypes';

/** thing.action. Append only (saves). */
export const lifeMind_ACTION = {
  idle: 0, wander: 1, eat: 2, flee: 3, attack: 4, follow: 5, home: 6, help: 7, take: 8, approach: 9, pack: 10, chase: 11, board: 12, forage: 13,
  /** Robots (lifeRobots): fit a loose robot part to itself; go toward the nearest one. */
  fitPart: 14, seekPart: 15,
  /** Robots: craft a part with the laser (gameRobotCraft), pick up a material, go home to charge until full (gameRobotCharge). */
  craft: 16, gather: 17, recharge: 18, selfCraft: 19,
  /** Robots with a radiation sensor (lifeRobotsSearch): get the uranium it sees; look for some in the caves. */
  grabUranium: 20, searchUranium: 21,
  /** NPC astronauts (lifeParts): go for a loose robot part; take the one in hand to a robot and fit it. */
  fetchPart: 22, assemble: 23,
  /** Robots: mend the crew ship; cut a rock too big to load with the laser; go for a material it needs, or the nearest iron. */
  mend: 24, cut: 25, seekMaterial: 26, seekIron: 27,
  /** Robots answering a flare (lifeRobotsRescue): take a tank; look for one; carry it to whoever fired. */
  fetchTank: 28, searchTank: 29, bringTank: 30,
  /** Animals: stepped out of an astronaut's way (lifeMakeWay). */
  makeWay: 31,
  /** Robots: mend an astronaut's suit (gameRobotSuit). */
  mendSuit: 32,
  /** The crew's robot: lay its dome's foundations, or bring it what it lacks (gameDomeSite); make a weapon because it can. */
  dome: 33, craftWeapon: 34,
  /** Robots: look for materials from place to place (lifeRobotsScout). */
  scout: 35,
  /** From here on, what its ecosystem has it do: this + the act's place in ecoDeed_ACTS (gameNatureActs). */
  nature: 40,
} as const;

/**
 * Numbers in lifeNpc.config.json, `mind` (NPC lab). senseRings = how far an individual notices others (its own kind: anywhere
 * on the planet); it attacks at a felt relation of attackBelow or less and follows at followAbove or more; tied life acts
 * every tiedEvery ticks (it only stings); wandering scores up to 9 more than its number.
 */
export const lifeMind_TUNING = config.mind;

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

/** Hops between two cells, by distance; but 1 only for a true neighbor (cells differ in size: one a corner away may lie as near). */
export function lifeMind_hops(state: GameState, a: number, b: number): number {
  const hops = Math.round(Math.sqrt(hexGrid_distance2(state.grid, a, b) / 256));
  if (hops === 0 || hops > 2) return hops;
  const { neighbors, neighborCount } = state.grid;
  for (let n = 0; n < neighborCount[a]; n++) if (neighbors[a * 6 + n] === b) return 1;
  return 2;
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
  if (!mind.tied) options.push({ action: A.wander, score: T.scores.wander + gameRandom_below(10, state.header.seed, state.header.tick, thing.id, gameRandom_PURPOSE.behavior) });
  options.push({ action: A.idle, score: T.scores.idle });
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
    if (hops <= (hate > 0 ? gameWeapons_reach(state, thing) : 1) && hate > 0 && (!mind.tied || lifeOpinion_get(state, thing, group) < 0)) options.push({ action: A.attack, score: hate * 15 + mind.anger * 5 + (thing.hunger > 70 ? 20 : 0), to: other });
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

/**
 * Remembers what it does and to whom. Someone else to go to, or away from: the way round an obstacle it was on ends there, since
 * that is measured by how far the old one was (lifeWalk_follow); it would walk in circles, never near enough to the new one.
 */
export function lifeMind_aim(thing: GameStateThing, action: number, target: number): void {
  const flee = lifeMind_ACTION.flee;
  if (thing.target !== target || (thing.action === flee) !== (action === flee)) thing.following = 0;
  thing.action = action;
  thing.target = target;
}

/** Does a shared option (and remembers it on the thing). False for actions only its own kind of brain knows. */
export function lifeMind_perform(state: GameState, thing: GameStateThing, mind: LifeMind, option: LifeMindOption): boolean {
  const A = lifeMind_ACTION;
  const to = option.to;
  lifeMind_aim(thing, option.action, to?.id ?? 0);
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
        gameWeapons_strike(state, thing, to, mind.bite, lifeMind_hops(state, thing.cell, to.cell) > 1, mind.every);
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
