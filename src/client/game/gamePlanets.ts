// @file Split crew: which planets are simulated (those with a crew member on them), loading and entering each one's world.
//
// A world (grid, ground, materials, conditions, index of lying things) is built from the seed the first time a planet
// is entered and kept loaded. Rules work on the entered world: gameStep enters each simulated planet in body order.
import type { GameState } from './gameState';
import { gameState_newWorld, gameState_reindex, gameState_use } from './gameState';
import { hexGrid_get } from './hexGrid';
import { worldPlanet_build } from './worldPlanet';

/** Body index + 1 of the planet the flight started on (or the ship's, when known). */
export function gamePlanets_home(state: GameState): number {
  return state.header.planetBody || state.system.landing + 1;
}

/** Makes `body` (index + 1) the entered world, building it from the seed the first time. */
export function gamePlanets_enter(state: GameState, body: number): void {
  if (body === state.here && state.worlds.has(body)) return;
  const known = state.worlds.get(body);
  if (known) return gameState_use(state, known);
  const def = state.system.bodies[body - 1];
  if (!def) return;
  const world = gameState_newWorld(body, hexGrid_get(def.size));
  state.worlds.delete(0); // the placeholder from gameState_create
  state.worlds.set(body, world);
  gameState_use(state, world);
  worldPlanet_build(state, def);
  gameState_reindex(state);
}

/** Planets with a crew member on them (aboard the ship counts as the ship's planet), in body order. */
export function gamePlanets_simulated(state: GameState): number[] {
  const bodies = new Set<number>();
  for (const player of state.players.values()) {
    const astro = state.things.get(player.thingId);
    if (astro && astro.body > 0) bodies.add(astro.body);
  }
  if (bodies.size === 0) bodies.add(gamePlanets_home(state));
  return [...bodies].sort((a, b) => a - b);
}

/** The planet a player is on (their astronaut's body; the ship's planet when they have none). */
export function gamePlanets_of(state: GameState, playerId: string): number {
  const player = state.players.get(playerId);
  const astro = player ? state.things.get(player.thingId) : undefined;
  return astro && astro.body > 0 ? astro.body : gamePlanets_home(state);
}

/** Enters the world of a player (what this browser draws and its HUD reads). */
export function gamePlanets_focus(state: GameState, playerId: string): void {
  gamePlanets_enter(state, gamePlanets_of(state, playerId));
}
