// @file Liquids as the rules see them: the liquid over a cell on a layer (the sea, a flooded cave, a cave's own sea or
// lava, with the tide), who is under it (no air there: a bare head drowns, a tank does not refill), and lava that burns.
import type { GameState, GameStateThing } from './gameState';
import { gameState_SLOT, gameState_inSlot } from './gameState';
import { gameCave_LAYER, gameCave_drySurface, gameCave_terrainAt, gameCave_zone } from './gameCave';
import { gameRules_damage } from './gameRules';
import { thingTypes_get } from './thingTypes';
import type { WorldBodyGameZone } from './worldBodyGame';
import { worldBodyGame_liquidAmbient, worldBodyGame_of } from './worldBodyGame';
import type { WorldTideLiquid } from './worldTide';
import { worldTide_offset, worldTide_seaLevel } from './worldTide';

/** Touching lava: 1 health every this many ticks (an astronaut's 15 last ~7 s). */
const LAVA_BURN_EVERY = 10;
/** With the helmet on, 4 times as spaced, the first one too: 2 s in lava before it hurts (an astronaut's 15 last 30 s). */
const LAVA_BURN_EVERY_HELMET = LAVA_BURN_EVERY * 4;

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

/** Each tick: whatever touches lava burns (ships and bases stand it), slower with a helmet on. */
export function gameLiquid_burn(state: GameState): void {
  const lava = gameLiquid_hasLava(state);
  for (const suit of state.suits.values()) {
    const astro = state.things.get(suit.thingId);
    if (!astro) continue;
    if (!lava || !suit.helmetOn || !gameLiquid_burns(state, astro)) suit.lavaHeat = Math.max(0, suit.lavaHeat - 1);
    else if (++suit.lavaHeat >= LAVA_BURN_EVERY_HELMET) {
      suit.lavaHeat = 0;
      gameRules_damage(state, astro, 1, 0);
    }
  }
  if (state.header.tick % LAVA_BURN_EVERY !== 0 || !lava) return;
  for (const thing of [...state.things.values()]) {
    if (!state.things.has(thing.id) || state.suits.get(thing.id)?.helmetOn || !gameLiquid_burns(state, thing)) continue;
    // Astronauts without a suit record (settlers, other missions' people) wear their helmet as a thing.
    const helmet = thingTypes_get(thing.type).key === 'astronaut' && !state.suits.has(thing.id) && gameState_inSlot(state, thing.id, gameState_SLOT.helmet);
    if (!helmet || state.header.tick % LAVA_BURN_EVERY_HELMET === 0) gameRules_damage(state, thing, 1, 0);
  }
}

/** Alive, loose on the entered planet, touching lava, and no ship or base. */
function gameLiquid_burns(state: GameState, thing: GameStateThing): boolean {
  if (thing.holder !== 0 || thing.body !== state.here || thing.health <= 0 || thingTypes_get(thing.type).footprint > 0) return false;
  const liquid = gameLiquid_at(state, thing.layer, thing.cell);
  return liquid?.kind === 'lava' && thing.z <= liquid.level;
}

/** The entered planet has lava anywhere: a lava world's sea, or hot caves. */
function gameLiquid_hasLava(state: GameState): boolean {
  if (state.planet.liquid === 'lava') return true;
  return !!state.cave && !!worldBodyGame_of(state.system, state.planet.bodyIndex)?.map.pockets.some((p) => p.hot);
}
