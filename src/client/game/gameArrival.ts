// @file Another human ship lands beside the crew (decision 0124): the late crew the story brings, or a thriving mission of another CB that comes to visit once. It flies down, its door opens, and its people and robot get out one by one.
//
// While it comes down it is nowhere (body gameArrival_SKY, with everyone aboard), so nothing can touch it or be touched;
// header.landShip … landTick say where and when, and gameView draws it from gameArrival_height, its thrusters firing.
// At touchdown all of it is on the CB, and what lay there is pushed aside (gameShipClear). header.visitors = the
// missions that left home: their CB is populated without them (gameColony_populate).
import { config_SHIP_DOOR } from '../../shared/config';
import { gameColony_GROUP, gameColony_TUNING, gameColony_astronaut, gameColony_isNpc, gameColony_plan } from './gameColony';
import { gameColonySite_clear } from './gameColonySite';
import { gameCrew_list } from './gameCrew';
import { gameEvents_KIND } from './gameEvents';
import type { GameMissionsMission } from './gameMissions';
import { gameMissions_all, gameMissions_visited } from './gameMissions';
import { gamePlanets_enter } from './gamePlanets';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import { gameRobotCharge_NEW } from './gameRobotCharge';
import { gameShipClear_push } from './gameShipClear';
import { gameShipDevices_break, gameShipDevices_broken, gameShipDevices_start } from './gameShipDevices';
import { gameShipFront_out } from './gameShipFront';
import type { GameState, GameStateThing } from './gameState';
import { gameState_SLOT, gameState_blocked, gameState_event, gameState_groundAt, gameState_reindex, gameState_remove, gameState_setHolder, gameState_spawn } from './gameState';
import { gameStoryPlan_num, gameStoryPlan_of } from './gameStoryPlan';
import { hexGrid_ring } from './hexGrid';
import { lifeWalk_faceToward } from './lifeWalk';
import { thingTypes_get, thingTypes_id } from './thingTypes';

/** thing.body of a ship on its way down, and of whatever is in it: no CB has this number. */
export const gameArrival_SKY = 255;

export const gameArrival_TUNING = {
  /** Ticks from coming into sight to standing, and from how high (z units). It brakes all the way. */
  ticks: 160,
  height: 1900,
  /** Ticks between one getting out and the next. */
  outEvery: 30,
  /** A thriving mission visits with this chance (%), between these minutes. */
  visitChance: 50,
  visitMinutes: [5, 15],
} as const;

/** Once a minute (gameStory): who is due comes down near a crew member on foot; it waits while everybody is aboard the ship. One at a time. */
export function gameArrival_minute(state: GameState, minute: number, planets: readonly number[]): void {
  if (state.header.landShip) return;
  const plan = gameColony_plan(state);
  const late = plan.newCrewMinute > 0 && minute >= plan.newCrewMinute && !state.header.newCrew;
  const visit = late ? undefined : gameMissions_all(state).find((m) => gameArrival_visits(state, m, minute, planets));
  if (!late && !visit) return;
  for (const body of planets) {
    gamePlanets_enter(state, body);
    for (const astro of gameCrew_list(state)) {
      if (astro.body !== body || astro.holder !== 0 || astro.health <= 0) continue;
      const cell = gameArrival_site(state, minute, astro);
      if (cell < 0) continue;
      const ship = visit ? gameArrival_leave(state, visit) : gameArrival_late(state);
      if (!ship) return;
      if (late) state.header.newCrew = minute;
      gameArrival_begin(state, ship, cell, astro);
      return;
    }
  }
}

/** Whether this mission comes now: thriving, on a CB with nobody of the crew, not gone already, and the dice said so. */
function gameArrival_visits(state: GameState, mission: GameMissionsMission, minute: number, planets: readonly number[]): boolean {
  if (mission.how !== 'thriving' || planets.includes(mission.body) || state.header.visitors & (1 << mission.group)) return false;
  const { visitChance, visitMinutes: [least, most] } = gameArrival_TUNING;
  const gameArrival_roll = (n: number, k: number) => gameRandom_below(n, state.header.seed, mission.group, 60 + k, gameRandom_PURPOSE.story);
  return gameArrival_roll(100, 0) < visitChance && minute >= least + gameArrival_roll(most - least + 1, 1);
}

/** A clear spot some rings from the astronaut, on the entered CB. -1 = none. */
function gameArrival_site(state: GameState, minute: number, near: GameStateThing): number {
  const inner = gameColony_TUNING.newCrewRings[0];
  const outer = gameStoryPlan_num(gameStoryPlan_of(state).game, 'newCrewRings') || gameColony_TUNING.newCrewRings[1];
  const ring = hexGrid_ring(state.grid, near.cell, Math.max(outer, inner + 1)).slice(1 + 3 * inner * (inner + 1)); // the inner rings come first
  for (let attempt = 0; attempt < 40; attempt++) {
    const cell = ring[gameRandom_below(ring.length, state.header.seed, minute, attempt, gameRandom_PURPOSE.colony)];
    if (gameColonySite_clear(state, cell)) return cell;
  }
  return -1;
}

/** A ship in the sky with new people, and their robot, aboard. */
function gameArrival_crew(state: GameState, group: number, size: number, robot: boolean): { ship: GameStateThing; people: GameStateThing[] } {
  const ship = gameState_spawn(state, thingTypes_id('otherShip'), 0, { species: group, body: gameArrival_SKY, holder: -1 }); // never lay anywhere
  ship.holder = 0;
  const aboard = { holder: ship.id, slot: gameState_SLOT.aboard, body: gameArrival_SKY };
  const people = Array.from({ length: size }, (_, i) => gameColony_astronaut(state, group, i, 0, 0, 0, aboard));
  if (robot) gameState_spawn(state, thingTypes_id('otherRobot'), 0, { species: group, charge: gameRobotCharge_NEW, ...aboard });
  return { ship, people };
}

/** The late crew: a bad landing breaks systems and hurts them, a good one may break something too. */
function gameArrival_late(state: GameState): GameStateThing {
  const plan = gameColony_plan(state);
  const { ship, people } = gameArrival_crew(state, gameColony_GROUP.newCrew, Math.max(1, plan.newCrewSize), true);
  gameShipDevices_start(state, ship, state.header.difficulty, plan.newCrewCrash ? plan.newCrewShipDamage : 0, 4);
  if (plan.newCrewCrash) {
    gameShipDevices_break(ship, 'thrusters');
    for (const npc of people) npc.health = Math.max(1, npc.health - plan.newCrewHurt);
  }
  return ship;
}

/** A mission leaves its CB: with everything of theirs that walks, when somebody has been there, else as the history left them. null = it cannot. */
function gameArrival_leave(state: GameState, mission: GameMissionsMission): GameStateThing | null {
  const { group, body } = mission;
  let ship: GameStateThing | undefined;
  if (gameMissions_visited(state, body)) {
    const theirs = [...state.things.values()].filter((t) => t.body === body && t.species === group && t.health > 0);
    ship = theirs.find((t) => thingTypes_get(t.type).key === 'otherShip');
    if (!ship || gameShipDevices_broken(ship).length > 0) return null;
    for (const thing of theirs) {
      if (thing.holder !== 0 || !(gameColony_isNpc(thing) || (thingTypes_get(thing.type).key === 'otherRobot' && thing.craft === 0))) continue;
      Object.assign(thing, { holder: ship.id, slot: gameState_SLOT.aboard, asleep: 0, action: 0, target: 0, following: 0, goal: 0, push: 0, flight: 0, vz: 0, called: 0 });
    }
    for (const thing of [ship, ...gameArrival_carried(state, ship)]) thing.body = gameArrival_SKY;
    gameState_reindex(state);
  } else {
    const plan = gameColony_plan(state);
    const robots = group === gameColony_GROUP.colony ? gameStoryPlan_num(gameStoryPlan_of(state).game, 'colonyRobot') : plan.crews.find((c) => c.group === group)?.robots;
    ({ ship } = gameArrival_crew(state, group, mission.count, !!robots));
  }
  state.header.visitors |= 1 << group;
  return ship;
}

function gameArrival_carried(state: GameState, ship: GameStateThing): GameStateThing[] {
  const ids = new Set([ship.id]);
  for (let size = 0; size !== ids.size; ) {
    size = ids.size;
    for (const t of state.things.values()) if (ids.has(t.holder)) ids.add(t.id);
  }
  ids.delete(ship.id);
  return [...ids].flatMap((id) => state.things.get(id) ?? []);
}

/** Its door toward the astronaut. */
function gameArrival_begin(state: GameState, ship: GameStateThing, cell: number, near: GameStateThing): void {
  ship.cell = cell;
  ship.facing = lifeWalk_faceToward(state, ship, near.cell) & ~1;
  ship.door = 0;
  Object.assign(state.header, { landShip: ship.id, landGroup: ship.species, landBody: state.here, landCell: cell, landTick: state.header.activeTicks + gameArrival_TUNING.ticks });
}

/** How high over the ground the ship on its way down is now (z units). */
export function gameArrival_height(state: GameState): number {
  const { ticks, height } = gameArrival_TUNING;
  const left = Math.max(0, Math.min(ticks, state.header.landTick - state.header.activeTicks));
  return Math.floor((height * left * left) / (ticks * ticks));
}

/** Once per tick: it touches the ground when it is time. */
export function gameArrival_tick(state: GameState): void {
  const h = state.header;
  if (!h.landShip || h.activeTicks < h.landTick) return;
  const ship = state.things.get(h.landShip);
  h.landShip = 0;
  if (!ship) return;
  if (h.destroyed & (1 << (h.landBody - 1))) { // nowhere to land any more
    for (const thing of [...gameArrival_carried(state, ship), ship]) gameState_event(state, gameEvents_KIND.removed, thing.id);
    return gameState_remove(state, ship.id);
  }
  for (const thing of [ship, ...gameArrival_carried(state, ship)]) Object.assign(thing, { body: h.landBody, cell: h.landCell });
  gamePlanets_enter(state, h.landBody);
  gameState_reindex(state);
  gameShipClear_push(state, ship);
  ship.z = gameState_groundAt(state, 1, ship.cell, ship.id);
  gameState_event(state, gameEvents_KIND.arrival, ship.id, h.landGroup === gameColony_GROUP.newCrew && gameColony_plan(state).newCrewCrash ? 1 : 0);
}

/** Another mission's landed ship, once per tick (gameShipDoor): its own people get out one by one, the captain first, the robot last. Whether they need the door open. */
export function gameArrival_out(state: GameState, ship: GameStateThing): boolean {
  let wanted = false;
  const inside: GameStateThing[] = [];
  for (const thing of state.things.values()) {
    if (thing.body !== ship.body || thing.species !== ship.species || !(gameColony_isNpc(thing) || thingTypes_get(thing.type).key === 'otherRobot')) continue;
    if (thing.holder === ship.id && thing.slot === gameState_SLOT.aboard) inside.push(thing);
    else if (thing.called < 0) {
      thing.called++;
      wanted = true;
    }
  }
  if (inside.length === 0) return wanted;
  if (ship.door < config_SHIP_DOOR.openTicks || state.header.activeTicks % gameArrival_TUNING.outEvery !== 0) return true;
  const next = inside.sort((a, b) => a.type - b.type || a.value - b.value || a.id - b.id)[0];
  gameArrival_down(state, next, ship);
  return true;
}

/** Down onto the free cell nearest to straight out of the door, facing away from the ship; it waits while there is none. */
function gameArrival_down(state: GameState, thing: GameStateThing, ship: GameStateThing): void {
  for (let i = 0; i < 24; i++) {
    const { cell, facing } = gameShipFront_out(state, ship, i % 2 ? (i + 1) / 2 : -i / 2, 3);
    if (gameState_blocked(state, 1, cell, thing.id)) continue;
    thing.layer = 1;
    gameState_setHolder(state, thing, 0, 0, cell);
    thing.facing = facing & ~1;
    thing.called = gameColony_isNpc(thing) ? -(config_SHIP_DOOR.leapTicks + config_SHIP_DOOR.lockTicks) : -config_SHIP_DOOR.hoverTicks;
    for (const held of gameArrival_carried(state, thing)) held.cell = cell;
    gameState_event(state, gameEvents_KIND.leave, thing.id, ship.id);
    return;
  }
}
