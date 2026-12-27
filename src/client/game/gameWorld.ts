// @file Fills a new flight's planet from the seed (landmarks, loose things, the ship) and places astronauts with their suits.
//
// Everything here follows from the seed, so a world can be rebuilt exactly. The world generator (worldGen.ts) decides
// the planet; this file puts things on it.
import { gameMaterials_CONFIG, gameMaterials_hasSize, gameMaterials_id, gameMaterials_isRock } from './gameMaterials';
import type { GameMaterialsCbEntry } from './gameMaterialsCb';
import { gameMaterialsCb_of } from './gameMaterialsCb';
import { gameRock_count } from './gameRock';
import { gameRoom_find, gameRoom_free, gameRoom_keeps } from './gameRoom';
import { config_JETPACK, config_LIGHT, config_TICK_RATE_HZ, config_Z_UNITS_PER_LAYER } from '../../shared/config';
import type { GameState, GameStateThing } from './gameState';
import { worldTide_highest, worldTide_lowest } from './worldTide';
import { gameState_SLOT, gameState_blocked, gameState_newSuit, gameState_remove, gameState_spawn } from './gameState';
import { gameCrew_nameValue } from './gameCrew';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import { hexGrid_distance2, hexGrid_neighborAngle, hexGrid_ring } from './hexGrid';
import { gameCave_LAYER, gameCave_drySurface, gameCave_opening } from './gameCave';
import { gameLiquid_at } from './gameLiquid';
import { worldCave_KIND } from './worldCave';
import { thingTypes_get, thingTypes_id } from './thingTypes';

/**
 * Full meters. Oxygen 3000 = 7.5 minutes of breathing (1 every 3 ticks) from a full tank (tuned in gameSurvival.ts).
 * Jetpack fuel: one per tick of firing, `config_JETPACK.flightSeconds` of flight.
 */
export const gameWorld_FULL = {
  oxygen: config_LIGHT.oxygen * config_LIGHT.tank, feeding: 6000, battery: 3000, fuel: config_JETPACK.flightSeconds * config_TICK_RATE_HZ,
} as const;

/** How many of each loose thing a planet gets (before difficulty scarcity). */
const SCATTER: [string, number][] = [
  ['tree', 90], ['menhir', 12], ['rock', 70], ['boulder', 25], ['fruit', 30], ['redBerry', 20],
  ['healRoot', 8], ['oxygenBubble', 0], ['battery', 6], ['wood', 10], ['beam', 3],
];

/** Loose things in caves, per 100 open dry cells (before scarcity): more copper than outside. */
const CAVE_SCATTER: [string, number][] = [['healRoot', 1]];
/** Rocks in caves, per 100 open dry cells of all the CB's caves, for a cave material with a share of 100 (gameMaterials). */
const CAVE_ROCKS: [string, number][] = [['rock', 4], ['boulder', 2], ['menhir', 1]];

/** Things that only grow where there is air and a mild climate. */
const LIVING = new Set(['tree', 'fruit', 'redBerry', 'healRoot', 'wood']);

/** No tree grows on the entered planet: no air, or no mild climate. */
export function gameWorld_barren({ planet }: GameState): boolean {
  return planet.air === 'none' || planet.temperature < -40 || planet.temperature > 70;
}

/** Under the sea at least at high tide (worldTide): nothing is built or scattered there. */
export function gameWorld_underSea(state: GameState, cell: number): boolean {
  return state.planet.hasSea && !gameCave_drySurface(state, cell) && state.ground[cell] < worldTide_highest(state);
}

/** Under the sea even at low tide: where sea life lives. */
export function gameWorld_alwaysUnderSea(state: GameState, cell: number): boolean {
  return state.planet.hasSea && !gameCave_drySurface(state, cell) && state.ground[cell] < worldTide_lowest(state);
}

/** A dry, fairly flat cell for the ship (tries cells in seed order); where high tide covers everything, the highest one. */
function gameWorld_landingCell(state: GameState): number {
  const grid = state.grid;
  let fallback = -1;
  for (let attempt = 0; attempt < 400; attempt++) {
    const cell = gameRandom_below(grid.cellCount, state.header.seed, 0, attempt, gameRandom_PURPOSE.worldPlace);
    if (gameWorld_underSea(state, cell) || gameCave_opening(state, cell)) continue;
    fallback = cell;
    const ring = hexGrid_ring(grid, cell, 3);
    const heights = ring.map((c) => state.ground[c]);
    if (Math.max(...heights) - Math.min(...heights) < 30 && !ring.some((c) => gameWorld_underSea(state, c) || gameCave_opening(state, c))) return cell;
  }
  if (fallback >= 0) return fallback;
  let best = 0;
  for (let c = 0; c < grid.cellCount; c++) if (!gameCave_opening(state, c) && (gameCave_opening(state, best) || state.ground[c] > state.ground[best])) best = c;
  return best;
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
    gameWorld_scatterCaves(state, scarcityPercent);
    return -1;
  }
  const shipCell = gameWorld_landingCell(state);
  const ship = gameState_spawn(state, thingTypes_id('ship'), shipCell, { facing: 0 });
  const keepClear = new Set(hexGrid_ring(grid, shipCell, 5));

  // Ship supplies on the ground next to it (fewer on harder flights, see crash in gameSurvival).
  const supplies = ['tank', 'tank', 'battery', 'fruit', 'fruit'];
  const around = hexGrid_ring(grid, shipCell, 4).filter((c) => !hexGrid_ring(grid, shipCell, 2).includes(c));
  const dry = around.filter((c) => !gameWorld_underSea(state, c) && !gameCave_opening(state, c));
  const nearShip = dry.length > 0 ? dry : around;
  supplies.forEach((key, i) => {
    const cell = nearShip[gameRandom_below(nearShip.length, seed, 0, 1000 + i, gameRandom_PURPOSE.worldPlace)];
    const thing = gameState_spawn(state, thingTypes_id(key), cell);
    if (key === 'tank') thing.value = gameWorld_FULL.oxygen;
  });

  gameWorld_scatter(state, scarcityPercent, keepClear);
  gameWorld_scatterCaves(state, scarcityPercent);
  return ship.cell;
}

/** Landmarks and loose things from the seed (living ones only where there is air and a mild climate). */
function gameWorld_scatter(state: GameState, scarcityPercent: number, keepClear: Set<number>): void {
  const seed = state.header.seed;
  const grid = state.grid;
  const salt = state.planet.bodyIndex * 100000; // each planet gets its own scatter
  let serial = 1 + salt;
  const barren = gameWorld_barren(state);
  // Rocks: the usual number, shared by the materials that lie on the surface here, by their frequency.
  const { rocks } = gameMaterials_CONFIG;
  const materials = gameMaterialsCb_of(state.system, state.planet.bodyIndex).filter((entry) => entry.place === 'surface');
  const total = Math.max(1, materials.reduce((sum, { key }) => sum + rocks[key].frequency, 0));
  const rows = SCATTER.flatMap(([key, base]) => (gameMaterials_isRock(key) ? materials.filter((entry) => gameMaterials_hasSize(rocks[entry.key], key)).map((entry) => ({ key, base: Math.ceil((base * rocks[entry.key].frequency) / total), material: gameMaterials_id(entry.key) })) : [{ key, base, material: 0 }]));
  const gameWorld_open = (cell: number): boolean => !keepClear.has(cell) && !gameWorld_underSea(state, cell) && !gameCave_opening(state, cell) && !gameState_blocked(state, 1, cell, 0);
  for (const { key, base, material } of rows) {
    const type = thingTypes_id(key);
    const count = gameRock_count(state, key, Math.floor((base * (key === 'tree' || key === 'menhir' || key === 'boulder' ? 100 : scarcityPercent)) / 100));
    for (let i = 0; i < count; i++) {
      serial++;
      let cell = gameRandom_below(grid.cellCount, seed, 0, serial, gameRandom_PURPOSE.worldPlace);
      if (keepClear.has(cell) && !thingTypes_get(type).standable) continue;
      if (gameWorld_underSea(state, cell) || gameCave_opening(state, cell)) continue; // sea life is placed by the life generator
      if (barren && LIVING.has(key)) continue;
      if (gameState_blocked(state, 1, cell, 0)) continue;
      if (gameRoom_keeps(key)) cell = gameRoom_find(state, 1, cell, (attempt) => gameRandom_below(grid.cellCount, seed, 10 + attempt, serial, gameRandom_PURPOSE.worldPlace), gameWorld_open);
      if (cell < 0) continue;
      const facing = gameRandom_below(12, seed, 0, serial, gameRandom_PURPOSE.worldKind) * 2;
      const thing = gameState_spawn(state, type, cell, { facing, material });
      if (thing.z > config_Z_UNITS_PER_LAYER - 64) gameState_remove(state, thing.id);
    }
  }
  const cells = gameWorld_dryCells(state, keepClear);
  for (const entry of materials) gameWorld_atLeast(state, entry, cells, 1);
}

/** The surface's dry cells; on a CB all under its sea, the sea floor's. */
function gameWorld_dryCells(state: GameState, keepClear?: Set<number>): number[] {
  const open = [...Array(state.grid.cellCount).keys()].filter((c) => !keepClear?.has(c) && !gameCave_opening(state, c));
  const dry = open.filter((c) => !gameWorld_underSea(state, c));
  return dry.length > 0 ? dry : open;
}

/** Adds rocks of a material until the CB has its least of it (gameMaterialsCb), wherever there is room. */
function gameWorld_atLeast(state: GameState, { key, least }: GameMaterialsCbEntry, cells: readonly number[], layer: number): void {
  const material = gameMaterials_id(key);
  let units = 0;
  for (const thing of state.things.values()) {
    const type = thingTypes_get(thing.type).key;
    if (thing.body === state.here && thing.holder === 0 && gameMaterials_isRock(type) && thing.material === material) units += gameMaterials_CONFIG.levels[type];
  }
  const type = thingTypes_id('rock');
  for (let tries = 0; units < least && cells.length > 0 && tries < least * 40; tries++) {
    const serial = 70000 + state.planet.bodyIndex * 100000 + material * 1000 + tries;
    const cell = cells[gameRandom_below(cells.length, state.header.seed, 2 + layer, serial, gameRandom_PURPOSE.worldPlace)];
    if (gameState_blocked(state, layer, cell, 0)) continue;
    gameState_spawn(state, type, cell, { layer, material, facing: gameRandom_below(12, state.header.seed, 2 + layer, serial, gameRandom_PURPOSE.worldKind) * 2 });
    units++;
  }
}

/** Loose things on the dry floor of every cave (layer 0); living ones only where its own ambient can be breathed. */
function gameWorld_scatterCaves(state: GameState, scarcityPercent: number): void {
  const cave = state.cave;
  if (!cave) return gameWorld_scatterCaveRocks(state, []);
  const seed = state.header.seed;
  let serial = 60000 + state.planet.bodyIndex * 100000;
  const all: number[] = [];
  state.planet.caveZones.forEach((zone, id) => {
    const cells: number[] = [];
    for (let c = 0; c < state.grid.cellCount; c++) {
      if (cave.pocket[c] === id && cave.kind[c] === worldCave_KIND.open && !gameLiquid_at(state, gameCave_LAYER, c)) cells.push(c);
    }
    all.push(...cells);
    for (const [key, per100] of CAVE_SCATTER) {
      if (LIVING.has(key) && !zone.breathable) continue;
      const type = thingTypes_id(key);
      const count = Math.floor((cells.length * per100 * scarcityPercent) / 10000);
      for (let i = 0; i < count; i++) {
        serial++;
        const cell = cells[gameRandom_below(cells.length, seed, 0, serial, gameRandom_PURPOSE.worldPlace)];
        if (gameState_blocked(state, gameCave_LAYER, cell, 0)) continue;
        if (cave.ceiling[cell] - cave.floor[cell] < thingTypes_get(type).height * 2) continue;
        gameState_spawn(state, type, cell, { layer: gameCave_LAYER, facing: gameRandom_below(12, seed, 0, serial, gameRandom_PURPOSE.worldKind) * 2 });
      }
    }
  });
  gameWorld_scatterCaveRocks(state, all);
}

/**
 * The rocks of the cave materials this CB has (gameMaterials), over the dry floor of all its caves. Not made scarcer by the
 * difficulty; a CB that has a material has at least one rock of it, wherever there is room.
 */
function gameWorld_scatterCaveRocks(state: GameState, cells: readonly number[]): void {
  const cave = state.cave;
  if (!cave || cells.length === 0) {
    // Caves with no dry floor (all lava): its least of them lies on the surface.
    for (const entry of gameMaterialsCb_of(state.system, state.planet.bodyIndex)) if (entry.place === 'cave') gameWorld_atLeast(state, entry, gameWorld_dryCells(state), 1);
    return;
  }
  const seed = state.header.seed;
  const body = state.planet.bodyIndex;
  for (const entry of gameMaterialsCb_of(state.system, body)) {
    if (entry.place !== 'cave') continue;
    const rock = gameMaterials_CONFIG.rocks[entry.key];
    const material = gameMaterials_id(entry.key);
    let serial = 80000 + material * 1000 + body * 100000;
    let placed = 0;
    for (const [key, per100] of CAVE_ROCKS) {
      if (!gameMaterials_hasSize(rock, key)) continue;
      const type = thingTypes_id(key);
      const count = gameRock_count(state, key, Math.floor((cells.length * per100 * (rock.share ?? 100)) / 10000));
      for (let left = count, tries = count * 2 + 40; tries > 0 && (left > 0 || placed === 0); tries--) {
        serial++;
        const cell = cells[gameRandom_below(cells.length, seed, 1, serial, gameRandom_PURPOSE.worldPlace)];
        if (gameState_blocked(state, gameCave_LAYER, cell, 0) || cave.ceiling[cell] - cave.floor[cell] < thingTypes_get(type).height * 2) continue;
        if (gameRoom_keeps(key) && !gameRoom_free(state, gameCave_LAYER, cell)) continue;
        gameState_spawn(state, type, cell, { layer: gameCave_LAYER, material, facing: gameRandom_below(12, seed, 1, serial, gameRandom_PURPOSE.worldKind) * 2 });
        placed++;
        left--;
      }
    }
    gameWorld_atLeast(state, entry, cells, gameCave_LAYER);
  }
}

/** Adds an astronaut for a player next to the ship. */
export function gameWorld_addAstronaut(state: GameState, playerId: string, name: string): GameStateThing {
  const astronaut = gameWorld_newAstronaut(state);
  state.players.set(playerId, { id: playerId, name, thingId: astronaut.id, keys: 0, prevKeys: 0, ready: 0 });
  return astronaut;
}

/** Adds an NPC mate of the crew (test flag ?npc), equipped like the players. `index`: 0, 1… gives its name. */
export function gameWorld_addMate(state: GameState, index: number): GameStateThing {
  const mate = gameWorld_newAstronaut(state);
  mate.value = gameCrew_nameValue(state, index);
  return mate;
}

/** A crew astronaut on the first free cell around the ship, with a full suit and starting items. */
function gameWorld_newAstronaut(state: GameState): GameStateThing {
  const ship = [...state.things.values()].find((t) => t.type === thingTypes_id('ship'));
  const center = ship?.cell ?? 0;
  const ring = hexGrid_ring(state.grid, center, 7).slice(61); // ring 5+: clear of the ship (2 rings) so the camera behind sees past it
  const cell = ring.find((c) => !gameState_blocked(state, 1, c, 0) && !gameCave_opening(state, c)) ?? center;
  const astronaut = gameState_spawn(state, thingTypes_id('astronaut'), cell, { facing: gameWorld_facingAway(state, cell, center) });
  gameWorld_equip(state, astronaut);
  return astronaut;
}

/** A fresh suit and the starting kit: tank, helmet (comm device), jetpack. */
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
