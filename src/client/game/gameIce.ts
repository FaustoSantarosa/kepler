// @file Moving ice as the rules see it (decision 0088): a sheet over the sea where it is frozen now, its top a little over the highest tide. What is above stands on it; what is wholly under keeps it as a roof; what floats or sticks out is lifted when it forms.
//
// Ice that never melts is ground (worldPlanet); this is only the ice that comes and goes. Holes to the caves never freeze over.
import { gameCave_LAYER, gameCave_ceilingAt, gameCave_terrainAt } from './gameCave';
import type { GameState, GameStateThing } from './gameState';
import { gameState_skyTick } from './gameState';
import { thingTypes_get } from './thingTypes';
import { worldBodyClimate_sky } from './worldBodyClimate';
import { worldBodyFit_cells } from './worldBodyFit';
import { worldBodyGame_first } from './worldBodyGame';
import { worldBody_CONFIG } from './worldBody';
import { worldIce_KIND, worldIce_frozen } from './worldIce';
import { worldPlanet_ICE, worldPlanet_ICE_OVER_TIDE } from './worldPlanet';
import { worldTide_highest } from './worldTide';

/** How thick the sheet is (z units). */
const THICK = 4;

/** Whether the sea at a cell of the entered planet is under moving ice at a sky tick. */
export function gameIce_frozen(state: GameState, cell: number, tick = gameState_skyTick(state)): boolean {
  const { bodyIndex } = state.planet;
  const game = worldBodyGame_first(state.system, bodyIndex);
  if (!game || game.map.ice[cell] !== worldIce_KIND.sometimes || game.map.hole[cell]) return false;
  const { size } = state.system.bodies[bodyIndex];
  return worldIce_frozen(game.climate, game.map.temperature[cell], worldBodyFit_cells(size).y[cell], worldBodyClimate_sky(state.system, bodyIndex, tick).season);
}

/** The moving ice's top over a cell now (z units), or null where there is none. */
export function gameIce_top(state: GameState, cell: number): number | null {
  return gameIce_frozen(state, cell) ? worldTide_highest(state) + worldPlanet_ICE_OVER_TIDE : null;
}

/** Whether a thing has room wholly under ice with that top. What floats never does: it is lifted. */
function gameIce_under(thing: GameStateThing, top: number): boolean {
  const { height, floats } = thingTypes_get(thing.type);
  return !floats && thing.z + height <= top - THICK;
}

/** The terrain for a thing (`thingId`, 0 = one that comes from above): the ground, or the ice over it when the thing is not under it. Ice at `belowZ` or higher does not count. */
export function gameIce_floor(state: GameState, layer: number, cell: number, thingId: number, belowZ = Infinity): number {
  const floor = gameCave_terrainAt(state, layer, cell);
  const top = layer === gameCave_LAYER ? null : gameIce_top(state, cell);
  if (top === null || top >= belowZ) return floor;
  const thing = thingId ? state.things.get(thingId) : undefined;
  return thing && gameIce_under(thing, top) ? floor : Math.max(floor, top);
}

/** What is over a thing on a cell (z units): a cave's ceiling, or the ice it is under. */
export function gameIce_ceiling(state: GameState, thing: GameStateThing, cell: number): number {
  const top = thing.layer === gameCave_LAYER ? null : gameIce_top(state, cell);
  return top !== null && gameIce_under(thing, top) ? top - THICK : gameCave_ceilingAt(state, thing.layer, cell);
}

/** The ice's underside over a swimmer's cell; Infinity in open water. */
export function gameIce_roof(state: GameState, layer: number, cell: number): number {
  const top = layer === gameCave_LAYER ? null : gameIce_top(state, cell);
  return top === null ? Infinity : top - THICK;
}

/** The sea froze round a thing that floats or sticks out of it: it ends on the ice. */
export function gameIce_lift(state: GameState, thing: GameStateThing): void {
  if (thing.layer === gameCave_LAYER) return;
  const top = gameIce_top(state, thing.cell);
  if (top === null || thing.z >= top || gameIce_under(thing, top)) return;
  thing.z = top;
  thing.vz = 0;
}

/** A held thing about to be put down: on its carrier's layer and at its hands' height, so it lands on the side of the ice its carrier is on. */
export function gameIce_putDown(state: GameState, thing: GameStateThing): void {
  let carrier = state.things.get(thing.holder);
  while (carrier && carrier.holder !== 0) carrier = state.things.get(carrier.holder);
  if (!carrier) return;
  thing.layer = carrier.layer;
  thing.z = carrier.z + (thingTypes_get(carrier.type).height >> 1);
}

/** The moving ice for drawing; undefined on a body without any. */
export interface GameIceView {
  /** Its top (z units), and which ice of the palette it is made of (worldPlanet_MATERIAL). */
  top: number;
  material: number;
  /** Cells where it comes and goes (1). */
  moving: Uint8Array;
  /** Frozen where cold − lean × season > 0 (season −1 … 1), in degrees, for every cell: its edge runs between the cells. */
  cold: Float32Array;
  lean: Float32Array;
}

/** Degrees over freezing at a hole, so that the ice always leaves it open. */
const HOLE = 15;

export function gameIce_view(state: GameState): GameIceView | undefined {
  const { bodyIndex } = state.planet;
  const game = worldBodyGame_first(state.system, bodyIndex);
  const ocean = game?.values.ocean;
  if (!game || !ocean || !game.map.ice.includes(worldIce_KIND.sometimes)) return undefined;
  const { map, climate } = game;
  const { y } = worldBodyFit_cells(state.system.bodies[bodyIndex].size);
  const freezing = worldBody_CONFIG.freezing[ocean];
  return {
    top: worldTide_highest(state) + worldPlanet_ICE_OVER_TIDE, material: worldPlanet_ICE[ocean],
    moving: Uint8Array.from(map.ice, (kind, c) => (kind === worldIce_KIND.sometimes && !map.hole[c] ? 1 : 0)),
    cold: Float32Array.from(map.temperature, (mean, c) => (map.hole[c] ? -HOLE : freezing - mean)),
    lean: Float32Array.from(map.temperature, (_, c) => (map.hole[c] ? 0 : (climate.swingSeason * y[c]) / 1000)),
  };
}
