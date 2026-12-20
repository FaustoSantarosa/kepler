// @file Story systems over time (VISION.md, ROADMAP phase 10): desperation, interference storms, eruptions, a planet exploding.
//
// Checked once a minute of active time (gameStory_TUNING.everyTicks), from the seed and the tick: same in every browser.
// Not built yet (TASKS): a colony and other crews by arrival time, a new human crew arriving (needs astronaut NPCs).
import type { GameState, GameStateThing } from './gameState';
import { gameState_at, gameState_event, gameState_spawn } from './gameState';
import { gameEvents_KIND } from './gameEvents';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import { gameRules_damage, gameRules_removeThing } from './gameRules';
import { gamePlanets_enter, gamePlanets_simulated } from './gamePlanets';
import { hexGrid_ring } from './hexGrid';
import { lifeRelations_species } from './lifeRelations';
import { thingTypes_get, thingTypes_id } from './thingTypes';

export const gameStory_TUNING = {
  everyTicks: 1200,
  /** Desperation: every N minutes, hungry individuals (hunger ≥ desperateHunger) and visitors lose 1 relation to the crew. */
  desperateHunger: 60,
  driftMinutes: 3,
  /** Interference storms: percent chance per minute (× planet interference + 1), length in ticks. */
  stormChance: 6,
  stormTicks: 1800,
  /** Eruptions on planets with a core (layers ≥ 2): percent chance per minute, damage within rings, rocks thrown out. */
  eruptionChance: 8,
  eruptionRings: 2,
  eruptionDamage: 2,
  eruptionRocks: 3,
  /** A planet explosion: possible after this many minutes, percent chance per minute; never the crew's planet. */
  explosionAfterMinutes: 30,
  explosionChance: 1,
} as const;

export function gameStory_tick(state: GameState): void {
  const h = state.header;
  if (h.storm > 0 && --h.storm === 0) gameState_event(state, gameEvents_KIND.storm, 0);
  if (h.activeTicks === 0 || h.activeTicks % gameStory_TUNING.everyTicks !== 0) return;
  const minute = Math.floor(h.activeTicks / gameStory_TUNING.everyTicks);
  const planets = gamePlanets_simulated(state);
  gameStory_desperation(state, minute, planets);
  for (const body of planets) {
    gamePlanets_enter(state, body);
    if (body === planets[0]) gameStory_storm(state, minute); // one storm counter for the whole system
    gameStory_eruption(state, minute);
  }
  gameStory_explosion(state, minute, planets);
}

/** Interference now (0..4): the planet's own level, +1 during a storm. For the voice effects. */
export function gameStory_interference(state: GameState): number {
  return state.planet.interference + (state.header.storm > 0 ? 1 : 0);
}

function gameStory_roll(state: GameState, minute: number, salt: number): number {
  return gameRandom_below(100, state.header.seed, minute, salt, gameRandom_PURPOSE.story);
}

function gameStory_desperation(state: GameState, minute: number, planets: number[]): void {
  if (minute % gameStory_TUNING.driftMinutes !== 0) return;
  for (const thing of state.things.values()) {
    if (!planets.includes(thing.body) || thing.health <= 0 || thing.relation <= 0) continue;
    const species = lifeRelations_species(state, thing);
    if (!species || species.intelligence < 2) continue;
    if (thing.hunger >= gameStory_TUNING.desperateHunger || thing.species === 1) thing.relation--;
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
  if (state.planet.layers < 2 || gameStory_roll(state, minute, 2 + salt) >= gameStory_TUNING.eruptionChance) return;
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
  for (let i = 0; i < gameStory_TUNING.eruptionRocks; i++) {
    const at = area[gameRandom_below(area.length, state.header.seed, minute, 10 + i + salt, gameRandom_PURPOSE.story)];
    const thrown = gameState_spawn(state, rock, at);
    thrown.z += 200; // falls back down (and may hurt what it lands on)
  }
}

function gameStory_explosion(state: GameState, minute: number, planets: number[]): void {
  const h = state.header;
  if (minute < gameStory_TUNING.explosionAfterMinutes || h.destroyed !== 0) return;
  if (gameStory_roll(state, minute, 4) >= gameStory_TUNING.explosionChance) return;
  // Never a planet with crew on it, nor the ship's.
  const candidates = state.system.bodies.filter((b) => b.kind !== 'star' && !planets.includes(b.index + 1) && b.index + 1 !== h.planetBody);
  if (candidates.length === 0) return;
  const body = candidates[gameRandom_below(candidates.length, h.seed, minute, 5, gameRandom_PURPOSE.story)];
  h.destroyed |= 1 << body.index;
  for (const thing of [...state.things.values()]) if (thing.body === body.index + 1) gameRules_removeThing(state, thing.id);
  gameState_event(state, gameEvents_KIND.explosion, body.index);
}
