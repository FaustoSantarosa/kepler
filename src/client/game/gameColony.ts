// @file Other humans (VISION.md §1, §6; ROADMAP phase 10): the colony and other crews by the crew's arrival time, a new crew landing.
//
// The time-space anomaly decides WHEN the crew arrived: before the colony (none yet), during it (a living colony), or
// long after it (a ruin with a few desperate survivors). Other crews may already be stranded somewhere, and a new human
// crew may land during the run. All of it is the story's (arrival, humans and run stages of the story graph, rolled
// after the world and its life: gameStoryPlan), so nothing extra is stored but the NPC astronauts themselves and the
// minute the new crew landed (header.newCrew).
// NPC astronauts are astronaut things that are not a player's; thing.species holds their group (gameColony_GROUP),
// thing.relation their relation to the player crew, thing.hunger their desperation. Their behavior is in lifeHumans.ts.
import type { GameState, GameStateThing } from './gameState';
import { gameState_SLOT, gameState_blocked, gameState_event, gameState_remove, gameState_setHolder, gameState_spawn } from './gameState';
import { gameColonySite_beside, gameColonySite_clear, gameColonySite_clearSite, gameColonySite_find } from './gameColonySite';
import { gameDifficulty_dislike } from './gameDifficulty';
import { gameEvents_KIND } from './gameEvents';
import { gameRandom_PURPOSE, gameRandom_below, gameRandom_range } from './gameRandom';
import { gameStoryPlan_all, gameStoryPlan_body, gameStoryPlan_num, gameStoryPlan_of, gameStoryPlan_text } from './gameStoryPlan';
import { gameRobot_PHRASE } from './gameRobot';
import { gameRobotCharge_NEW } from './gameRobotCharge';
import { gameShipDevices_start } from './gameShipDevices';
import { gameWorld_FULL } from './gameWorld';
import { hexGrid_ring } from './hexGrid';
import { gameCrew_is } from './gameCrew';
import { lifeOpinion_change } from './lifeOpinion';
import { gameCave_opening } from './gameCave';
import { thingTypes_get, thingTypes_id } from './thingTypes';

/** When the crew arrived, relative to the colony. */
export const gameColony_ERA = { before: 0, during: 1, after: 2 } as const;
/** thing.species of NPC astronauts (and of their base / ship): which group they belong to. 0 = the player crew. */
export const gameColony_GROUP = { colony: 1, otherCrew: 2, newCrew: 5 } as const;
/** Radio lines at the start (event radio, a). */
export const gameColony_RADIO = { noColony: 0, colony: 1, ruin: 2, otherCrew: 3 } as const;

export const gameColony_TUNING = {
  /** Ruined base health (below half = not breathable); the story's `ruinHealth` when set. */
  ruinHealth: 4,
  /** A new crew lands this many rings from a crew member (story `newCrewRings` sets the outer ring). */
  newCrewRings: [10, 16] as const,
  /** Starting relation of humans to the player crew (7 neutral) before difficulty; ruin survivors start lower. */
  humanRelation: 9,
  ruinRelationDrop: 3,
  /** Landing severity (0..3) a ruined colony's ship counts as. */
  ruinShipDamage: 3,
  /** Desperation (hunger) grows once a group has been here this many minutes, by this much per story minute. */
  settleMinutes: 20,
  desperationPerMinute: 2,
} as const;

export interface GameColonyCrew {
  /** Body index + 1. */
  body: number;
  /** Minutes before the player crew's arrival. */
  ago: number;
  group: number;
  /** Their robot built a dome by their ship (story `crewMissionAssets`: chance = minutes stranded %). */
  dome: boolean;
  size: number;
  /** How bad their landing was, 0..3: what is broken in their ship (gameShipDevices_start). */
  shipDamage: number;
  /** Its robot still works (0 = none). */
  robots: number;
}

export interface GameColonyPlan {
  era: number;
  /** Body index + 1 of the colony (0 = none: before it existed). */
  colonyBody: number;
  colonyAgo: number;
  crews: GameColonyCrew[];
  /** Colonists (living colony) or survivors (ruin). */
  colonyPeople: number;
  /** Story minute a new crew lands (0 = never), how many, whether it crash-lands (how badly, hurt per person). */
  newCrewMinute: number;
  newCrewSize: number;
  newCrewCrash: boolean;
  newCrewShipDamage: number;
  newCrewHurt: number;
}

const ERAS: Record<string, number> = { before: gameColony_ERA.before, during: gameColony_ERA.during, after: gameColony_ERA.after };

/** Everything about other humans, from the story. */
export function gameColony_plan(state: GameState): GameColonyPlan {
  const run = gameStoryPlan_of(state);
  const game = run.game;
  const gameColony_num = (fact: string) => gameStoryPlan_num(game, fact);
  const era = ERAS[gameStoryPlan_text(game, 'era')] ?? gameColony_ERA.before;
  const crews: GameColonyCrew[] = gameStoryPlan_all(run, 'crew').map((crew) => ({
    body: gameStoryPlan_body(crew, 'body') + 1,
    ago: gameStoryPlan_num(crew, 'ago'),
    group: gameColony_GROUP.otherCrew + gameStoryPlan_num(crew, 'index'),
    dome: gameStoryPlan_num(crew, 'hasDome') === 1,
    size: gameStoryPlan_num(crew, 'size'),
    shipDamage: gameStoryPlan_num(crew, 'shipDamage'),
    robots: gameStoryPlan_num(crew, 'robots'),
  }));
  const lands = gameStoryPlan_text(game, 'newCrew') === 'lands';
  return {
    era,
    colonyBody: era === gameColony_ERA.before ? 0 : gameStoryPlan_body(game, 'colony') + 1,
    colonyAgo: gameColony_num('colonyAgo'),
    crews,
    colonyPeople: era === gameColony_ERA.after ? gameColony_num('survivors') : gameColony_num('colonists'),
    newCrewMinute: lands ? gameColony_num('newCrewMinute') : 0,
    newCrewSize: gameColony_num('newCrewSize'),
    newCrewCrash: gameStoryPlan_text(game, 'newCrewLanding') === 'crash',
    newCrewShipDamage: gameColony_num('newCrewShipDamage'),
    newCrewHurt: gameColony_num('newCrewHurt'),
  };
}

/** Minutes a group has been stranded at this story minute (the new crew counts from its landing; a living colony never). */
export function gameColony_minutesHere(state: GameState, plan: GameColonyPlan, group: number, minute: number): number {
  if (group === gameColony_GROUP.colony) return plan.era === gameColony_ERA.after ? plan.colonyAgo + minute : 0;
  if (group === gameColony_GROUP.newCrew) return state.header.newCrew ? minute - state.header.newCrew : 0;
  return (plan.crews.find((c) => c.group === group)?.ago ?? 0) + minute;
}

/** Whether a thing is an NPC astronaut of another mission (not of the player crew). */
export function gameColony_isNpc(thing: GameStateThing): boolean {
  return thingTypes_get(thing.type).key === 'astronaut' && !gameCrew_is(thing);
}

/** The base (first) or ship an NPC group lives at, on the NPC's planet. */
export function gameColony_home(state: GameState, npc: GameStateThing): GameStateThing | undefined {
  const gameColony_find = (type: number) => [...state.things.values()].find((t) => t.type === type && t.species === npc.species && t.body === npc.body);
  return gameColony_find(thingTypes_id('base')) ?? gameColony_find(thingTypes_id('otherShip'));
}

/** A mission's second structure (the colony's ship, a stranded crew's dome) 6–9 rings from the first. */
function gameColony_beside(state: GameState, home: GameStateThing, key: string, group: number, salt: number): GameStateThing | null {
  const cell = gameColonySite_beside(state, home, salt);
  if (cell < 0) return null;
  gameColonySite_clearSite(state, cell);
  return gameState_spawn(state, thingTypes_id(key), cell, { species: group });
}

/** Puts the colony and the other crews that live on the entered planet (once, when it is first populated). */
export function gameColony_populate(state: GameState): void {
  const plan = gameColony_plan(state);
  const T = gameColony_TUNING;
  const body = state.here;
  const salt = body * 1000;
  if (plan.colonyBody === body) {
    const cell = gameColonySite_find(state, salt + 1);
    if (cell >= 0) {
      const ruin = plan.era === gameColony_ERA.after;
      gameColonySite_clearSite(state, cell);
      const base = gameState_spawn(state, thingTypes_id('base'), cell, { species: gameColony_GROUP.colony });
      if (ruin) base.health = gameStoryPlan_num(gameStoryPlan_of(state).game, 'ruinHealth') || T.ruinHealth;
      const ship = gameColony_beside(state, base, 'otherShip', gameColony_GROUP.colony, salt + 4); // before the people and supplies around the dome
      if (ship) gameShipDevices_start(state, ship, state.header.difficulty, ruin ? T.ruinShipDamage : 0, 3);
      if (gameStoryPlan_num(gameStoryPlan_of(state).game, 'colonyRobot')) gameColony_robot(state, ship ?? base, gameColony_GROUP.colony);
      gameColony_people(state, base, gameColony_GROUP.colony, plan.colonyPeople, ruin ? plan.colonyAgo : 0, ruin ? -T.ruinRelationDrop : 0); // a living colony is not desperate
      const supplies = ruin ? ['beam', 'beam', 'copper', 'tank'] : ['tank', 'tank', 'tank', 'battery', 'battery', 'fruit', 'fruit', 'fruit'];
      gameColony_scatter(state, base, supplies, ruin ? 0 : gameWorld_FULL.oxygen, salt + 3);
    }
  }
  for (const crew of plan.crews) {
    if (crew.body !== body) continue;
    const cell = gameColonySite_find(state, salt + 10 * crew.group);
    if (cell < 0) continue;
    gameColonySite_clearSite(state, cell);
    const ship = gameState_spawn(state, thingTypes_id('otherShip'), cell, { species: crew.group });
    gameShipDevices_start(state, ship, state.header.difficulty, crew.shipDamage, 3); // same landing rules as the crew's ship
    if (crew.dome) gameColony_beside(state, ship, 'base', crew.group, salt + 13 * crew.group); // their home, so their people gather there
    if (crew.robots) gameColony_robot(state, ship, crew.group);
    gameColony_people(state, ship, crew.group, crew.size, crew.ago, 0);
  }
}

/** A mission's robot (or an alien species'), its group's model, by a structure (ring 3, first free cell in neighbor order). */
export function gameColony_robot(state: GameState, home: GameStateThing, group: number): GameStateThing | null {
  const near = new Set(hexGrid_ring(state.grid, home.cell, 2));
  const cell = hexGrid_ring(state.grid, home.cell, 3).find((c) => !near.has(c) && !gameState_blocked(state, 1, c, 0) && !gameCave_opening(state, c));
  return cell === undefined ? null : gameState_spawn(state, thingTypes_id('otherRobot'), cell, { species: group, facing: 0, charge: gameRobotCharge_NEW });
}

/** The radio at the start: what the crew hears about the colony and other crews. */
export function gameColony_radio(state: GameState): void {
  const plan = gameColony_plan(state);
  const kind = plan.era === gameColony_ERA.before ? gameColony_RADIO.noColony : plan.era === gameColony_ERA.during ? gameColony_RADIO.colony : gameColony_RADIO.ruin;
  gameState_event(state, gameEvents_KIND.radio, kind, Math.max(0, plan.colonyBody - 1));
  for (const crew of plan.crews) gameState_event(state, gameEvents_KIND.radio, gameColony_RADIO.otherCrew, crew.body - 1);
}

/** A new human crew lands (or crash-lands) near a crew member on the entered planet. Returns false when no place was found. */
export function gameColony_newCrew(state: GameState, minute: number, near: GameStateThing): boolean {
  const T = gameColony_TUNING;
  const seed = state.header.seed;
  const plan = gameColony_plan(state);
  const outer = gameStoryPlan_num(gameStoryPlan_of(state).game, 'newCrewRings') || T.newCrewRings[1];
  const disk = hexGrid_ring(state.grid, near.cell, Math.max(outer, T.newCrewRings[0] + 1));
  const inner = 1 + 3 * T.newCrewRings[0] * (T.newCrewRings[0] + 1); // cells within the inner rings come first
  const ring = disk.slice(inner);
  for (let attempt = 0; attempt < 40; attempt++) {
    const cell = ring[gameRandom_below(ring.length, seed, minute, attempt, gameRandom_PURPOSE.colony)];
    if (!gameColonySite_clear(state, cell)) continue;
    const crashed = plan.newCrewCrash;
    gameColonySite_clearSite(state, cell);
    const ship = gameState_spawn(state, thingTypes_id('otherShip'), cell, { species: gameColony_GROUP.newCrew });
    gameShipDevices_start(state, ship, state.header.difficulty, crashed ? plan.newCrewShipDamage : 0, 4);
    gameColony_robot(state, ship, gameColony_GROUP.newCrew);
    state.header.newCrew = minute;
    for (const npc of gameColony_people(state, ship, gameColony_GROUP.newCrew, Math.max(1, plan.newCrewSize), 0, 0)) {
      if (crashed) npc.health -= plan.newCrewHurt;
    }
    gameState_event(state, gameEvents_KIND.arrival, ship.id, crashed ? 1 : 0);
    return true;
  }
  return false;
}

/** A player gives an NPC astronaut what they hold: food is eaten, oxygen tanks and batteries are kept. */
export function gameColony_receive(state: GameState, giver: GameStateThing, npc: GameStateThing, item: GameStateThing): void {
  const type = thingTypes_get(item.type);
  const food = type.feeding > 0 && type.healing >= 0;
  if (!gameColony_takes(item)) {
    gameState_event(state, gameEvents_KIND.say, npc.id, gameRobot_PHRASE.cannotUse, item.type);
    return;
  }
  gameState_event(state, gameEvents_KIND.give, item.id, giver.id, npc.id);
  gameState_event(state, gameEvents_KIND.say, npc.id, gameRobot_PHRASE.thanks, item.type);
  if (food) {
    npc.hunger = Math.max(0, npc.hunger - 40);
    gameState_event(state, gameEvents_KIND.removed, item.id);
    gameState_remove(state, item.id);
  } else {
    gameState_setHolder(state, item, npc.id, gameState_SLOT.storage, npc.cell);
    item.prevOwner = giver.id;
  }
  lifeOpinion_change(state, npc, 0, food ? 2 : 1);
}

/** What other humans take as a gift: wholesome food, tanks, batteries. */
export function gameColony_takes(item: GameStateThing): boolean {
  const type = thingTypes_get(item.type);
  return (type.feeding > 0 && type.healing >= 0) || ['tank', 'battery'].includes(type.key);
}

/** NPC astronauts around a base or ship, with tank, helmet and backpack (no suit record: they do not run the survival meters). */
function gameColony_people(state: GameState, home: GameStateThing, group: number, count: number, ago: number, relationBonus: number): GameStateThing[] {
  const T = gameColony_TUNING;
  const seed = state.header.seed;
  const around = hexGrid_ring(state.grid, home.cell, 4).slice(19); // rings 3–4: outside the footprint
  const people: GameStateThing[] = [];
  for (let i = 0; i < around.length && people.length < count; i++) {
    const cell = around[(i * 7 + group) % around.length];
    if (gameState_blocked(state, 1, cell, 0) || gameCave_opening(state, cell)) continue;
    const npc = gameState_spawn(state, thingTypes_id('astronaut'), cell, { species: group, facing: (i * 4) % 24 });
    const spread = gameRandom_range(-1, 1, seed, 0, npc.id, gameRandom_PURPOSE.colony);
    npc.relation = Math.max(0, Math.min(14, T.humanRelation - gameDifficulty_dislike(state) + relationBonus + spread));
    npc.hunger = Math.max(0, Math.min(90, (ago - T.settleMinutes) * T.desperationPerMinute));
    const gameColony_held = (key: string, slot: number, value = 0) => gameState_spawn(state, thingTypes_id(key), cell, { holder: npc.id, slot, value });
    gameColony_held('tank', gameState_SLOT.tank, gameWorld_FULL.oxygen);
    gameColony_held('helmet', gameState_SLOT.helmet, 15 + 15 * 16);
    gameColony_held('backpack', gameState_SLOT.backpack);
    people.push(npc);
  }
  return people;
}

/** Supplies lying around a base, in rings 3–4. */
function gameColony_scatter(state: GameState, home: GameStateThing, keys: string[], tankValue: number, salt: number): void {
  const around = hexGrid_ring(state.grid, home.cell, 4).slice(19);
  keys.forEach((key, i) => {
    const cell = around[gameRandom_below(around.length, state.header.seed, 0, salt * 64 + i, gameRandom_PURPOSE.colony)];
    if (gameState_blocked(state, 1, cell, 0) || gameCave_opening(state, cell)) return;
    const thing = gameState_spawn(state, thingTypes_id(key), cell);
    if (key === 'tank') thing.value = tankValue;
  });
}
