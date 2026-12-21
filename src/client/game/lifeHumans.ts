// @file NPC astronauts (colonists, other crews): breathe from their tank, stay near home, and pick an action each turn.
//
// Like animals (lifeBrain, LIFE.md §7b) every option gets an integer score from needs (oxygen, desperation = thing.hunger),
// the relation to the nearest crew member and the distance to home; the highest wins. Friendly ones share oxygen with
// a crew member who is low; desperate hostile ones take it, or hit. Who they are: gameColony.ts.
import type { GameState, GameStateThing } from './gameState';
import { gameState_SLOT, gameState_event, gameState_inSlot } from './gameState';
import { gameColony_ERA, gameColony_GROUP, gameColony_home, gameColony_isNpc, gameColony_plan } from './gameColony';
import { gameEvents_KIND } from './gameEvents';
import { gameHands_hit } from './gameHands';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import { gameRobot_PHRASE } from './gameRobot';
import { gameRules_damage } from './gameRules';
import { gameSuit_nearBreathableShip, gameSuit_transferOxygen } from './gameSuit';
import { gameWorld_FULL } from './gameWorld';
import { hexGrid_ring } from './hexGrid';
import { lifeBrain_hops, lifeBrain_nearestCrew } from './lifeBrain';
import { lifeWalk_faceToward, lifeWalk_step } from './lifeWalk';
import { thingTypes_get } from './thingTypes';
import { gameLiquid_zone } from './gameLiquid';

export const lifeHumans_ACTION = { idle: 0, wander: 1, home: 6, follow: 5, attack: 4, help: 7, take: 8, approach: 9 } as const;

/** Phrases only humans say (say events; texts in ui/uiPhrases.ts). */
export const lifeHumans_PHRASE = { welcome: 20, needOxygen: 21, offerOxygen: 22, giveOxygen: 23, helpUs: 24, justLanded: 25 } as const;

export const lifeHumans_TUNING = {
  /** They act once every this many ticks (staggered by id). */
  actEvery: 6,
  /** Rings from home (base or ship) they wander within; farther, they walk back. */
  homeRings: 8,
  /** Tank change per action: refilled where the air or a base/ship is breathable, else breathed (1 every 3 ticks, like the player). actEvery must stay a multiple of 3. */
  refillPerAct: 120,
  /** Below this tank level they go home, and help nobody. */
  lowOxygen: 1000,
  /** Out of oxygen: 1 damage every this many actions. */
  suffocateActs: 3,
  /** Relation at or above which they share oxygen / follow; at or below which they take oxygen or hit. */
  helpAbove: 9,
  followAbove: 10,
  hostileBelow: 3,
  /** Desperation (hunger) at which hostile ones come looking for the crew. */
  desperate: 60,
  talkRings: 3,
} as const;

export function lifeHumans_tick(state: GameState): void {
  const tick = state.header.tick;
  for (const npc of [...state.things.values()]) {
    if (npc.holder !== 0 || npc.body !== state.here || npc.health <= 0 || !state.things.has(npc.id)) continue;
    if ((tick + npc.id) % lifeHumans_TUNING.actEvery !== 0 || !gameColony_isNpc(state, npc)) continue;
    if (!lifeHumans_breathe(state, npc)) continue;
    lifeHumans_act(state, npc);
  }
}

/** The tank fills where it can be breathed, empties elsewhere; empty hurts. Returns false when it died. */
function lifeHumans_breathe(state: GameState, npc: GameStateThing): boolean {
  const T = lifeHumans_TUNING;
  const tank = gameState_inSlot(state, npc.id, gameState_SLOT.tank);
  const air = gameLiquid_zone(state, npc).breathable || gameSuit_nearBreathableShip(state, npc);
  if (tank) tank.value = air ? Math.min(gameWorld_FULL.oxygen, tank.value + T.refillPerAct) : Math.max(0, tank.value - T.actEvery / 3);
  if (air || (tank && tank.value > 0)) return true;
  if (Math.floor(state.header.tick / T.actEvery) % T.suffocateActs === 0) gameRules_damage(state, npc, 1, 0);
  return state.things.has(npc.id) && npc.health > 0;
}

function lifeHumans_act(state: GameState, npc: GameStateThing): void {
  const T = lifeHumans_TUNING;
  const A = lifeHumans_ACTION;
  const seed = state.header.seed;
  const tick = state.header.tick;
  const home = gameColony_home(state, npc);
  const homeDist = home ? lifeBrain_hops(state, npc.cell, home.cell) : 0;
  const homeAir = !!home && home.health * 2 >= thingTypes_get(home.type).maxHealth;
  const mine = gameState_inSlot(state, npc.id, gameState_SLOT.tank)?.value ?? 0;
  const crew = lifeBrain_nearestCrew(state, npc);
  const crewDist = crew ? lifeBrain_hops(state, npc.cell, crew.cell) : 99;
  const theirs = crew ? (gameState_inSlot(state, crew.id, gameState_SLOT.tank)?.value ?? 0) : 0;
  const rel = npc.relation;
  const desperate = npc.hunger >= T.desperate || mine < T.lowOxygen;

  const options: [number, number][] = [
    [A.wander, 10 + gameRandom_below(10, seed, tick, npc.id, gameRandom_PURPOSE.behavior)],
    [A.idle, 8],
  ];
  if (home && homeDist > T.homeRings) options.push([A.home, 30]);
  if (home && homeAir && mine < T.lowOxygen && !gameLiquid_zone(state, npc).breathable) options.push([A.home, 50]);
  if (crew) {
    if (crewDist > 1 && rel >= T.followAbove) options.push([A.follow, rel * 3]);
    const canHelp = rel >= T.helpAbove && theirs < T.lowOxygen && mine > theirs + 300 && (mine + theirs) / 2 >= T.lowOxygen; // keeps a reserve
    if (crewDist <= 1 && canHelp) options.push([A.help, 60]);
    if (crewDist > 1 && canHelp) options.push([A.approach, 45]); // a friend runs to a crew member short of oxygen
    if (crewDist <= 1 && rel <= T.hostileBelow && desperate && theirs > mine + 300) options.push([A.take, 55]);
    if (crewDist <= 1 && rel <= T.hostileBelow) options.push([A.attack, (T.hostileBelow + 1 - rel) * 15 + (npc.hunger > 70 ? 20 : 0)]);
    if (crewDist > 1 && rel <= T.hostileBelow && desperate) options.push([A.approach, 25]);
  }
  let best = options[0];
  for (const option of options) if (option[1] > best[1]) best = option;
  npc.action = best[0];
  npc.target = 0;

  switch (best[0]) {
    case A.wander: {
      const near = hexGrid_ring(state.grid, npc.cell, 1);
      lifeWalk_step(state, npc, undefined, near[gameRandom_below(near.length, seed, tick, npc.id + 7, gameRandom_PURPOSE.behavior)], 1);
      break;
    }
    case A.home:
      if (home) lifeWalk_step(state, npc, undefined, home.cell, 1);
      break;
    case A.follow:
    case A.approach:
      if (crew) {
        npc.target = crew.id;
        lifeWalk_step(state, npc, undefined, crew.cell, 1);
      }
      break;
    case A.help:
    case A.take:
      if (crew) {
        npc.target = crew.id;
        npc.facing = lifeWalk_faceToward(state, npc, crew.cell);
        gameSuit_transferOxygen(state, npc, crew); // levels both tanks: gives when it has more, takes when it has less
      }
      break;
    case A.attack:
      if (crew) {
        npc.target = crew.id;
        npc.facing = lifeWalk_faceToward(state, npc, crew.cell);
        gameHands_hit(state, npc, crew, 1);
      }
      break;
  }

  if (crew && crewDist <= T.talkRings && gameRandom_below(6, seed, tick, npc.id + 11, gameRandom_PURPOSE.behavior) === 0) {
    gameState_event(state, gameEvents_KIND.say, npc.id, lifeHumans_phrase(state, npc, best[0], mine));
  }
}

/** What an NPC astronaut says, from what it just chose and how it is doing. */
function lifeHumans_phrase(state: GameState, npc: GameStateThing, action: number, mine: number): number {
  const A = lifeHumans_ACTION;
  const P = lifeHumans_PHRASE;
  if (action === A.take) return P.giveOxygen;
  if (action === A.attack) return gameRobot_PHRASE.angry;
  if (action === A.help) return P.offerOxygen;
  if (mine < lifeHumans_TUNING.lowOxygen) return P.needOxygen;
  if (action === A.follow) return gameRobot_PHRASE.friendly;
  if (npc.hunger >= lifeHumans_TUNING.desperate) return P.helpUs;
  if (npc.species === gameColony_GROUP.newCrew && state.header.activeTicks < (state.header.newCrew + 3) * 1200) return P.justLanded;
  if (npc.species === gameColony_GROUP.colony && npc.relation >= 7 && gameColony_plan(state).era === gameColony_ERA.during) return P.welcome;
  return gameRobot_PHRASE.greeting;
}
