// @file Story systems over time (VISION.md, ROADMAP phase 10): desperation, storms, eruptions, a planet exploding, a new crew landing.
//
// Checked once a minute of active time (gameStory_TUNING.everyTicks), from the seed and the tick: same in every browser.
// Other humans (colony, other crews, the new crew) are placed by gameColony.ts; the radio at the start tells where.
// A planet's core gives 5 minutes of warning before it explodes (header.doomBody / doomTick): eruptions get more frequent
// and the suit instruments show it. It may be the crew's planet: whoever is on it then dies (not those flying away).
import type { GameState, GameStateThing } from './gameState';
import { gameState_at, gameState_event, gameState_spawn } from './gameState';
import { gameEvents_KIND } from './gameEvents';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import { gameRules_damage, gameRules_kill, gameRules_removeThing } from './gameRules';
import { gamePlanets_enter, gamePlanets_simulated } from './gamePlanets';
import { hexGrid_ring } from './hexGrid';
import { lifeRelations_isCrew, lifeRelations_species } from './lifeRelations';
import { gameColony_isNpc, gameColony_minutesHere, gameColony_newCrew, gameColony_plan, gameColony_radio, gameColony_TUNING } from './gameColony';
import { thingTypes_get, thingTypes_id } from './thingTypes';

export const gameStory_TUNING = {
  everyTicks: 1200,
  /** Desperation: every N minutes, hungry individuals (hunger ≥ desperateHunger) and visitors lose 1 relation to the crew. */
  desperateHunger: 60,
  driftMinutes: 3,
  /** Interference storms: percent chance per minute (× planet interference + 1), length in ticks. */
  stormChance: 6,
  stormTicks: 1800,
  /**
   * Eruptions on planets with a core (layers ≥ 2): percent chance per minute, damage within rings (not the crew's ship),
   * rocks thrown out of the vent in random directions, flying rockHops cells (min, max) like thrown things: whatever
   * they hit (ships too) takes the rock's hitDamage, and a ship hit may lose devices (gameShipDevices_hit).
   */
  eruptionChance: 8,
  eruptionRings: 2,
  eruptionDamage: 2,
  eruptionRocks: 5,
  eruptionRockHops: [3, 9] as const,
  /** A planet explosion: possible after this many minutes, percent chance per minute; warned this many minutes before. */
  explosionAfterMinutes: 30,
  explosionChance: 1,
  doomMinutes: 5,
  /** Eruptions on a doomed planet are this many times as likely (also without a core). */
  doomEruptions: 4,
  /** Tick (active) of the radio message at the start. */
  radioTick: 60,
} as const;

export function gameStory_tick(state: GameState): void {
  const h = state.header;
  if (h.storm > 0 && --h.storm === 0) gameState_event(state, gameEvents_KIND.storm, 0);
  if (h.activeTicks === gameStory_TUNING.radioTick) gameColony_radio(state);
  if (h.activeTicks === 0 || h.activeTicks % gameStory_TUNING.everyTicks !== 0) return;
  const minute = Math.floor(h.activeTicks / gameStory_TUNING.everyTicks);
  const planets = gamePlanets_simulated(state);
  gameStory_desperation(state, minute, planets);
  for (const body of planets) {
    gamePlanets_enter(state, body);
    if (body === planets[0]) gameStory_storm(state, minute); // one storm counter for the whole system
    gameStory_eruption(state, minute);
  }
  gameStory_arrival(state, minute, planets);
  gameStory_explosion(state, minute);
}

/** Interference now (0..4): the planet's own level, +1 during a storm. For the voice effects. */
export function gameStory_interference(state: GameState): number {
  return state.planet.interference + (state.header.storm > 0 ? 1 : 0);
}

function gameStory_roll(state: GameState, minute: number, salt: number): number {
  return gameRandom_below(100, state.header.seed, minute, salt, gameRandom_PURPOSE.story);
}

/**
 * Other humans grow desperate the longer they are stranded (counted from THEIR arrival); every few minutes the hungry
 * and desperate lose 1 relation to the crew. Help (food shared or given) lowers hunger, which stops the drift.
 * Suited visitors drift unless recently fed (hunger below 20).
 */
function gameStory_desperation(state: GameState, minute: number, planets: number[]): void {
  const T = gameStory_TUNING;
  const plan = gameColony_plan(state);
  const drift = minute % T.driftMinutes === 0;
  for (const thing of state.things.values()) {
    if (!planets.includes(thing.body) || thing.health <= 0 || thing.holder !== 0) continue;
    if (gameColony_isNpc(state, thing)) {
      if (gameColony_minutesHere(state, plan, thing.species, minute) >= gameColony_TUNING.settleMinutes) {
        thing.hunger = Math.min(100, thing.hunger + gameColony_TUNING.desperationPerMinute);
      }
    } else {
      const species = lifeRelations_species(state, thing);
      if (!species || species.intelligence < 2) continue;
    }
    if (drift && thing.relation > 0 && (thing.hunger >= T.desperateHunger || (thing.species === 1 && thing.hunger >= 20 && !gameColony_isNpc(state, thing)))) thing.relation--;
  }
}

/** A new human crew lands near a crew member on foot (waits while everyone is aboard the ship). */
function gameStory_arrival(state: GameState, minute: number, planets: number[]): void {
  const due = gameColony_plan(state).newCrewMinute;
  if (!due || minute < due || state.header.newCrew) return;
  for (const body of planets) {
    gamePlanets_enter(state, body);
    for (const player of state.players.values()) {
      const astro = state.things.get(player.thingId);
      if (!astro || astro.body !== body || astro.holder !== 0 || astro.health <= 0) continue;
      if (gameColony_newCrew(state, minute, astro)) return;
    }
  }
}

function gameStory_storm(state: GameState, minute: number): void {
  if (state.header.storm > 0) return;
  if (gameStory_roll(state, minute, 1) >= gameStory_TUNING.stormChance * (state.planet.interference + 1)) return;
  state.header.storm = gameStory_TUNING.stormTicks;
  gameState_event(state, gameEvents_KIND.storm, 1);
}

function gameStory_eruption(state: GameState, minute: number): void {
  const salt = state.here * 64; // each simulated planet rolls its own
  const doomed = state.header.doomBody === state.here;
  if (state.planet.layers < 2 && !doomed) return;
  const chance = gameStory_TUNING.eruptionChance * (doomed ? gameStory_TUNING.doomEruptions : 1);
  if (gameStory_roll(state, minute, 2 + salt) >= chance) return;
  const grid = state.grid;
  const cell = gameRandom_below(grid.cellCount, state.header.seed, minute, 3 + salt, gameRandom_PURPOSE.story);
  const area = hexGrid_ring(grid, cell, gameStory_TUNING.eruptionRings);
  gameState_event(state, gameEvents_KIND.eruption, cell);
  const hit: GameStateThing[] = [];
  for (const c of area) for (const id of gameState_at(state, 1, c)) {
    const thing = state.things.get(id);
    if (thing && thingTypes_get(thing.type).key !== 'ship') hit.push(thing);
  }
  for (const thing of hit) if (state.things.has(thing.id)) gameRules_damage(state, thing, gameStory_TUNING.eruptionDamage, 0);
  const rock = thingTypes_id('rock');
  const [minHops, maxHops] = gameStory_TUNING.eruptionRockHops;
  for (let i = 0; i < gameStory_TUNING.eruptionRocks; i++) {
    const gameStory_pick = (n: number, k: number) => gameRandom_below(n, state.header.seed, minute, 10 + 4 * i + k + salt, gameRandom_PURPOSE.story);
    const thrown = gameState_spawn(state, rock, cell);
    thrown.z += 70;
    thrown.vz = 6;
    thrown.facing = gameStory_pick(24, 0);
    thrown.parity = gameStory_pick(2, 1);
    thrown.flight = minHops + gameStory_pick(maxHops - minHops + 1, 2); // flies out of the vent; hits what is in the way (gameStep_fly)
    thrown.thrower = 0;
  }
}

/** After a while, a planet's core may become unstable (5 minutes' warning), then the planet explodes. Any body, the crew's too. */
function gameStory_explosion(state: GameState, minute: number): void {
  const h = state.header;
  const T = gameStory_TUNING;
  if (h.doomBody) {
    if (h.activeTicks >= h.doomTick) gameStory_explode(state, h.doomBody - 1);
    else gameState_event(state, gameEvents_KIND.doom, h.doomBody - 1, Math.ceil((h.doomTick - h.activeTicks) / T.everyTicks));
    return;
  }
  if (minute < T.explosionAfterMinutes || h.destroyed !== 0) return; // at most one per game
  if (gameStory_roll(state, minute, 4) >= T.explosionChance) return;
  const candidates = state.system.bodies.filter((b) => b.kind !== 'star');
  if (candidates.length === 0) return;
  const body = candidates[gameRandom_below(candidates.length, h.seed, minute, 5, gameRandom_PURPOSE.story)];
  h.doomBody = body.index + 1;
  h.doomTick = h.activeTicks + T.doomMinutes * T.everyTicks;
  gameState_event(state, gameEvents_KIND.doom, body.index, T.doomMinutes);
}

/** The planet is gone: crew members on it die (the game ends); everything else on it is lost. The flying ship escapes. */
function gameStory_explode(state: GameState, index: number): void {
  const h = state.header;
  const body = index + 1;
  h.destroyed |= 1 << index;
  h.doomBody = 0;
  h.doomTick = 0;
  const ship = [...state.things.values()].find((t) => thingTypes_get(t.type).key === 'ship');
  const flying = h.shipMode === 1 && ship ? gameStory_carried(state, ship.id) : new Set<number>();
  for (const thing of [...state.things.values()]) {
    if (thing.body !== body || flying.has(thing.id) || !state.things.has(thing.id)) continue;
    if (lifeRelations_isCrew(state, thing.id)) {
      if (thing.health > 0) gameRules_kill(state, thing);
      continue;
    }
    if (thing.holder === 0 || !lifeRelations_isCrew(state, thing.holder)) gameRules_removeThing(state, thing.id);
  }
  gameState_event(state, gameEvents_KIND.explosion, index);
}

/** A thing and everything it carries, at any depth. */
function gameStory_carried(state: GameState, rootId: number): Set<number> {
  const ids = new Set<number>([rootId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const t of state.things.values()) if (t.holder !== 0 && ids.has(t.holder) && !ids.has(t.id)) {
      ids.add(t.id);
      grew = true;
    }
  }
  return ids;
}
