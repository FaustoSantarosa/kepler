// @file Fills a new flight's planet from the seed (landmarks, loose things, the ship) and places astronauts with their suits.
//
// Everything here follows from the seed, so a world can be rebuilt exactly. The world generator (worldGen.ts) decides
// the planet; this file puts things on it.
import { config_Z_UNITS_PER_LAYER } from '../../shared/config';
import type { GameState, GameStateThing } from './gameState';
import { gameState_SLOT, gameState_blocked, gameState_newSuit, gameState_remove, gameState_spawn } from './gameState';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import { hexGrid_distance2, hexGrid_neighborAngle, hexGrid_ring } from './hexGrid';
import { thingTypes_get, thingTypes_id } from './thingTypes';

/** Full meters. Oxygen 3000 ticks = 2.5 minutes of breathing from a full tank (tuned in gameSurvival.ts). */
export const gameWorld_FULL = { oxygen: 3000, feeding: 6000, battery: 3000, fuel: 400 } as const;

/** How many of each loose thing a planet gets (before difficulty scarcity). */
const SCATTER: [string, number][] = [
  ['tree', 90], ['menhir', 12], ['rock', 70], ['boulder', 25], ['dust', 160], ['fruit', 30], ['redBerry', 20],
  ['healRoot', 8], ['copper', 15], ['oxygenBubble', 0], ['battery', 6], ['wood', 10], ['beam', 3],
];

/** Things that only grow where there is air and a mild climate. */
const LIVING = new Set(['tree', 'fruit', 'redBerry', 'healRoot', 'wood']);

export function gameWorld_underSea(state: GameState, cell: number): boolean {
  return state.planet.hasSea && state.ground[cell] < state.planet.seaLevel;
}

/** A dry, fairly flat cell for the ship (tries cells in seed order). */
function gameWorld_landingCell(state: GameState): number {
  const grid = state.grid;
  let fallback = 0;
  for (let attempt = 0; attempt < 400; attempt++) {
    const cell = gameRandom_below(grid.cellCount, state.header.seed, 0, attempt, gameRandom_PURPOSE.worldPlace);
    if (gameWorld_underSea(state, cell)) continue;
    fallback = cell;
    const ring = hexGrid_ring(grid, cell, 3);
    const heights = ring.map((c) => state.ground[c]);
    if (Math.max(...heights) - Math.min(...heights) < 30 && !ring.some((c) => gameWorld_underSea(state, c))) return cell;
  }
  return fallback;
}

/**
 * Puts the ship and the scattered things on the planet. Returns the ship's cell.
 * withShip false (a planet first reached by flying there): only the scattered things; returns -1.
 */
export function gameWorld_populate(state: GameState, scarcityPercent = 100, withShip = true): number {
  const seed = state.header.seed;
  const grid = state.grid;
  if (!withShip) {
    gameWorld_scatter(state, scarcityPercent, new Set());
    return -1;
  }
  const shipCell = gameWorld_landingCell(state);
  const ship = gameState_spawn(state, thingTypes_id('ship'), shipCell, { facing: 0 });
  const keepClear = new Set(hexGrid_ring(grid, shipCell, 5));

  // Ship supplies on the ground next to it (fewer on harder flights, see crash in gameSurvival).
  const supplies = ['tank', 'tank', 'ductTape', 'battery', 'fruit', 'fruit'];
  const nearShip = hexGrid_ring(grid, shipCell, 4).filter((c) => !hexGrid_ring(grid, shipCell, 2).includes(c));
  supplies.forEach((key, i) => {
    const cell = nearShip[gameRandom_below(nearShip.length, seed, 0, 1000 + i, gameRandom_PURPOSE.worldPlace)];
    const thing = gameState_spawn(state, thingTypes_id(key), cell);
    if (key === 'tank') thing.value = gameWorld_FULL.oxygen;
  });

  gameWorld_scatter(state, scarcityPercent, keepClear);
  return ship.cell;
}

/** Landmarks and loose things from the seed (living ones only where there is air and a mild climate). */
function gameWorld_scatter(state: GameState, scarcityPercent: number, keepClear: Set<number>): void {
  const seed = state.header.seed;
  const grid = state.grid;
  const salt = state.planet.bodyIndex * 100000; // each planet gets its own scatter
  let serial = 1 + salt;
  const barren = state.planet.air === 'none' || state.planet.temperature < -40 || state.planet.temperature > 70;
  for (const [key, baseCount] of SCATTER) {
    const type = thingTypes_id(key);
    const count = Math.floor((baseCount * (key === 'tree' || key === 'menhir' || key === 'boulder' ? 100 : scarcityPercent)) / 100);
    for (let i = 0; i < count; i++) {
      serial++;
      const cell = gameRandom_below(grid.cellCount, seed, 0, serial, gameRandom_PURPOSE.worldPlace);
      if (keepClear.has(cell) && !thingTypes_get(type).standable) continue;
      if (gameWorld_underSea(state, cell)) continue; // sea life is placed by the life generator
      if (barren && LIVING.has(key)) continue;
      if (gameState_blocked(state, 1, cell, 0)) continue;
      const facing = gameRandom_below(12, seed, 0, serial, gameRandom_PURPOSE.worldKind) * 2;
      const thing = gameState_spawn(state, type, cell, { facing });
      if (thing.z > config_Z_UNITS_PER_LAYER - 64) gameState_remove(state, thing.id);
    }
  }
}

/** Grass tufts wanted per cell, out of 8, by ground material (soil, sand, rock, snow, seabed, ash). */
const GRASS_CHANCE = [8, 1, 2, 0, 0, 0];

/**
 * Grass tufts per cell (0..3), from the seed alone. Grass is the most common life, so it is never stored as things:
 * like any untouched thing it is regenerated from the seed (LIFE.md §3). None where the planet is barren or under sea.
 */
export function gameWorld_grass(state: GameState): Uint8Array {
  const grid = state.grid;
  const tufts = new Uint8Array(grid.cellCount);
  const barren = state.planet.air === 'none' || state.planet.temperature < -40 || state.planet.temperature > 70;
  if (barren) return tufts;
  const seed = state.header.seed;
  for (let c = 0; c < grid.cellCount; c++) {
    if (gameWorld_underSea(state, c)) continue;
    const chance = GRASS_CHANCE[state.material[c]] ?? 0;
    // Three tries per cell, each grows a tuft with chance/8 (the third one less often).
    for (let k = 0; k < 3 && chance > 0; k++) {
      if (gameRandom_below(8, seed, state.planet.bodyIndex, c * 3 + k, gameRandom_PURPOSE.grass) < chance - (k === 2 ? 3 : 0)) tufts[c]++;
    }
  }
  return tufts;
}

/** Adds an astronaut for a player next to the ship (first free cell), with a full suit and starting items. */
export function gameWorld_addAstronaut(state: GameState, playerId: string, name: string): GameStateThing {
  const ship = [...state.things.values()].find((t) => t.type === thingTypes_id('ship'));
  const center = ship?.cell ?? 0;
  const ring = hexGrid_ring(state.grid, center, 7).slice(61); // ring 5+: clear of the ship (2 rings) so the camera behind sees past it
  const cell = ring.find((c) => !gameState_blocked(state, 1, c, 0)) ?? center;
  const astronaut = gameState_spawn(state, thingTypes_id('astronaut'), cell, { facing: gameWorld_facingAway(state, cell, center) });
  state.players.set(playerId, { id: playerId, name, thingId: astronaut.id, keys: 0, prevKeys: 0, ready: 0 });
  gameWorld_equip(state, astronaut);
  return astronaut;
}

/** A fresh suit and the starting kit: tank, helmet (comm device), jetpack, storage backpack with 2 duct tapes. */
export function gameWorld_equip(state: GameState, astronaut: GameStateThing): void {
  const suit = gameState_newSuit(astronaut.id);
  suit.feeding = gameWorld_FULL.feeding;
  suit.battery = gameWorld_FULL.battery;
  suit.temperature = 20;
  suit.helmetOn = 1;
  state.suits.set(astronaut.id, suit);
  const gameWorld_held = (key: string, slot: number, value = 0) =>
    gameState_spawn(state, thingTypes_id(key), astronaut.cell, { holder: astronaut.id, slot, value });
  gameWorld_held('tank', gameState_SLOT.tank, gameWorld_FULL.oxygen);
  // helmet value: comm device health, emit (low 4 bits) and receive (next 4 bits), 15 = perfect.
  gameWorld_held('helmet', gameState_SLOT.helmet, 15 + 15 * 16);
  gameWorld_held('jetpack', gameState_SLOT.jetpack, gameWorld_FULL.fuel);
  gameWorld_held('backpack', gameState_SLOT.backpack);
  gameWorld_held('ductTape', gameState_SLOT.storage);
  gameWorld_held('ductTape', gameState_SLOT.storage);
}

/** The facing (24 steps) from `cell` toward the neighbor farthest from `from`: start looking away from the ship. */
function gameWorld_facingAway(state: GameState, cell: number, from: number): number {
  const grid = state.grid;
  let best = 0;
  let bestDistance = -1;
  for (let k = 0; k < grid.neighborCount[cell]; k++) {
    const d = hexGrid_distance2(grid, grid.neighbors[cell * 6 + k], from);
    if (d > bestDistance) {
      bestDistance = d;
      best = k;
    }
  }
  return hexGrid_neighborAngle(grid, cell, best);
}
