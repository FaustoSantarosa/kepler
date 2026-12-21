// @file Other humans (VISION.md §1, §6; ROADMAP phase 10): the colony and other crews by the crew's arrival time, a new crew landing.
//
// The time-space anomaly decides from the seed WHEN the crew arrived: before the colony (none yet), during it (a living
// colony), or long after it (a ruin with a few desperate survivors). Other crews may already be stranded somewhere, and
// a new human crew may land during the run. All of it follows from the seed (gameColony_plan), so nothing extra is
// stored but the NPC astronauts themselves and the minute the new crew landed (header.newCrew).
// NPC astronauts are astronaut things that are not a player's; thing.species holds their group (gameColony_GROUP),
// thing.relation their relation to the player crew, thing.hunger their desperation. Their behavior is in lifeHumans.ts.
import type { GameState, GameStateThing } from './gameState';
import { gameState_SLOT, gameState_at, gameState_blocked, gameState_event, gameState_remove, gameState_setHolder, gameState_spawn } from './gameState';
import { gameEvents_KIND } from './gameEvents';
import { gameRandom_PURPOSE, gameRandom_below, gameRandom_range } from './gameRandom';
import { gameRobot_PHRASE } from './gameRobot';
import { gameRules_removeThing } from './gameRules';
import { gameShipDevices_start } from './gameShipDevices';
import { gameWorld_FULL, gameWorld_underSea } from './gameWorld';
import { hexGrid_ring } from './hexGrid';
import { lifeRelations_isCrew } from './lifeRelations';
import { gameCave_opening } from './gameCave';
import { thingTypes_get, thingTypes_id } from './thingTypes';

/** When the crew arrived, relative to the colony. */
export const gameColony_ERA = { before: 0, during: 1, after: 2 } as const;
/** thing.species of NPC astronauts (and of their base / ship): which group they belong to. 0 = the player crew. */
export const gameColony_GROUP = { colony: 1, otherCrew: 2, newCrew: 5 } as const;
/** Radio lines at the start (event radio, a). */
export const gameColony_RADIO = { noColony: 0, colony: 1, ruin: 2, otherCrew: 3 } as const;

export const gameColony_TUNING = {
  /** Percent chances of each era (the rest is "after"). */
  beforeChance: 30,
  duringChance: 40,
  /** Percent chance the colony is on the landing planet (else another planet). */
  colonyHereChance: 50,
  colonists: [4, 6] as const,
  survivors: [0, 2] as const,
  /** Ruined base health (below half = not breathable). */
  ruinHealth: 4,
  /** Minutes the colony has existed when the crew arrives, by era. */
  duringAgo: [5, 60] as const,
  afterAgo: [300, 900] as const,
  /** Other stranded crews (0..max), 2 astronauts each, arrived this many minutes before the player crew. */
  otherCrewsMax: 2,
  otherCrewChance: 35,
  otherCrewAgo: [0, 90] as const,
  crewSize: [2, 3] as const,
  /** A new crew lands during the run: percent chance, between these minutes, this many rings from a crew member. */
  newCrewChance: 50,
  newCrewMinute: [8, 40] as const,
  newCrewRings: [10, 16] as const,
  /** Starting relation of humans to the player crew (7 neutral) before difficulty; ruin survivors start lower. */
  humanRelation: 9,
  ruinRelationDrop: 3,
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
}

export interface GameColonyPlan {
  era: number;
  /** Body index + 1 of the colony (0 = none: before it existed). */
  colonyBody: number;
  colonyAgo: number;
  crews: GameColonyCrew[];
  /** Story minute a new crew lands (0 = never). */
  newCrewMinute: number;
}

/** Everything about other humans that follows from the seed. */
export function gameColony_plan(state: GameState): GameColonyPlan {
  const seed = state.header.seed;
  const T = gameColony_TUNING;
  let salt = 0;
  const gameColony_roll = (min: number, max: number): number => gameRandom_range(min, max, seed, 0, ++salt, gameRandom_PURPOSE.colony);
  const planets = state.system.bodies.filter((b) => b.kind !== 'star');
  const gameColony_pick = (): number => planets[gameColony_roll(0, planets.length - 1)].index + 1;
  const eraRoll = gameColony_roll(0, 99);
  const era = eraRoll < T.beforeChance ? gameColony_ERA.before : eraRoll < T.beforeChance + T.duringChance ? gameColony_ERA.during : gameColony_ERA.after;
  const here = gameColony_roll(0, 99) < T.colonyHereChance;
  const elsewhere = gameColony_pick();
  const colonyBody = era === gameColony_ERA.before ? 0 : here ? state.system.landing + 1 : elsewhere;
  const colonyAgo = era === gameColony_ERA.during ? gameColony_roll(...T.duringAgo) : gameColony_roll(...T.afterAgo);
  const crews: GameColonyCrew[] = [];
  for (let i = 0; i < T.otherCrewsMax; i++) {
    const body = gameColony_pick();
    const ago = gameColony_roll(...T.otherCrewAgo);
    if (gameColony_roll(0, 99) < T.otherCrewChance) crews.push({ body, ago, group: gameColony_GROUP.otherCrew + i });
  }
  const minute = gameColony_roll(...T.newCrewMinute);
  return { era, colonyBody, colonyAgo, crews, newCrewMinute: gameColony_roll(0, 99) < T.newCrewChance ? minute : 0 };
}

/** Minutes a group has been stranded at this story minute (the new crew counts from its landing; a living colony never). */
export function gameColony_minutesHere(state: GameState, plan: GameColonyPlan, group: number, minute: number): number {
  if (group === gameColony_GROUP.colony) return plan.era === gameColony_ERA.after ? plan.colonyAgo + minute : 0;
  if (group === gameColony_GROUP.newCrew) return state.header.newCrew ? minute - state.header.newCrew : 0;
  return (plan.crews.find((c) => c.group === group)?.ago ?? 0) + minute;
}

/** Whether a thing is an NPC astronaut (an astronaut that is not a player's). */
export function gameColony_isNpc(state: GameState, thing: GameStateThing): boolean {
  return thingTypes_get(thing.type).key === 'astronaut' && !lifeRelations_isCrew(state, thing.id);
}

/** The base or ship an NPC group lives at, on the NPC's planet. */
export function gameColony_home(state: GameState, npc: GameStateThing): GameStateThing | undefined {
  const base = thingTypes_id('base');
  const ship = thingTypes_id('otherShip');
  for (const t of state.things.values()) if ((t.type === base || t.type === ship) && t.species === npc.species && t.body === npc.body) return t;
  return undefined;
}

/** Puts the colony and the other crews that live on the entered planet (once, when it is first populated). */
export function gameColony_populate(state: GameState): void {
  const plan = gameColony_plan(state);
  const T = gameColony_TUNING;
  const body = state.here;
  const salt = body * 1000;
  if (plan.colonyBody === body) {
    const cell = gameColony_site(state, salt + 1);
    if (cell >= 0) {
      const ruin = plan.era === gameColony_ERA.after;
      gameColony_clearSite(state, cell);
      const base = gameState_spawn(state, thingTypes_id('base'), cell, { species: gameColony_GROUP.colony });
      if (ruin) base.health = T.ruinHealth;
      const people = ruin ? T.survivors : T.colonists;
      const count = gameRandom_range(people[0], people[1], state.header.seed, 0, salt + 2, gameRandom_PURPOSE.colony);
      gameColony_people(state, base, gameColony_GROUP.colony, count, ruin ? plan.colonyAgo : 0, ruin ? -T.ruinRelationDrop : 0); // a living colony is not desperate
      const supplies = ruin ? ['beam', 'beam', 'copper', 'dust', 'dust', 'tank'] : ['tank', 'tank', 'tank', 'battery', 'battery', 'fruit', 'fruit', 'fruit', 'ductTape'];
      gameColony_scatter(state, base, supplies, ruin ? 0 : gameWorld_FULL.oxygen, salt + 3);
    }
  }
  for (const crew of plan.crews) {
    if (crew.body !== body) continue;
    const cell = gameColony_site(state, salt + 10 * crew.group);
    if (cell < 0) continue;
    gameColony_clearSite(state, cell);
    const ship = gameState_spawn(state, thingTypes_id('otherShip'), cell, { species: crew.group });
    ship.health = gameRandom_range(5, 15, state.header.seed, 0, salt + 11 * crew.group, gameRandom_PURPOSE.colony);
    gameShipDevices_start(state, ship, state.header.difficulty, gameColony_severity(ship), 3); // same landing rules as the crew's ship
    const count = gameRandom_range(T.crewSize[0], T.crewSize[1], state.header.seed, 0, salt + 12 * crew.group, gameRandom_PURPOSE.colony);
    gameColony_people(state, ship, crew.group, count, crew.ago, 0);
  }
}

/** Landing severity 0..3 read from a ship's hull (the crew ship loses 4 health per severity level, gameCrash). */
function gameColony_severity(ship: GameStateThing): number {
  return Math.min(3, Math.floor((thingTypes_get(ship.type).maxHealth - ship.health + 3) / 4));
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
  const disk = hexGrid_ring(state.grid, near.cell, T.newCrewRings[1]);
  const inner = 1 + 3 * T.newCrewRings[0] * (T.newCrewRings[0] + 1); // cells within the inner rings come first
  const ring = disk.slice(inner);
  for (let attempt = 0; attempt < 40; attempt++) {
    const cell = ring[gameRandom_below(ring.length, seed, minute, attempt, gameRandom_PURPOSE.colony)];
    if (!gameColony_clear(state, cell)) continue;
    const crashed = gameRandom_below(100, seed, minute, 100, gameRandom_PURPOSE.colony) < state.header.difficulty * 10;
    gameColony_clearSite(state, cell);
    const ship = gameState_spawn(state, thingTypes_id('otherShip'), cell, { species: gameColony_GROUP.newCrew });
    if (crashed) ship.health = gameRandom_range(3, 7, seed, minute, 101, gameRandom_PURPOSE.colony);
    gameShipDevices_start(state, ship, state.header.difficulty, gameColony_severity(ship), 4);
    state.header.newCrew = minute;
    const count = gameRandom_range(T.crewSize[0], T.crewSize[1], seed, minute, 102, gameRandom_PURPOSE.colony);
    for (const npc of gameColony_people(state, ship, gameColony_GROUP.newCrew, count, 0, 0)) {
      if (crashed) npc.health -= gameRandom_range(2, 4, seed, minute, npc.id, gameRandom_PURPOSE.colony);
    }
    gameState_event(state, gameEvents_KIND.arrival, ship.id, crashed ? 1 : 0);
    return true;
  }
  return false;
}

/** A player gives an NPC astronaut what they hold: food is eaten, oxygen tanks, batteries and tape are kept. */
export function gameColony_receive(state: GameState, giver: GameStateThing, npc: GameStateThing, item: GameStateThing): void {
  const type = thingTypes_get(item.type);
  const food = type.feeding > 0 && type.healing >= 0;
  if (!food && !['tank', 'battery', 'ductTape'].includes(type.key)) {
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
  gameColony_relation(npc, food ? 2 : 1);
}

/** Changes an NPC's relation to the player crew (0..14). */
export function gameColony_relation(npc: GameStateThing, amount: number): void {
  npc.relation = Math.max(0, Math.min(14, npc.relation + amount));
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
    npc.relation = Math.max(0, Math.min(14, T.humanRelation - Math.floor((state.header.difficulty - 1) / 2) + relationBonus + spread));
    npc.hunger = Math.max(0, Math.min(90, (ago - T.settleMinutes) * T.desperationPerMinute));
    const gameColony_held = (key: string, slot: number, value = 0) => gameState_spawn(state, thingTypes_id(key), cell, { holder: npc.id, slot, value });
    gameColony_held('tank', gameState_SLOT.tank, gameWorld_FULL.oxygen);
    gameColony_held('helmet', gameState_SLOT.helmet, 15 + 15 * 16);
    gameColony_held('backpack', gameState_SLOT.backpack);
    people.push(npc);
  }
  return people;
}

/** A dry, unblocked, fairly flat spot for a base or ship, away from the crew's ship. -1 when none. */
function gameColony_site(state: GameState, salt: number): number {
  for (let attempt = 0; attempt < 300; attempt++) {
    const cell = gameRandom_below(state.grid.cellCount, state.header.seed, 0, salt * 512 + attempt, gameRandom_PURPOSE.colony);
    if (gameColony_clear(state, cell)) return cell;
  }
  return -1;
}

function gameColony_clear(state: GameState, cell: number): boolean {
  const area = hexGrid_ring(state.grid, cell, 2); // the footprint of a base or ship
  if (area.some((c) => gameWorld_underSea(state, c) || gameCave_opening(state, c))) return false;
  const heights = area.map((c) => state.ground[c]);
  if (Math.max(...heights) - Math.min(...heights) >= 50) return false;
  for (const c of area) for (const id of gameState_at(state, 1, c)) {
    const key = thingTypes_get(state.things.get(id)?.type ?? 0).key;
    if (['astronaut', 'ship', 'base', 'otherShip', 'robot'].includes(key)) return false;
  }
  const ship = thingTypes_id('ship');
  for (const t of state.things.values()) {
    if (t.type === ship && t.body === state.here && t.holder === 0 && hexGrid_ring(state.grid, t.cell, 12).includes(cell)) return false;
  }
  return true;
}

/** Whatever grew or lay where a base or ship now stands is gone (crushed or cleared). */
function gameColony_clearSite(state: GameState, cell: number): void {
  for (const c of hexGrid_ring(state.grid, cell, 2)) for (const id of [...gameState_at(state, 1, c)]) gameRules_removeThing(state, id);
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
