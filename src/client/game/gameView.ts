// @file What to draw, as plain data for the renderer: the grid once, then every visible thing each frame. No rules here.
import type { GameState } from './gameState';
import { gameState_SLOT, gameState_groundAt, gameState_inSlot, gameState_skyTick } from './gameState';
import type { HexGrid } from './hexGrid';
import { hexGrid_SCALE } from './hexGrid';
import { thingTypes_get, thingTypes_isGenerated } from './thingTypes';
import type { GameHandsVerb } from './gameHands';
import { gameHands_preview, gameHands_target } from './gameHands';
import { gameSurvival_benign } from './gameSurvival';
import { gameWorld_FULL } from './gameWorld';
import { gameMove_FINE } from './gameMove';
import type { GameGrassField } from './gameGrass';
import { gameGrass_field } from './gameGrass';
import { worldBodyGame_of, worldBodyGame_preset } from './worldBodyGame';
import { worldTide_response } from './worldTide';
import { worldSystem_position, worldSystem_tag } from './worldSystem';
import { gameShip_TUNING, gameShip_find } from './gameShip';
import type { GameShipDevicesKey, GameShipDevicesState } from './gameShipDevices';
import { gameShipDevices_KEYS, gameShipDevices_state } from './gameShipDevices';
import { gameShipFlight_FINE, gameShipFlight_TUNING, gameShipFlight_turn, gameShipFlight_warpCharged, gameShipFlight_warpTarget } from './gameShipFlight';
import { config_DUCK_TICKS } from '../../shared/config';
import { gameLiquid_zone } from './gameLiquid';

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
  /** The caves (worldCave): what lies under each cell, floor and ceiling (z units), system ids, each system's liquid. */
  cave?: GameViewCave;
}

export interface GameViewCave {
  /** worldCave_KIND per cell: 0 rock, 1 open, 2 hole, 3 edge. */
  kind: Uint8Array;
  floor: Int16Array;
  ceiling: Int16Array;
  system: Int16Array;
  /** 1 where the surface lies below the sea's level but stays dry (holes, rims). */
  dry: Uint8Array;
  /** Per system: liquid level (z units) and preset, or null. */
  seas: ({ level: number; preset: string; tideResponse: number } | null)[];
}

export interface GameViewThing {
  id: number;
  typeKey: string;
  cell: number;
  layer: number;
  z: number;
  /** 0..23, relative to the cell's neighbor 0; players: with a fraction, the view heading (gameMove, the camera follows it). */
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
  /** The flying ship: its position in the solar system (z units, star at the origin); null on the ground. */
  spaceSystem: [number, number, number] | null;
  /** The flying ship's turn in the system frame: quaternion [w, x, y, z] × 16384 (its +X is the nose, +Y its top); null on the ground. */
  spaceTurn: [number, number, number, number] | null;
  /** Astronauts: how far down they crouch, 0 standing … 100 ducked (L held: the push-off before a jump, then the duck). */
  crouch: number;
  /** Astronauts: off the ground (jumping, falling, jetting): the camera's jump pose. */
  airborne: boolean;
  /** Astronauts: last stood on a cave's ground (suit.caveGround) or on the cave layer now: the chest lamp is on, day or night. */
  caveLamp: boolean;
  /** Disc lights (renderLights). Tanks: oxygen left, 0..100. Jetpacks: fuel left, 0..100 (how strong its gas puffs). */
  level: number;
  /** Helmets: the comm device is damaged (emit or receive below perfect, or its wearer's translator broken). */
  broken: boolean;
  /** Jetpacks: worn and firing this tick. */
  firing: boolean;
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
    cave: gameView_cave(state),
  };
}

/** The entered planet's caves for drawing, or undefined when it has none. */
function gameView_cave(state: GameState): GameViewCave | undefined {
  const cave = state.cave;
  const game = worldBodyGame_of(state.system, state.planet.bodyIndex);
  if (!cave || !game) return undefined;
  return {
    kind: cave.kind, floor: cave.floor, ceiling: cave.ceiling, system: game.map.cave, dry: cave.dry,
    seas: cave.seaLevels.map((level, id) => {
      const liquid = game.map.caves[id].sea;
      return level === null || !liquid ? null : { level, preset: worldBodyGame_preset(game.values.core, liquid), tideResponse: worldTide_response(liquid) / 100 };
    }),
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
  const h = state.header;
  const space: [number, number, number] | null = h.shipMode === 1 ? [h.shipX, h.shipY, h.shipZ] : null;
  for (const t of state.things.values()) {
    if (t.body !== state.here || hidden.has(t.id) || hidden.has(t.holder)) continue;
    if (t.holder !== 0 && !VISIBLE_SLOTS.has(t.slot)) continue;
    const type = thingTypes_get(t.type);
    list.push({
      id: t.id, typeKey: type.key, cell: t.cell, layer: t.layer, z: t.z, facing: t.facing + (playerByThing.has(t.id) ? (state.suits.get(t.id)?.view ?? 0) / gameMove_FINE : 0), holder: t.holder, slot: t.slot,
      health: t.health, maxHealth: type.maxHealth, playerId: playerByThing.get(t.id) ?? '',
      team: type.key === 'astronaut' && !playerByThing.has(t.id) ? t.species : 0,
      spaceSystem: space && type.key === 'ship' ? space : null,
      spaceTurn: space && type.key === 'ship' ? gameShipFlight_turn(h) : null,
      crouch: gameView_crouch(state, t.id),
      airborne: type.key === 'astronaut' && t.holder === 0 && t.z > gameState_groundAt(state, t.layer, t.cell, t.id),
      caveLamp: type.key === 'astronaut' && (t.layer === 0 || state.suits.get(t.id)?.caveGround === 1),
      level: type.key === 'tank' ? Math.round((t.value * 100) / gameWorld_FULL.oxygen) : type.key === 'jetpack' ? Math.round((t.value * 100) / gameWorld_FULL.fuel) : 0,
      broken: type.key === 'helmet' && ((t.value & 15) < 15 || (t.value >> 4) < 15 || ((state.suits.get(t.holder)?.instruments ?? 0) & gameView_TRANSLATOR) !== 0),
      firing: type.key === 'jetpack' && t.slot === gameState_SLOT.jetpack && state.suits.get(t.holder)?.jetting === 1,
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
  /** The outside where the astronaut stands (°C, the body generator's temperature map). */
  temperatureOutside: number;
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
  /** The place is kind to people: breathable, mild, little radiation (the HUD then shows one line). */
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
  const zone = gameLiquid_zone(state, astro); // a cave's own air and temperature, else the surface's
  return {
    health: astro.health, maxHealth: thingTypes_get(astro.type).maxHealth,
    oxygen: suit.oxygen, oxygenMax: gameWorld_FULL.oxygen, airOutside: zone.oxygen,
    battery: suit.battery, batteryMax: gameWorld_FULL.battery, feeding: suit.feeding, feedingMax: gameWorld_FULL.feeding,
    temperature: suit.temperature, temperatureOutside: zone.temperature, radiation: suit.radiation,
    fuel: jetpack?.value ?? 0, fuelMax: gameWorld_FULL.fuel, instruments: suit.instruments,
    helmetOn: suit.helmetOn === 1, suitBroken: suit.suitBroken === 1, immobile: suit.immobile === 1,
    leftHand: gameView_slotKey(state, thingId, gameState_SLOT.left), rightHand: gameView_slotKey(state, thingId, gameState_SLOT.right), stored,
    target: target ? thingTypes_get(target.type).key : '',
    targetId: target?.id ?? 0,
    leftVerb: gameHands_preview(state, astro, 'left'),
    rightVerb: gameHands_preview(state, astro, 'right'),
    benign: gameSurvival_benign(state, astro),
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

export interface GameViewFlight {
  flying: boolean;
  fuel: number;
  fuelMax: number;
  /** The warp battery (a warp needs half and uses it all). */
  battery: number;
  batteryMax: number;
  /** Flying: the body a warp would go to now (its tag, '' = none in line), whether the battery allows it, ticks into a warp (0 = none). */
  warpBody: string;
  /** World units to the warp's stop point (0 without a target). */
  warpDistance: number;
  warpCharged: boolean;
  warp: number;
  /** Chassis health and each device: '' works, 'broken', 'chassis' = the chassis is below what it needs. */
  chassis: number;
  chassisMax: number;
  devices: { key: GameShipDevicesKey; state: GameShipDevicesState }[];
  /** Nearest body's tag (worldSystem_tag), distance to its surface (world units) and the ship's speed relative to it (world units/s). */
  nearest: string;
  distance: number;
  speed: number;
}

/** Ship numbers for the HUD when this astronaut is aboard; null otherwise. */
export function gameView_flight(state: GameState, thingId: number): GameViewFlight | null {
  const astro = state.things.get(thingId);
  if (!astro || astro.slot !== gameState_SLOT.aboard || astro.holder === 0) return null;
  const h = state.header;
  const thing = gameShip_find(state);
  if (!thing) return null;
  const ship = {
    fuel: h.shipFuel, fuelMax: gameShip_TUNING.fuel, battery: h.shipBattery, batteryMax: gameShipFlight_TUNING.battery, warpCharged: gameShipFlight_warpCharged(h), warp: h.shipWarp,
    chassis: thing.health, chassisMax: thingTypes_get(thing.type).maxHealth,
    devices: gameShipDevices_KEYS.map((key) => ({ key, state: gameShipDevices_state(thing, key) })),
  };
  if (h.shipMode !== 1) return { flying: false, ...ship, warpBody: '', warpDistance: 0, nearest: worldSystem_tag(state.system.bodies[state.planet.bodyIndex]), distance: 0, speed: 0 };
  const target = h.shipWarp > 0 ? null : gameShipFlight_warpTarget(state);
  const warpBody = target ? worldSystem_tag(state.system.bodies[target.body]) : '';
  const warpDistance = target ? Math.round(target.length / 64) : 0;
  const tick = gameState_skyTick(state);
  const F = gameShipFlight_FINE;
  let best = { name: '', d: Infinity, speed: 0 };
  for (const body of state.system.bodies) {
    const p = worldSystem_position(state.system, body.index, tick);
    const q = worldSystem_position(state.system, body.index, tick + 1);
    const d = Math.hypot(h.shipX - p[0], h.shipY - p[1], h.shipZ - p[2]) / 64 - (body.kind === 'star' ? body.size : body.size / 2);
    if (d >= best.d) continue;
    const speed = (Math.hypot(h.shipVX / F - (q[0] - p[0]), h.shipVY / F - (q[1] - p[1]), h.shipVZ / F - (q[2] - p[2])) / 64) * 20;
    best = { name: worldSystem_tag(body), d, speed };
  }
  return { flying: true, ...ship, warpBody, warpDistance, nearest: best.name, distance: Math.max(0, Math.round(best.d)), speed: Math.round(best.speed) };
}
