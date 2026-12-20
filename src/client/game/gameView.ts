// @file What to draw, as plain data for the renderer: the grid once, then every visible thing each frame. No rules here.
import type { GameState } from './gameState';
import { gameState_SLOT, gameState_inSlot } from './gameState';
import type { HexGrid } from './hexGrid';
import { hexGrid_SCALE } from './hexGrid';
import { thingTypes_get } from './thingTypes';
import { gameHands_target } from './gameHands';
import { gameWorld_FULL } from './gameWorld';

/** The planet's fixed geometry (integers; render scales them). */
export interface GameViewWorld {
  positions: Int32Array;
  positionScale: number;
  triangles: Uint32Array;
  /** Per cell: its neighbor 0 (facing 0 points there). */
  firstNeighbor: Int32Array;
  /** Per cell: ground height in z units. */
  ground: Int16Array;
  /** Per cell: a small integer biome/material id for coloring (0 = default ground). */
  material: Uint8Array;
}

export interface GameViewThing {
  id: number;
  typeKey: string;
  cell: number;
  layer: number;
  z: number;
  /** 0..23, relative to the cell's neighbor 0. */
  facing: number;
  /** 0 = lying in the world; else the holder's id (drawn attached to it). */
  holder: number;
  slot: number;
  health: number;
  maxHealth: number;
  /** For players: their stable id string, to pick a color; '' otherwise. */
  playerId: string;
}

export function gameView_world(state: GameState, material?: Uint8Array): GameViewWorld {
  const grid: HexGrid = state.grid;
  const firstNeighbor = new Int32Array(grid.cellCount);
  for (let c = 0; c < grid.cellCount; c++) firstNeighbor[c] = grid.neighbors[c * 6];
  return {
    positions: grid.positions,
    positionScale: hexGrid_SCALE,
    triangles: grid.triangles,
    firstNeighbor,
    ground: state.ground,
    material: material ?? new Uint8Array(grid.cellCount),
  };
}

const VISIBLE_SLOTS = new Set<number>([gameState_SLOT.left, gameState_SLOT.right, gameState_SLOT.tank, gameState_SLOT.helmet, gameState_SLOT.jetpack, gameState_SLOT.backpack]);

/** Every thing that can be seen: lying in the world, or worn/held by someone (not stored ones). */
export function gameView_things(state: GameState): GameViewThing[] {
  const playerByThing = new Map<number, string>();
  for (const p of state.players.values()) playerByThing.set(p.thingId, p.id);
  const list: GameViewThing[] = [];
  for (const t of state.things.values()) {
    if (t.holder !== 0 && !VISIBLE_SLOTS.has(t.slot)) continue;
    const type = thingTypes_get(t.type);
    list.push({
      id: t.id, typeKey: type.key, cell: t.cell, layer: t.layer, z: t.z, facing: t.facing, holder: t.holder, slot: t.slot,
      health: t.health, maxHealth: type.maxHealth, playerId: playerByThing.get(t.id) ?? '',
    });
  }
  return list;
}

/** One astronaut's suit as the HUD needs it (all integers; the app turns them into bars and words). */
export interface GameViewSuit {
  health: number;
  maxHealth: number;
  oxygen: number;
  oxygenMax: number;
  /** Oxygen in the environment 0..3. */
  airOutside: number;
  battery: number;
  batteryMax: number;
  feeding: number;
  feedingMax: number;
  temperature: number;
  radiation: number;
  fuel: number;
  fuelMax: number;
  /** Broken instruments: bit 0 temperature, 1 battery, 2 oxygen tank, 3 air outside. */
  instruments: number;
  helmetOn: boolean;
  suitBroken: boolean;
  immobile: boolean;
  leftHand: string;
  rightHand: string;
  stored: string[];
  /** What is in front (type key) or ''. */
  target: string;
}

export function gameView_suit(state: GameState, thingId: number): GameViewSuit | null {
  const astro = state.things.get(thingId);
  const suit = state.suits.get(thingId);
  if (!astro || !suit) return null;
  const jetpack = gameState_inSlot(state, thingId, gameState_SLOT.jetpack);
  const stored: string[] = [];
  for (const t of state.things.values()) if (t.holder === thingId && t.slot === gameState_SLOT.storage) stored.push(thingTypes_get(t.type).key);
  const target = gameHands_target(state, astro);
  return {
    health: astro.health, maxHealth: thingTypes_get(astro.type).maxHealth,
    oxygen: suit.oxygen, oxygenMax: gameWorld_FULL.oxygen, airOutside: state.planet.oxygen,
    battery: suit.battery, batteryMax: gameWorld_FULL.battery, feeding: suit.feeding, feedingMax: gameWorld_FULL.feeding,
    temperature: suit.temperature, radiation: suit.radiation,
    fuel: jetpack?.value ?? 0, fuelMax: gameWorld_FULL.fuel, instruments: suit.instruments,
    helmetOn: suit.helmetOn === 1, suitBroken: suit.suitBroken === 1, immobile: suit.immobile === 1,
    leftHand: gameView_slotKey(state, thingId, gameState_SLOT.left), rightHand: gameView_slotKey(state, thingId, gameState_SLOT.right), stored,
    target: target ? thingTypes_get(target.type).key : '',
  };
}

function gameView_slotKey(state: GameState, holder: number, slot: number): string {
  const thing = gameState_inSlot(state, holder, slot);
  return thing ? thingTypes_get(thing.type).key : '';
}
