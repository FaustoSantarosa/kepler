// @file The flight's game state (integers only) and the basic operations every rule uses: spawn, remove, move, stack.
//
// Records are the protocol's records (shared/peerProtocol.ts), so the keyframe IS the state: nothing extra to copy.
// Things are kept in id order (Map insertion order); rules visit them in that order, so every browser agrees.
// `byCell` and `ground` are derived (rebuilt from the records), never sent.
// Split crew: every planet a crew member is on has its own loaded world (grid, ground, index) in `worlds`; the rules
// work on the entered one (`grid`, `ground`, `planet`, `byCell`, `here` point at it; see gamePlanets_enter).
import { config_GRAVITY, config_GRID_SUBDIVISION, config_Z_UNITS_PER_LAYER } from '../../shared/config';
import type { PeerProtocolEvent, PeerProtocolHeader, PeerProtocolPlayer, PeerProtocolSuit, PeerProtocolThing } from '../../shared/peerProtocol';
import { peerProtocol_HEADER_FIELDS, peerProtocol_SUIT_FIELDS, peerProtocol_THING_FIELDS, peerProtocol_blank } from '../../shared/peerProtocol';
import type { HexGrid } from './hexGrid';
import type { WorldCave } from './worldCave';
import type { WorldBodyGameZone } from './worldBodyGame';
import { gameCave_rock } from './gameCave';
import { gameIce_floor, gameIce_putDown } from './gameIce';
import type { WorldSystem } from './worldSystem';
import type { GameMusic } from './gameMusic';
import type { GameNature } from './gameNature';
import type { GamePast } from './gamePast';
import type { LifeSpeciesDef } from './lifeSpecies';
import { hexGrid_get, hexGrid_ring } from './hexGrid';
import { thingTypes_get, thingTypes_wades } from './thingTypes';

export type GameStateThing = PeerProtocolThing;
export type GameStateSuit = PeerProtocolSuit;
export type GameStatePlayer = PeerProtocolPlayer;

/** The planet the crew is on (derived from the seed by worldPlanet; never sent). */
export interface GameStatePlanet {
  /** Subtract `gravity` z units/tick from vertical speed every `gravityEvery` ticks (low gravity = jump higher). */
  gravity: number; gravityEvery: number;
  /** Degrees C at the surface: the mean over the cells (worldBodyGame), and each cell's (the HUD's outside). */
  temperature: number; temperatures: Int16Array;
  radiation: number; // 0 none … 9 deadly
  /** The liquid's surface in z units (only when hasSea). */
  seaLevel: number; hasSea: boolean;
  /** The sea's liquid for tides ('water', 'methane', 'ammonia', 'lava'; '' none) and its drawn preset. */
  liquid: string; liquidPreset: string;
  /** Ticks per full day. */
  dayTicks: number;
  /** Voice interference from the core / storms, 0..3. */
  interference: number;
  caves: boolean; // caves reach toward the core, or a lava world: eruptions can happen
  caveZones: WorldBodyGameZone[]; // each cave's (pocket's) own ambient and temperature (read through gameCave_zone)
  /** A tall atmosphere: the cloud floor's shell is drawn. */
  cloudShell: boolean;
  hue: number;
  air: string;
  /** Index in the system's bodies. */
  bodyIndex: number;
}

/** One loaded planet: everything derived from the seed for it, plus the index of its lying things. */
export interface GameStateWorld {
  /** Body index + 1 (0 = a placeholder before the first planet is built). */
  body: number;
  grid: HexGrid;
  ground: Int16Array;
  cave: WorldCave | null; // the caves under the surface (worldCave), null when none
  material: Uint8Array;
  planet: GameStatePlanet;
  byCell: Map<number, number[]>;
}

export interface GameState {
  header: PeerProtocolHeader;
  /** Loaded planets by body index + 1. */
  worlds: Map<number, GameStateWorld>;
  /** Body index + 1 of the entered world: the rules (and drawing) act on things with this body. */
  here: number;
  crewName: string;
  /** The crew robot's name ('' = none given). */
  robotName: string;
  grid: HexGrid;
  players: Map<string, GameStatePlayer>;
  things: Map<number, GameStateThing>;
  /** By astronaut thing id. */
  suits: Map<number, GameStateSuit>;
  /** Derived: ids of things lying in the world (holder 0) per cell, in id order. Key = layer * 65536 + cell. */
  byCell: Map<number, number[]>;
  /** Derived from the seed: ground height of each cell (z units) on the surface layer (a hole: its cave floor), and the caves (layer 0), null when none. */
  ground: Int16Array;
  cave: WorldCave | null;
  planet: GameStatePlanet;
  /** Derived: the solar system (bodies on rails). */
  system: WorldSystem;
  /** Derived: the run's species (generated thing types, in type order after the fixed ones). */
  species: LifeSpeciesDef[];
  /** Derived: ground material per cell (for drawing and what grows where). */
  material: Uint8Array;
  opinions: Map<number, number>; // what life learned to think of others (lifeOpinion); sent in keyframes only
  music: GameMusic | null; // the score, sent in keyframes (null: a bare state without a flight)
  past: GamePast | null; nature: GameNature | null; // what the history left, and the living ecosystems (null: a bare state)
  /** What happened this tick (sent reliably, then cleared). */
  events: PeerProtocolEvent[];
}

/** Where a held thing is on its holder. */
export const gameState_SLOT = { world: 0, left: 1, right: 2, tank: 3, helmet: 4, jetpack: 5, backpack: 6, storage: 7, aboard: 8, fitted: 9, making: 10, printing: 11 } as const;

export function gameState_create(seed: number, difficulty: number, subdivision = config_GRID_SUBDIVISION): GameState {
  const header = peerProtocol_blank(peerProtocol_HEADER_FIELDS);
  header.seed = seed;
  header.difficulty = difficulty;
  header.nextId = 1;
  const world = gameState_newWorld(0, hexGrid_get(subdivision));
  const state: GameState = {
    header, worlds: new Map([[0, world]]), here: 0, crewName: '', robotName: '', grid: world.grid, players: new Map(), things: new Map(), suits: new Map(), opinions: new Map(), music: null, past: null, nature: null,
    byCell: world.byCell, ground: world.ground, cave: world.cave, events: [], planet: world.planet,
    system: { seed: 0, bodies: [], landing: 1, push: 0, heat: 100, first: -1, second: -1, values: [] },
    species: [], material: world.material,
  };
  return state;
}

/** An empty world for a body (filled by worldPlanet_build once entered). */
export function gameState_newWorld(body: number, grid: HexGrid): GameStateWorld {
  return {
    body, grid, byCell: new Map(), ground: new Int16Array(grid.cellCount), cave: null, material: new Uint8Array(grid.cellCount),
    planet: {
      gravity: config_GRAVITY, gravityEvery: 1, temperature: 15, temperatures: new Int16Array(grid.cellCount), radiation: 0, seaLevel: 0, hasSea: false,
      liquid: '', liquidPreset: 'seaWater', dayTicks: 20 * 60 * 4, interference: 0, caves: false, caveZones: [], cloudShell: false, hue: 120, air: 'none', bodyIndex: Math.max(0, body - 1),
    },
  };
}

/** Points the rules at a loaded world. Fields replaced wholesale while it was entered are kept in the world first. */
export function gameState_use(state: GameState, world: GameStateWorld): void {
  const old = state.worlds.get(state.here);
  if (old) {
    old.planet = state.planet;
    old.ground = state.ground;
    old.cave = state.cave;
    old.material = state.material;
  }
  state.here = world.body;
  state.grid = world.grid;
  state.ground = world.ground;
  state.cave = world.cave;
  state.material = world.material;
  state.planet = world.planet;
  state.byCell = world.byCell;
}

export function gameState_cellKey(layer: number, cell: number): number {
  return layer * 65536 + cell;
}

/** A new thing lying in the world. Returns it (already indexed). */
export function gameState_spawn(state: GameState, type: number, cell: number, fields: Partial<GameStateThing> = {}): GameStateThing {
  const thing = peerProtocol_blank(peerProtocol_THING_FIELDS);
  thing.id = state.header.nextId++;
  thing.type = type;
  thing.cell = cell;
  thing.layer = 1;
  thing.body = state.here;
  thing.health = thingTypes_get(type).maxHealth;
  Object.assign(thing, fields);
  if (!fields.z && thing.holder === 0) thing.z = gameState_groundAt(state, thing.layer, cell, 0);
  state.things.set(thing.id, thing);
  if (thing.holder === 0) gameState_index(state, thing);
  return thing;
}

export function gameState_newSuit(thingId: number): GameStateSuit {
  return { ...peerProtocol_blank(peerProtocol_SUIT_FIELDS), thingId };
}

export function gameState_remove(state: GameState, id: number): void {
  const thing = state.things.get(id);
  if (!thing) return;
  if (thing.holder === 0) gameState_unindex(state, thing);
  for (const held of gameState_heldBy(state, id)) gameState_remove(state, held.id);
  state.things.delete(id);
  state.suits.delete(id);
}

/** Moves a lying thing to another cell, or layer (0 a cave, 1 the surface; keeps the index right). */
export function gameState_moveTo(state: GameState, thing: GameStateThing, cell: number, layer = thing.layer): void {
  if (thing.holder === 0) gameState_unindex(state, thing);
  thing.cell = cell;
  thing.layer = layer;
  if (thing.holder === 0) gameState_index(state, thing);
}

/** Puts a thing in someone's hand/slot (holder != 0) or back in the world (holder 0, at cell). */
export function gameState_setHolder(state: GameState, thing: GameStateThing, holder: number, slot: number, cell: number): void {
  if (thing.holder === 0) gameState_unindex(state, thing);
  else if (holder === 0) gameIce_putDown(state, thing); // down where its carrier lies
  thing.holder = holder;
  thing.slot = slot;
  thing.cell = cell;
  thing.vz = 0;
  if (holder === 0) {
    thing.z = gameState_groundAt(state, thing.layer, cell, thing.id);
    gameState_index(state, thing);
  }
}

/** Ids of things lying on a cell. */
export function gameState_at(state: GameState, layer: number, cell: number): number[] {
  return state.byCell.get(gameState_cellKey(layer, cell)) ?? [];
}

/** Things held or carried by a holder. */
export function gameState_heldBy(state: GameState, holder: number): GameStateThing[] {
  const list: GameStateThing[] = [];
  for (const thing of state.things.values()) if (thing.holder === holder) list.push(thing);
  return list;
}

export function gameState_inSlot(state: GameState, holder: number, slot: number): GameStateThing | undefined {
  for (const thing of state.things.values()) if (thing.holder === holder && thing.slot === slot) return thing;
  return undefined;
}

/** The sky clock: the tick orbits and planet spins run on (it stands still during part of a warp, gameShipWarp). */
export function gameState_skyTick(state: GameState): number {
  return state.header.tick - state.header.skyFrozen;
}

/**
 * Height (z units) a thing on this cell stands at: ground (or the sea's ice) + the top of standable things there.
 * `belowZ` limits it to things lying lower than that (what is under a thing, not what was put on top of it).
 */
export function gameState_groundAt(state: GameState, layer: number, cell: number, exceptId: number, belowZ = Infinity): number {
  let top = gameIce_floor(state, layer, cell, exceptId, belowZ);
  const mover = thingTypes_get(state.things.get(exceptId)?.type ?? 0);
  for (const id of gameState_at(state, layer, cell)) {
    const other = id === exceptId ? undefined : state.things.get(id);
    if (!other) continue;
    const type = thingTypes_get(other.type);
    if (type.standable && other.vz === 0 && other.z < belowZ && !thingTypes_wades(mover, type)) top = Math.max(top, other.z + type.height);
  }
  return Math.min(top, config_Z_UNITS_PER_LAYER - 1);
}

/** True when something on the cell blocks entry (a tree, another astronaut, a big thing's footprint, cave rock), but not what `exceptId`, the one entering, wades through. */
export function gameState_blocked(state: GameState, layer: number, cell: number, exceptId: number): boolean {
  if (gameCave_rock(state, layer, cell)) return true;
  const mover = thingTypes_get(state.things.get(exceptId)?.type ?? 0);
  for (const id of gameState_at(state, layer, cell)) {
    const other = id === exceptId ? undefined : state.things.get(id);
    if (other && !thingTypes_get(other.type).standable && !thingTypes_wades(mover, thingTypes_get(other.type))) return true;
  }
  return false;
}

export function gameState_event(state: GameState, kind: number, a = 0, b = 0, c = 0): void {
  state.events.push({ kind, a, b, c });
}

/** Rebuilds the derived index of every loaded world (after a keyframe, or things changing planet). */
export function gameState_reindex(state: GameState): void {
  const sorted = [...state.things.values()].sort((a, b) => a.id - b.id);
  state.things = new Map(sorted.map((t) => [t.id, t]));
  const entered = state.worlds.get(state.here);
  for (const world of state.worlds.values()) {
    gameState_use(state, world);
    state.byCell.clear();
    for (const thing of sorted) if (thing.holder === 0 && thing.body === world.body) gameState_index(state, thing);
  }
  if (entered) gameState_use(state, entered);
}

/** The astronaut thing of a player (undefined if removed). */
export function gameState_playerThing(state: GameState, playerId: string): GameStateThing | undefined {
  const player = state.players.get(playerId);
  return player ? state.things.get(player.thingId) : undefined;
}

function gameState_index(state: GameState, thing: GameStateThing): void {
  for (const cell of gameState_cells(state, thing)) {
    const key = gameState_cellKey(thing.layer, cell);
    const list = state.byCell.get(key);
    if (!list) state.byCell.set(key, [thing.id]);
    else {
      list.push(thing.id);
      list.sort((a, b) => a - b);
    }
  }
}

/** Cells a lying thing covers: its own, plus `footprint` rings around it for big things. */
function gameState_cells(state: GameState, thing: GameStateThing): number[] {
  const footprint = thingTypes_get(thing.type).footprint;
  return footprint > 0 ? hexGrid_ring(state.grid, thing.cell, footprint) : [thing.cell];
}

function gameState_unindex(state: GameState, thing: GameStateThing): void {
  for (const cell of gameState_cells(state, thing)) {
    const key = gameState_cellKey(thing.layer, cell);
    const list = state.byCell.get(key);
    if (!list) continue;
    const i = list.indexOf(thing.id);
    if (i >= 0) list.splice(i, 1);
    if (list.length === 0) state.byCell.delete(key);
  }
}
