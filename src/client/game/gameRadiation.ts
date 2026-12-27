// @file Where there is radiation (user 2026-12-25): near uranium, and under the sun on a CB with no atmosphere. Nowhere else: air stops it, night and the rock over a cave too. Whole numbers, 0 none … 9 deadly (harmful: gameSurvival).
import { gameCave_LAYER, gameCave_carrierLayer } from './gameCave';
import { gameMaterials_id } from './gameMaterials';
import type { GameState, GameStateThing } from './gameState';
import { gameState_at, gameState_heldBy, gameState_skyTick } from './gameState';
import { hexGrid_ring } from './hexGrid';
import { worldBodyClimate_height, worldBodyClimate_sky } from './worldBodyClimate';
import { worldCave_KIND } from './worldCave';

/** Raw uranium in reach or carried, and up to `rings` cells away: shown by the suit, under what hurts. */
const URANIUM = { rings: 3, close: 3, far: 2 } as const;

/** Radiation where a thing is (for a carried one, where its carrier is); shelter is not counted. */
export function gameRadiation_at(state: GameState, thing: GameStateThing): number {
  const layer = thing.holder === 0 ? thing.layer : gameCave_carrierLayer(state, thing);
  return Math.max(gameRadiation_sun(state, thing.cell, layer), gameRadiation_uranium(state, thing, layer));
}

function gameRadiation_sun(state: GameState, cell: number, layer: number): number {
  const { planet } = state;
  if (planet.air !== 'none') return 0;
  if (layer === gameCave_LAYER && state.cave?.kind[cell] === worldCave_KIND.open) return 0;
  const sky = worldBodyClimate_sky(state.system, planet.bodyIndex, gameState_skyTick(state));
  return worldBodyClimate_height(state.system.bodies[planet.bodyIndex]?.size ?? 0, cell, sky) > 0 ? Math.max(1, planet.radiation) : 0;
}

function gameRadiation_uranium(state: GameState, thing: GameStateThing, layer: number): number {
  const uranium = gameMaterials_id('uranium');
  const gameRadiation_has = (cell: number) => gameState_at(state, layer, cell).some((id) => state.things.get(id)?.material === uranium);
  if (gameState_heldBy(state, thing.id).some((held) => held.material === uranium)) return URANIUM.close;
  if (hexGrid_ring(state.grid, thing.cell, 1).some(gameRadiation_has)) return URANIUM.close;
  return hexGrid_ring(state.grid, thing.cell, URANIUM.rings).some(gameRadiation_has) ? URANIUM.far : 0;
}
