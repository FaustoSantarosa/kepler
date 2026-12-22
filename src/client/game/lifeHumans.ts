// @file The people of other missions (colonists, other crews): breathe from their tank, stay near home, and add oxygen and home to the brain's options.
//
// They think like every other being (lifeMind: attack, flee, follow by what their group feels for others); their own
// options come from needs: oxygen, desperation (thing.hunger), tiredness and the distance to home. Friendly ones
// share oxygen with a crew member who is low; desperate hostile ones take it, or hit. Who they are: gameColony.ts.
// The player crew's NPC mates: lifeCrew.ts.
import type { GameState, GameStateThing } from './gameState';
import { gameState_SLOT, gameState_event, gameState_inSlot } from './gameState';
import { gameColony_ERA, gameColony_GROUP, gameColony_home, gameColony_isNpc, gameColony_plan } from './gameColony';
import { gameEvents_KIND } from './gameEvents';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import { gameRobot_PHRASE } from './gameRobot';
import { gameRules_damage } from './gameRules';
import { gameSuit_nearBreathableShip, gameSuit_transferOxygen } from './gameSuit';
import { gameWorld_FULL } from './gameWorld';
import type { LifeMind, LifeMindOption } from './lifeMind';
import { lifeMind_ACTION, lifeMind_TUNING, lifeMind_acts, lifeMind_beings, lifeMind_best, lifeMind_hops, lifeMind_nearest, lifeMind_of, lifeMind_perform, lifeMind_social } from './lifeMind';
import { lifeOpinion_felt, lifeOpinion_group } from './lifeOpinion';
import { lifeSleep_TUNING } from './lifeSleep';
import { lifeWalk_faceToward } from './lifeWalk';
import { thingTypes_get } from './thingTypes';
import { gameLiquid_zone } from './gameLiquid';

/** Phrases only humans say (say events; texts in ui/uiPhrases.ts). */
export const lifeHumans_PHRASE = { welcome: 20, needOxygen: 21, offerOxygen: 22, giveOxygen: 23, helpUs: 24, justLanded: 25 } as const;

export const lifeHumans_TUNING = {
  /** Rings from home (base or ship) they wander within; farther, they walk back. */
  homeRings: 8,
  /** Tank change per act: refilled where the air or a base/ship is breathable, else breathed (1 every 3 ticks, like the player; they act every 6). */
  refillPerAct: 120,
  /** Below this tank level they go home, and help nobody. */
  lowOxygen: 1000,
  /** Out of oxygen: 1 damage every this many actions. */
  suffocateActs: 3,
  /** Felt relation at or above which they share oxygen. */
  helpAbove: 9,
  /** Desperation (hunger) at which hostile ones come looking for the crew. */
  desperate: 60,
  talkRings: 3,
} as const;

export function lifeHumans_tick(state: GameState): void {
  const beings = lifeMind_beings(state);
  for (const npc of beings) {
    if (npc.health <= 0 || !state.things.has(npc.id) || !gameColony_isNpc(npc)) continue;
    const mind = lifeMind_of(state, npc);
    if (!mind || !lifeMind_acts(state, npc, mind)) continue;
    if (!lifeHumans_breathe(state, npc, mind) || npc.asleep) continue;
    lifeHumans_act(state, npc, mind, beings);
  }
}

/** The tank fills where it can be breathed, empties elsewhere; empty hurts. Returns false when it died. */
function lifeHumans_breathe(state: GameState, npc: GameStateThing, mind: LifeMind): boolean {
  const T = lifeHumans_TUNING;
  const tank = gameState_inSlot(state, npc.id, gameState_SLOT.tank);
  const air = gameLiquid_zone(state, npc).breathable || gameSuit_nearBreathableShip(state, npc);
  if (tank) tank.value = air ? Math.min(gameWorld_FULL.oxygen, tank.value + T.refillPerAct) : Math.max(0, tank.value - Math.floor(mind.every / 3));
  if (air || (tank && tank.value > 0)) return true;
  if (Math.floor(state.header.tick / mind.every) % T.suffocateActs === 0) gameRules_damage(state, npc, 1, 0);
  return state.things.has(npc.id) && npc.health > 0;
}

function lifeHumans_act(state: GameState, npc: GameStateThing, mind: LifeMind, beings: readonly GameStateThing[]): void {
  const T = lifeHumans_TUNING;
  const A = lifeMind_ACTION;
  const home = gameColony_home(state, npc);
  const homeDist = home ? lifeMind_hops(state, npc.cell, home.cell) : 0;
  const homeAir = !!home && home.health * 2 >= thingTypes_get(home.type).maxHealth;
  const mine = gameState_inSlot(state, npc.id, gameState_SLOT.tank)?.value ?? 0;
  const options = lifeMind_social(state, npc, mind, beings);
  if (home && homeDist > T.homeRings) options.push({ action: A.home, score: 30, to: home });
  if (home && homeAir && mine < T.lowOxygen && !gameLiquid_zone(state, npc).breathable) options.push({ action: A.home, score: 50, to: home });
  if (home && homeAir && npc.tired >= lifeSleep_TUNING.slow) options.push({ action: A.home, score: 35, to: home }); // to rest
  const crew = lifeMind_nearest(state, npc, beings, lifeMind_TUNING.senseRings, (other) => lifeOpinion_group(other) === 0);
  if (crew) {
    const felt = lifeOpinion_felt(state, npc, 0);
    const theirs = gameState_inSlot(state, crew.thing.id, gameState_SLOT.tank)?.value ?? 0;
    const hostile = felt <= lifeMind_TUNING.attackBelow && (npc.hunger >= T.desperate || mine < T.lowOxygen);
    if (felt >= T.helpAbove) options.push(...lifeHumans_helpOptions(mine, theirs, crew));
    if (crew.hops <= 1 && hostile && theirs > mine + 300) options.push({ action: A.take, score: 75, to: crew.thing });
    if (crew.hops > 1 && hostile) options.push({ action: A.approach, score: 25, to: crew.thing });
  }
  const best = lifeMind_best(options);
  if (!lifeMind_perform(state, npc, mind, best) && best.to) lifeHumans_share(state, npc, best.to);

  if (crew && crew.hops <= T.talkRings && gameRandom_below(6, state.header.seed, state.header.tick, npc.id + 11, gameRandom_PURPOSE.behavior) === 0) {
    gameState_event(state, gameEvents_KIND.say, npc.id, lifeHumans_phrase(state, npc, best.action, mine));
  }
}

/** Helping someone short of oxygen: beside them, sharing; farther, running there. Whoever helps keeps a reserve. */
export function lifeHumans_helpOptions(mine: number, theirs: number, other: { thing: GameStateThing; hops: number }): LifeMindOption[] {
  const low = lifeHumans_TUNING.lowOxygen;
  if (theirs >= low || mine <= theirs + 300 || (mine + theirs) / 2 < low) return [];
  const A = lifeMind_ACTION;
  return [other.hops <= 1 ? { action: A.help, score: 60, to: other.thing } : { action: A.approach, score: 45, to: other.thing }];
}

/** Levels both tanks: gives when it has more, takes when it has less. */
export function lifeHumans_share(state: GameState, npc: GameStateThing, other: GameStateThing): void {
  npc.facing = lifeWalk_faceToward(state, npc, other.cell);
  gameSuit_transferOxygen(state, npc, other);
}

/** What an NPC astronaut says, from what it just chose and how it is doing. */
export function lifeHumans_phrase(state: GameState, npc: GameStateThing, action: number, mine: number): number {
  const A = lifeMind_ACTION;
  const P = lifeHumans_PHRASE;
  if (action === A.take) return P.giveOxygen;
  if (action === A.attack || action === A.chase) return gameRobot_PHRASE.angry;
  if (action === A.help) return P.offerOxygen;
  if (mine < lifeHumans_TUNING.lowOxygen) return P.needOxygen;
  if (action === A.follow) return gameRobot_PHRASE.friendly;
  if (npc.hunger >= lifeHumans_TUNING.desperate) return P.helpUs;
  if (npc.species === gameColony_GROUP.newCrew && state.header.activeTicks < (state.header.newCrew + 3) * 1200) return P.justLanded;
  if (npc.species === gameColony_GROUP.colony && lifeOpinion_felt(state, npc, 0) >= 7 && gameColony_plan(state).era === gameColony_ERA.during) return P.welcome;
  return gameRobot_PHRASE.greeting;
}
