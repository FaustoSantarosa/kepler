// @file What to draw, as plain data for the renderer: the grid once, then every visible thing each frame. No rules here.
import type { GameState } from './gameState';
import { gameState_SLOT, gameState_groundAt, gameState_inSlot } from './gameState';
import type { HexGrid } from './hexGrid';
import { hexGrid_SCALE } from './hexGrid';
import { thingTypes_get, thingTypes_isGenerated } from './thingTypes';
import type { GameHandsVerb } from './gameHands';
import { gameHands_preview, gameHands_target } from './gameHands';
import { gameSurvival_benign } from './gameSurvival';
import { gameWorld_FULL } from './gameWorld';
import type { GameGrassField } from './gameGrass';
import { gameGrass_field } from './gameGrass';
import { gameTrig_ONE, gameTrig_cos, gameTrig_sin } from './gameTrig';
import { worldSystem_position, worldSystem_spin } from './worldSystem';
import { config_DUCK_TICKS } from '../../shared/config';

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
  /** The planet's grass kinds and, per cell, which kind and how many tufts (from the seed). */
  grass: GameGrassField;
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
  /** Other humans (NPC astronauts): their group (gameColony_GROUP), for the suit color; 0 otherwise. */
  team: number;
  /** The flying ship: z units from the planet's center, planet frame (spin undone); null on the ground. */
  space: [number, number, number] | null;
  /** The flying ship's nose (its yaw), unit direction × ONE in the same planet frame; null on the ground. */
  spaceHeading: [number, number, number] | null;
  /** Astronauts: how far down they crouch, 0 standing … 100 ducked (L held: the push-off before a jump, then the duck). */
  crouch: number;
  /** Astronauts: off the ground (jumping, falling, jetting): the camera's jump pose. */
  airborne: boolean;
}

export function gameView_world(state: GameState): GameViewWorld {
  const grid: HexGrid = state.grid;
  const firstNeighbor = new Int32Array(grid.cellCount);
  for (let c = 0; c < grid.cellCount; c++) firstNeighbor[c] = grid.neighbors[c * 6];
  return {
    positions: grid.positions,
    positionScale: hexGrid_SCALE,
    triangles: grid.triangles,
    firstNeighbor,
    ground: state.ground,
    material: state.material,
    grass: gameGrass_field(state),
  };
}

const VISIBLE_SLOTS = new Set<number>([gameState_SLOT.left, gameState_SLOT.right, gameState_SLOT.tank, gameState_SLOT.helmet, gameState_SLOT.jetpack, gameState_SLOT.backpack]);

/** Every thing that can be seen: lying in the world, or worn/held by someone (not stored ones). */
export function gameView_things(state: GameState): GameViewThing[] {
  const playerByThing = new Map<number, string>();
  for (const p of state.players.values()) playerByThing.set(p.thingId, p.id);
  const list: GameViewThing[] = [];
  const hidden = new Set<number>(); // astronauts inside the ship: not drawn, nor what they wear
  for (const t of state.things.values()) if (t.holder !== 0 && t.slot === gameState_SLOT.aboard) hidden.add(t.id);
  const space = state.header.shipMode === 1 ? gameView_shipLocal(state) : null;
  const heading = state.header.shipMode === 1 ? gameView_shipHeading(state) : null;
  for (const t of state.things.values()) {
    if (t.body !== state.here || hidden.has(t.id) || hidden.has(t.holder)) continue;
    if (t.holder !== 0 && !VISIBLE_SLOTS.has(t.slot)) continue;
    const type = thingTypes_get(t.type);
    list.push({
      id: t.id, typeKey: type.key, cell: t.cell, layer: t.layer, z: t.z, facing: t.facing, holder: t.holder, slot: t.slot,
      health: t.health, maxHealth: type.maxHealth, playerId: playerByThing.get(t.id) ?? '',
      team: type.key === 'astronaut' && !playerByThing.has(t.id) ? t.species : 0,
      space: space && type.key === 'ship' ? space : null,
      spaceHeading: heading && type.key === 'ship' ? heading : null,
      crouch: gameView_crouch(state, t.id),
      airborne: type.key === 'astronaut' && t.holder === 0 && t.z > gameState_groundAt(state, t.layer, t.cell, t.id),
    });
  }
  return list;
}

function gameView_crouch(state: GameState, thingId: number): number {
  const suit = state.suits.get(thingId);
  if (!suit) return 0;
  if (suit.ducking === 1) return 100;
  return Math.max(0, Math.min(100, Math.floor((suit.airTicks * 100) / config_DUCK_TICKS)));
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
  /** Broken instruments: bit 0 temperature, 1 battery, 2 oxygen tank, 3 air outside, 4 translator (gameView_TRANSLATOR). */
  instruments: number;
  helmetOn: boolean;
  suitBroken: boolean;
  immobile: boolean;
  leftHand: string;
  rightHand: string;
  stored: string[];
  /** What is in front (type key) or ''. */
  target: string;
  /** Its thing id (0 = nothing). */
  targetId: number;
  /** What a tap of each hand would do now. */
  leftVerb: GameHandsVerb;
  rightVerb: GameHandsVerb;
  /** The planet is kind to people: breathable, mild, little radiation (the HUD then shows one line). */
  benign: boolean;
  /** The suit's instruments read that this planet's core will explode soon (minutes left, 0 = no warning). */
  coreWarning: number;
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
    targetId: target?.id ?? 0,
    leftVerb: gameHands_preview(state, astro, 'left'),
    rightVerb: gameHands_preview(state, astro, 'right'),
    benign: gameSurvival_benign(state),
    coreWarning: state.header.doomBody === astro.body && (suit.instruments & 15) !== 15
      ? Math.max(1, Math.ceil((state.header.doomTick - state.header.activeTicks) / 1200)) : 0,
  };
}

/** Instruments bit of the translator (part of the comm device in the helmet; assumption #65). */
export const gameView_TRANSLATOR = 16;

/**
 * Whether a listener understands what a speaker says: other intelligent species (generated types) need a working
 * translator, which is in the helmet. Humans, robots and the ship always speak plainly.
 */
export function gameView_understands(state: GameState, listenerThingId: number, speakerThingId: number): boolean {
  const speaker = state.things.get(speakerThingId);
  if (!speaker || !thingTypes_isGenerated(speaker.type)) return true;
  const suit = state.suits.get(listenerThingId);
  return !!suit && suit.helmetOn === 1 && (suit.instruments & gameView_TRANSLATOR) === 0;
}

function gameView_slotKey(state: GameState, holder: number, slot: number): string {
  const thing = gameState_inSlot(state, holder, slot);
  return thing ? thingTypes_get(thing.type).key : '';
}

/** The sky seen from the planet's surface frame (planet at the origin, its spin undone). Integer world units. */
export interface GameViewSky {
  /** Direction to the star, length ~16384. */
  sun: [number, number, number];
  bodies: { position: [number, number, number]; size: number; color: number; isStar: boolean; name: string }[];
}

/**
 * The sky around the current planet. `frameTick` picks the planet's spin used for the frame: the current tick on the
 * ground (the surface stays still, the sky turns); while flying, the take-off tick, so space stops turning with the
 * planet left behind (the renderer turns that planet by gameView_frameTurn instead).
 */
export function gameView_sky(state: GameState, frameTick = state.header.tick): GameViewSky {
  const system = state.system;
  const tick = state.header.tick;
  const here = state.planet.bodyIndex;
  if (system.bodies.length === 0) return { sun: [8000, 11000, 6000], bodies: [] };
  const origin = worldSystem_position(system, here, tick);
  const spin = worldSystem_spin(system, here, frameTick);
  const cos = gameTrig_cos(spin);
  const sin = gameTrig_sin(spin);
  // Rotate around the planet's Y axis by -spin, so the surface stays still and the sky turns: day and night.
  const gameView_toLocal = (p: [number, number, number]): [number, number, number] => {
    const x = p[0] - origin[0];
    const y = p[1] - origin[1];
    const z = p[2] - origin[2];
    return [Math.floor((x * cos + z * sin) / gameTrig_ONE), y, Math.floor((z * cos - x * sin) / gameTrig_ONE)];
  };
  const bodies: GameViewSky['bodies'] = [];
  let sun: [number, number, number] = [0, 16384, 0];
  for (const body of system.bodies) {
    if (body.index === here || state.header.destroyed & (1 << body.index)) continue;
    const local = gameView_toLocal(worldSystem_position(system, body.index, tick));
    if (body.kind === 'star') sun = local;
    bodies.push({ position: local, size: body.size, color: body.color, isStar: body.kind === 'star', name: body.name });
  }
  return { sun, bodies };
}

/**
 * How far the current planet turned since `frameTick` (1/4096 turns, as a turn about the planet's Y axis that takes
 * the planet frame now into the planet frame at `frameTick`). 0 when frameTick is now.
 */
export function gameView_frameTurn(state: GameState, frameTick: number): number {
  const here = state.planet.bodyIndex;
  if (state.system.bodies.length === 0) return 0;
  return worldSystem_spin(state.system, here, frameTick) - worldSystem_spin(state.system, here, state.header.tick);
}

/** The flying ship's nose: its yaw in the system's horizontal plane, turned into the planet frame (× ONE). */
function gameView_shipHeading(state: GameState): [number, number, number] {
  const yaw = state.header.shipYaw;
  const x = gameTrig_cos(yaw);
  const z = gameTrig_sin(yaw);
  if (state.system.bodies.length === 0) return [x, 0, z];
  const spin = worldSystem_spin(state.system, state.planet.bodyIndex, state.header.tick);
  const cos = gameTrig_cos(spin);
  const sin = gameTrig_sin(spin);
  return [Math.floor((x * cos + z * sin) / gameTrig_ONE), 0, Math.floor((z * cos - x * sin) / gameTrig_ONE)];
}

/** The flying ship's position from the current planet's center, in the planet frame (z units). */
function gameView_shipLocal(state: GameState): [number, number, number] {
  const h = state.header;
  const here = state.planet.bodyIndex;
  const origin = worldSystem_position(state.system, here, h.tick);
  const spin = worldSystem_spin(state.system, here, h.tick);
  const cos = gameTrig_cos(spin);
  const sin = gameTrig_sin(spin);
  const x = h.shipX - origin[0] * 64;
  const y = h.shipY - origin[1] * 64;
  const z = h.shipZ - origin[2] * 64;
  return [Math.floor((x * cos + z * sin) / gameTrig_ONE), y, Math.floor((z * cos - x * sin) / gameTrig_ONE)];
}

export interface GameViewFlight {
  flying: boolean;
  fuel: number;
  /** Nearest body's name, distance to its surface (world units) and the ship's speed relative to it (world units/s). */
  nearest: string;
  distance: number;
  speed: number;
}

/** Ship numbers for the HUD when this astronaut is aboard; null otherwise. */
export function gameView_flight(state: GameState, thingId: number): GameViewFlight | null {
  const astro = state.things.get(thingId);
  if (!astro || astro.slot !== gameState_SLOT.aboard || astro.holder === 0) return null;
  const h = state.header;
  if (h.shipMode !== 1) return { flying: false, fuel: h.shipFuel, nearest: state.planet.name, distance: 0, speed: 0 };
  let best = { name: '', d: Infinity, speed: 0 };
  for (const body of state.system.bodies) {
    const p = worldSystem_position(state.system, body.index, h.tick);
    const q = worldSystem_position(state.system, body.index, h.tick + 1);
    const d = Math.hypot(h.shipX / 64 - p[0], h.shipY / 64 - p[1], h.shipZ / 64 - p[2]) - (body.kind === 'star' ? body.size : body.size / 2);
    if (d >= best.d) continue;
    const speed = Math.hypot(h.shipVX / 64 - (q[0] - p[0]), h.shipVY / 64 - (q[1] - p[1]), h.shipVZ / 64 - (q[2] - p[2])) * 20;
    best = { name: body.name, d, speed };
  }
  return { flying: true, fuel: h.shipFuel, nearest: best.name, distance: Math.max(0, Math.round(best.d)), speed: Math.round(best.speed) };
}
