// @file Where an ecosystem lives: a celestial body's cells as nodes (its surface, and the caves under it), dry or under a liquid, grouped into zones that share one air and one sea; each node's temperature right now, and the cells around each cell.
//
// Node = cell on the surface, cell count + cell in a cave. Zone 0 is the surface, zone k + 1 cave system k. Airs of
// different zones do not mix (ECOLOGY.md §7). Lava and hot caves are no place to live.
import type { EcoIce } from './ecoIce';
import { ecoIce_freeze, ecoIce_make } from './ecoIce';
import { ecoMatter_NONE, ecoMatter_of, ecoMatter_score } from './ecoMatter';
import type { EcoMatterScore } from './ecoMatter';
import { ecoRules_CONFIG } from './ecoRules';
import { gameTrig_ONE } from './gameTrig';
import type { HexGrid } from './hexGrid';
import { worldBody_CONFIG } from './worldBody';
import type { WorldBodyValues } from './worldBody';
import type { WorldBodyClimateSky } from './worldBodyClimate';
import { worldBodyClimate_caveDelta, worldBodyClimate_deltas, worldBodyClimate_sky } from './worldBodyClimate';
import type { WorldBodyGame } from './worldBodyGame';
import { worldBodyGame_first, worldBodyGame_liquidAmbient } from './worldBodyGame';
import { worldBodyMap_SURFACE } from './worldBodyMap';
import { worldIce_climate } from './worldIce';
import type { WorldSystem } from './worldSystem';

export const ecoPlace_RINGS = 5;
/** Cells within that many rings of one, itself included. */
export const ecoPlace_NEAR = 1 + 3 * ecoPlace_RINGS * (ecoPlace_RINGS + 1);

export interface EcoPlaceZone {
  air: EcoMatterScore;
  sea: EcoMatterScore;
}

export interface EcoPlace {
  system: WorldSystem;
  index: number;
  body: WorldBodyGame;
  size: number;
  grid: HexGrid;
  cells: number;
  /** Zone of each node, -1 = nothing lives there. */
  zone: Int16Array;
  /** 1 = under a liquid (a frozen sea too: it goes on under its ice). */
  wet: Uint8Array;
  /** The sea's ice now. */
  ice: EcoIce;
  /** The connected patch of each node (same zone, all dry or all wet), -1 = none: a web lives in one. */
  part: Int16Array;
  /** 1 = a way through between two things nobody walks over (rock, lava, a hole): something rooted there would close it. */
  narrow: Uint8Array;
  /** 1 = beside something of the game that keeps room (a tree, a menhir, a boulder: gameRoom_mark): nothing takes root there. */
  taken: Uint8Array;
  zones: EcoPlaceZone[];
  /** Each node's temperature right now (ecoPlace_warm): in a sea the water's, never under its freezing point. */
  warm: Int16Array;
  /** The air's over each surface cell, what one standing on the ice feels. */
  over: Int16Array;
  /** The middle of its range. */
  mean: Int16Array;
  /** The cells around each cell, nearest rings first (ecoPlace_NEAR each, -1 = none), and where each ring starts. */
  near: Int16Array;
  /** The body's values with the ecology's seasons (ecoRules climate.yearly). */
  climate: WorldBodyValues;
  /** Season −100 … 100: + is the north's summer. */
  season: number;
  /** Degrees that dust in the sky takes from the surface (a meteorite, an eruption: ecoActs_strike). */
  chill: number;
  /** Whether gases stay (enough gravity) and liquids do (a sea) in each zone. */
  gases: boolean;
}

const nearCache = new Map<number, Int16Array>();

/** Ring r's first place in a cell's list. */
export function ecoPlace_ring(r: number): number {
  return r <= 0 ? 0 : 1 + 3 * r * (r - 1);
}

function ecoPlace_nearOf(grid: HexGrid): Int16Array {
  const known = nearCache.get(grid.cellCount);
  if (known) return known;
  const near = new Int16Array(grid.cellCount * ecoPlace_NEAR).fill(-1);
  const seen = new Int32Array(grid.cellCount).fill(-1);
  for (let cell = 0; cell < grid.cellCount; cell++) {
    seen[cell] = cell;
    let ring = [cell];
    near[cell * ecoPlace_NEAR] = cell;
    for (let r = 1; r <= ecoPlace_RINGS; r++) {
      const next: number[] = [];
      for (const c of ring) {
        for (let k = 0; k < grid.neighborCount[c]; k++) {
          const other = grid.neighbors[c * 6 + k];
          if (seen[other] === cell) continue;
          seen[other] = cell;
          next.push(other);
        }
      }
      // Rings round a pentagon are shorter: the rest of the ring stays -1.
      for (let i = 0; i < next.length; i++) near[cell * ecoPlace_NEAR + ecoPlace_ring(r) + i] = next[i];
      ring = next;
    }
  }
  nearCache.set(grid.cellCount, near);
  return near;
}

/** Numbers the connected patches, in node order. */
function ecoPlace_parts(grid: HexGrid, zone: Int16Array, wet: Uint8Array): Int16Array {
  const part = new Int16Array(zone.length).fill(-1);
  let count = 0;
  for (let start = 0; start < zone.length; start++) {
    if (zone[start] < 0 || part[start] >= 0) continue;
    const layer = start >= grid.cellCount ? grid.cellCount : 0;
    const open = [start];
    part[start] = count;
    for (let node = open.pop(); node !== undefined; node = open.pop()) {
      for (let k = 0; k < grid.neighborCount[node - layer]; k++) {
        const other = grid.neighbors[(node - layer) * 6 + k] + layer;
        if (part[other] >= 0 || zone[other] !== zone[node] || wet[other] !== wet[node]) continue;
        part[other] = count;
        open.push(other);
      }
    }
    count++;
  }
  return part;
}

/** Nodes whose free neighbours are not all side by side, but in two groups or more. */
function ecoPlace_narrow(grid: HexGrid, zone: Int16Array): Uint8Array {
  const narrow = new Uint8Array(zone.length);
  for (let node = 0; node < zone.length; node++) {
    if (zone[node] < 0) continue;
    const layer = node >= grid.cellCount ? grid.cellCount : 0;
    const cell = node - layer;
    const count = grid.neighborCount[cell];
    let groups = 0;
    for (let k = 0; k < count; k++) {
      const free = zone[grid.neighbors[cell * 6 + k] + layer] >= 0;
      if (free && zone[grid.neighbors[cell * 6 + ((k + 1) % count)] + layer] < 0) groups++;
    }
    if (groups > 1) narrow[node] = 1;
  }
  return narrow;
}

/** A body's places with their scores at the start; null for a sun. */
export function ecoPlace_make(system: WorldSystem, index: number): EcoPlace | null {
  const body = worldBodyGame_first(system, index);
  if (!body) return null;
  const { map, values } = body;
  const { grid } = map;
  const cells = grid.cellCount;
  const { air, sea, cave } = ecoRules_CONFIG.scores;
  const zones: EcoPlaceZone[] = [{ air: ecoMatter_score(ecoMatter_of(body.air), air), sea: ecoMatter_score(values.ocean ? ecoMatter_of(worldBodyGame_liquidAmbient(values.ocean)) : ecoMatter_NONE, sea) }];
  for (const system_ of map.caves) {
    const inside = body.caves[system_.pockets[0]];
    const ambient = system_.underwater ? ecoMatter_NONE : ecoMatter_of(inside.ambient);
    zones.push({ air: ecoMatter_score(ambient, cave), sea: ecoMatter_score(system_.sea ? ecoMatter_of(worldBodyGame_liquidAmbient(system_.sea)) : ecoMatter_NONE, cave) });
  }
  const zone = new Int16Array(cells * 2).fill(-1);
  const wet = new Uint8Array(cells * 2);
  for (let c = 0; c < cells; c++) {
    if (map.surface[c] !== worldBodyMap_SURFACE.lava && !map.hole[c]) zone[c] = 0;
    if (map.surface[c] === worldBodyMap_SURFACE.sea || map.surface[c] === worldBodyMap_SURFACE.ice) wet[c] = 1;
    const pocket = map.pocket[c] >= 0 ? map.pockets[map.pocket[c]] : null;
    if (!pocket || pocket.hot) continue;
    zone[cells + c] = pocket.system + 1;
    if (map.caves[pocket.system].underwater) wet[cells + c] = 1;
  }
  const climate = worldIce_climate(values);
  const { size } = system.bodies[index];
  const ice = ecoIce_make(map, climate, size, zone, wet);
  const place: EcoPlace = {
    system, index, body, size, grid, cells, zone, wet, ice, part: ecoPlace_parts(grid, zone, wet), narrow: ecoPlace_narrow(grid, zone), taken: new Uint8Array(cells * 2), zones, warm: new Int16Array(cells * 2), over: new Int16Array(cells),
    mean: new Int16Array(cells * 2), near: ecoPlace_nearOf(grid), climate, season: 0, chill: 0, gases: values.gravityMagnetism >= worldBody_CONFIG.atmosphere.minGravity,
  };
  for (let c = 0; c < cells; c++) {
    place.mean[c] = wet[c] ? Math.max(ice.freezing, map.temperature[c]) : map.temperature[c];
    if (zone[cells + c] >= 0) place.mean[cells + c] = map.pockets[map.pocket[c]].temperature;
  }
  ecoPlace_warm(place, 0);
  return place;
}

/** Sets every node's temperature, the season and the ice for a tick. */
export function ecoPlace_warm(place: EcoPlace, tick: number): void {
  const { body, climate, size, cells, zone, wet, warm, over, ice } = place;
  const sky: WorldBodyClimateSky = worldBodyClimate_sky(place.system, place.index, tick);
  place.season = Math.trunc((sky.season * 100) / gameTrig_ONE);
  const inCave = body.map.pockets.map((p) => p.temperature + (p.hot ? 0 : worldBodyClimate_caveDelta(climate, size, p.center, sky)));
  worldBodyClimate_deltas(climate, size, sky, ice.season, over);
  for (let c = 0; c < cells; c++) {
    if (zone[c] >= 0) {
      over[c] += body.map.temperature[c] - place.chill;
      warm[c] = wet[c] ? Math.max(ice.freezing, over[c]) : over[c];
    }
    if (zone[cells + c] >= 0) warm[cells + c] = inCave[body.map.pocket[c]];
  }
  ecoIce_freeze(ice, body.map, climate, zone, wet);
}

/** Temperatures of some nodes through a year, day and night (sorted): what a species made for the place gets to know. */
export function ecoPlace_year(place: EcoPlace, nodes: readonly number[]): number[] {
  const { orbitTicks, dayTicks } = place.system.bodies[place.index];
  const every = Math.max(1, Math.trunc(nodes.length / 150));
  const out: number[] = [];
  for (let i = 0; i < 12; i++) {
    ecoPlace_warm(place, Math.trunc((orbitTicks * i) / 12) + Math.trunc((dayTicks * (i % 4)) / 4));
    for (let k = 0; k < nodes.length; k += every) out.push(place.warm[nodes[k]]);
  }
  ecoPlace_warm(place, 0);
  return out.sort((a, b) => a - b);
}

/** What surrounds one of the sea (wet) or of the land at a node now: its zone's liquid, or its air (an ingredient, or none). */
export function ecoPlace_ambient(place: EcoPlace, node: number, wet: number): number {
  const zone = place.zones[place.zone[node]];
  return wet ? zone.sea.lead : zone.air.lead;
}

/** The temperature one of the sea (wet) or of the land feels at a node now. */
export function ecoPlace_degrees(place: EcoPlace, node: number, wet: number): number {
  return !wet && node < place.cells ? place.over[node] : place.warm[node];
}
