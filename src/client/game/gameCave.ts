// @file The caves as the rules see them (layer 0, decision 0023): the terrain and the ceiling a thing meets on a layer,
// where cave rock blocks, and the air and temperature where a thing is (a cave system's own, else the surface's). The heights come from worldCave (state.cave); layer 1 is the surface.
import type { GameState, GameStateThing } from './gameState';
import { worldCave_KIND } from './worldCave';
import type { WorldBodyGameAmbient, WorldBodyGameZone } from './worldBodyGame';
import { gameState_skyTick } from './gameState';
import { worldBodyClimate_caveDelta, worldBodyClimate_delta, worldBodyClimate_sky } from './worldBodyClimate';
import { worldBodyGame_breathable, worldBodyGame_of } from './worldBodyGame';

/** The cave layer (layer 1 is the surface). */
export const gameCave_LAYER = 0;

/**
 * The terrain's height (z units) on a layer: the surface's ground on layer 1 (a hole's is its cave floor), the cave
 * floor on layer 0 (rock has none: gameCave_rock blocks it).
 */
export function gameCave_terrainAt(state: GameState, layer: number, cell: number): number {
  if (layer === 1) return state.ground[cell];
  if (layer === gameCave_LAYER && state.cave) return state.cave.floor[cell];
  return 0;
}

/** The ceiling over a cell on a layer (z units): the cave's on layer 0, none (Infinity) on the surface or over a hole. */
export function gameCave_ceilingAt(state: GameState, layer: number, cell: number): number {
  const cave = state.cave;
  if (layer !== gameCave_LAYER || !cave) return Infinity;
  const kind = cave.kind[cell];
  if (kind === worldCave_KIND.hole) return Infinity;
  return kind === worldCave_KIND.open ? cave.ceiling[cell] : cave.floor[cell];
}

/** True on layer 0 where there is no cave to stand in (rock, or the edge where floor and ceiling meet). */
export function gameCave_rock(state: GameState, layer: number, cell: number): boolean {
  if (layer !== gameCave_LAYER) return false;
  const kind = state.cave ? state.cave.kind[cell] : worldCave_KIND.rock;
  return kind === worldCave_KIND.rock || kind === worldCave_KIND.edge;
}

/** A hole or its pinched rim on the surface: nothing is built, scattered or grown there. */
export function gameCave_opening(state: GameState, cell: number): boolean {
  const cave = state.cave;
  return !!cave && (cave.kind[cell] === worldCave_KIND.hole || cave.rim[cell] === 1);
}

/** A surface cell the sea never covers although it lies below its level: a dry cave's hole or rim. */
export function gameCave_drySurface(state: GameState, cell: number): boolean {
  return !!state.cave && state.cave.dry[cell] === 1;
}

/** Radiation where a thing is: the rock over a cave stops it; under the open sky (a hole too) it is the planet's. */
export function gameCave_radiation(state: GameState, thing: GameStateThing): number {
  const layer = thing.holder === 0 ? thing.layer : gameCave_carrierLayer(state, thing);
  return layer === gameCave_LAYER && state.cave?.kind[thing.cell] === worldCave_KIND.open ? 0 : state.planet.radiation;
}

/** The layer a held thing lands on when put down: its holder's (or whatever carries the holder): the surface or a cave. */
export function gameCave_carrierLayer(state: GameState, thing: GameStateThing): number {
  let carrier = state.things.get(thing.holder);
  while (carrier && carrier.holder !== 0) carrier = state.things.get(carrier.holder);
  return carrier ? carrier.layer : thing.layer;
}

/**
 * The conditions where a thing lies (its holder's for a carried thing): in a cave (layer 0) that cave's own ambient and
 * temperature; elsewhere the surface's air and the temperature of the cell (breathable: oxygen at a habitable temperature).
 */
export function gameCave_zone(state: GameState, thing: GameStateThing): WorldBodyGameZone {
  const planet = state.planet;
  const layer = thing.holder === 0 ? thing.layer : gameCave_carrierLayer(state, thing);
  const pocket = layer === gameCave_LAYER && state.cave ? state.cave.pocket[thing.cell] : -1;
  const own = pocket >= 0 ? planet.caveZones[pocket] : undefined;
  // Right now: the middle plus the day's and the season's swing (worldBodyClimate); a cave by its center cell's share.
  const game = worldBodyGame_of(state.system, planet.bodyIndex);
  const sky = game ? worldBodyClimate_sky(state.system, planet.bodyIndex, gameState_skyTick(state)) : null;
  const size = state.system.bodies[planet.bodyIndex]?.size ?? 0;
  if (own) {
    const center = own.center ?? -1;
    const temperature = own.temperature + (game && sky && center >= 0 ? worldBodyClimate_caveDelta(game.values, size, center, sky) : 0);
    return { ...own, temperature, breathable: worldBodyGame_breathable(own.ambient, temperature) };
  }
  const ambient = planet.air as WorldBodyGameAmbient;
  const temperature = (planet.temperatures[thing.cell] ?? planet.temperature) + (game && sky ? worldBodyClimate_delta(game.values, size, thing.cell, sky) : 0);
  return { ambient, breathable: worldBodyGame_breathable(ambient, temperature), temperature };
}
