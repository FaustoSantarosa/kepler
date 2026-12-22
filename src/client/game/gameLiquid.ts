// @file Liquids as the rules see them: the liquid over a cell on a layer (the sea, a flooded cave, a cave's own sea or
// lava, with the tide), who is under it (no air there: a bare head drowns, a tank does not refill), and lava that burns.
import type { GameState, GameStateThing } from './gameState';
import { gameCave_LAYER, gameCave_drySurface, gameCave_terrainAt, gameCave_zone } from './gameCave';
import { gameRules_damage } from './gameRules';
import { thingTypes_get } from './thingTypes';
import type { WorldBodyGameZone } from './worldBodyGame';
import { worldBodyGame_liquidAmbient, worldBodyGame_of } from './worldBodyGame';
import type { WorldTideLiquid } from './worldTide';
import { worldTide_offset, worldTide_seaLevel } from './worldTide';

/** Touching lava: 1 health every this many ticks (an astronaut's 15 last ~7 s). */
const LAVA_BURN_EVERY = 10;

/** A liquid's surface over a cell (z units, tide included). */
export interface GameLiquidSurface {
  kind: WorldTideLiquid;
  level: number;
}

/** The liquid standing over a cell's terrain on a layer now, or null where it is dry. */
export function gameLiquid_at(state: GameState, layer: number, cell: number): GameLiquidSurface | null {
  const found = gameLiquid_body(state, layer, cell);
  return found && found.level > gameCave_terrainAt(state, layer, cell) ? found : null;
}

/** The liquid a cell belongs to, whether or not it reaches over the terrain there. */
function gameLiquid_body(state: GameState, layer: number, cell: number): GameLiquidSurface | null {
  const planet = state.planet;
  if (layer !== gameCave_LAYER) {
    if (!planet.hasSea || gameCave_drySurface(state, cell)) return null;
    return { kind: planet.liquid as WorldTideLiquid, level: worldTide_seaLevel(state, cell) };
  }
  const cave = state.cave;
  const id = cave ? cave.pocket[cell] : -1;
  const map = id >= 0 ? worldBodyGame_of(state.system, planet.bodyIndex)?.map : undefined;
  const pocket = map?.pockets[id];
  if (!cave || !map || !pocket) return null;
  if (map.caves[pocket.system].underwater) return planet.hasSea ? { kind: planet.liquid as WorldTideLiquid, level: worldTide_seaLevel(state, cell) } : null;
  const level = cave.seaLevels[id];
  return level === null || !pocket.sea ? null : { kind: pocket.sea, level: level + worldTide_offset(state, cell, pocket.sea) };
}

/** Wholly under a liquid: its top (an astronaut's helmet) is below the surface. */
export function gameLiquid_submerged(state: GameState, thing: GameStateThing): boolean {
  if (thing.holder !== 0) return false; // aboard or carried
  const liquid = gameLiquid_at(state, thing.layer, thing.cell);
  return !!liquid && liquid.level >= thing.z + thingTypes_get(thing.type).height;
}

/** The conditions where a thing is (gameCave_zone); wholly under a liquid, that liquid is its ambient. */
export function gameLiquid_zone(state: GameState, thing: GameStateThing): WorldBodyGameZone {
  const zone = gameCave_zone(state, thing);
  if (!gameLiquid_submerged(state, thing)) return zone;
  const liquid = gameLiquid_at(state, thing.layer, thing.cell);
  return { ...zone, ambient: liquid ? worldBodyGame_liquidAmbient(liquid.kind) : 'none', breathable: false };
}

/** True where a walker would step into lava. */
export function gameLiquid_lavaAt(state: GameState, layer: number, cell: number): boolean {
  return gameLiquid_hasLava(state) && gameLiquid_at(state, layer, cell)?.kind === 'lava';
}

/** Each tick: whatever touches lava burns (ships and bases stand it). */
export function gameLiquid_burn(state: GameState): void {
  if (state.header.tick % LAVA_BURN_EVERY !== 0 || !gameLiquid_hasLava(state)) return;
  for (const thing of [...state.things.values()]) {
    if (thing.holder !== 0 || thing.body !== state.here || thing.health <= 0 || !state.things.has(thing.id)) continue;
    if (thingTypes_get(thing.type).footprint > 0) continue;
    const liquid = gameLiquid_at(state, thing.layer, thing.cell);
    if (liquid?.kind === 'lava' && thing.z <= liquid.level) gameRules_damage(state, thing, 1, 0);
  }
}

/** The entered planet has lava anywhere: a lava world's sea, or hot caves. */
function gameLiquid_hasLava(state: GameState): boolean {
  if (state.planet.liquid === 'lava') return true;
  return !!state.cave && !!worldBodyGame_of(state.system, state.planet.bodyIndex)?.map.pockets.some((p) => p.hot);
}
