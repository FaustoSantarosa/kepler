// @file The ice of an ecosystem's sea: a sheet that freezes and melts with the seasons, over a sea that goes on beneath it (ECOLOGY.md §11). Which sea cells are frozen now, which land and ice can be walked without swimming, how far the nearest land is, and whether a species can go from one cell to another.
//
// Worked out from the mean temperature and the season alone (day and night would only make it flicker), against the
// freezing point of the liquid the sea was made of. Nothing about it is stored: same moment, same ice.
import { ecoRules_CONFIG } from './ecoRules';
import { gameTrig_ONE } from './gameTrig';
import type { HexGrid } from './hexGrid';
import type { WorldBodyValues } from './worldBody';
import { worldBody_CONFIG } from './worldBody';
import { worldBodyClimate_delta } from './worldBodyClimate';
import type { WorldBodyMap } from './worldBodyMap';

export interface EcoIce {
  /** The sea's freezing point (no sea: far under any temperature). */
  freezing: number;
  /** Surface cells of the sea that are frozen now (1), and what share of the sea they are (%). */
  frozen: Uint8Array;
  percent: number;
  /** How far the season alone moves each surface cell's temperature now. */
  season: Int16Array;
  /** By surface cell: which stretch of land and ice it is of now (-1 = open sea): one walks only within a stretch. */
  way: Int16Array;
  /** By surface cell: which lands ice ever joins it to: those there may meet. */
  realm: Int16Array;
  /** By surface cell: hops to the nearest land (0 = land). */
  shore: Int16Array;
}

/** What a species has to be to tell where it can go. */
export interface EcoIceWalker {
  part: number;
  wet: number;
  rooted: boolean;
}

/** Numbers the connected stretches of the cells that are in, in cell order (-1 = out). */
export function ecoIce_stretches(grid: HexGrid, isIn: (cell: number) => boolean, out: Int16Array): void {
  out.fill(-1);
  let count = 0;
  for (let start = 0; start < grid.cellCount; start++) {
    if (out[start] >= 0 || !isIn(start)) continue;
    const open = [start];
    out[start] = count;
    for (let cell = open.pop(); cell !== undefined; cell = open.pop()) {
      for (let k = 0; k < grid.neighborCount[cell]; k++) {
        const other = grid.neighbors[cell * 6 + k];
        if (out[other] >= 0 || !isIn(other)) continue;
        out[other] = count;
        open.push(other);
      }
    }
    count++;
  }
}

/** `zone` 0 = a surface cell where something can live, `wet` 1 = sea (frozen or not). */
export function ecoIce_make(map: WorldBodyMap, values: WorldBodyValues, size: number, zone: Int16Array, wet: Uint8Array): EcoIce {
  const { grid } = map;
  const n = grid.cellCount;
  const freezing = values.ocean ? worldBody_CONFIG.freezing[values.ocean] : -10000;
  const ice: EcoIce = { freezing, frozen: new Uint8Array(n), percent: 0, season: new Int16Array(n), way: new Int16Array(n), realm: new Int16Array(n), shore: new Int16Array(n).fill(-1) };
  // The coldest a cell gets, in the winter of its own half.
  const still = { ...values, swingDay: 0 };
  const ecoIce_winter = (c: number): number => map.temperature[c] - Math.abs(worldBodyClimate_delta(still, size, c, { sun: [0, 0, 0], season: gameTrig_ONE }));
  ecoIce_stretches(grid, (c) => zone[c] === 0 && (!wet[c] || ecoIce_winter(c) < freezing), ice.realm);
  const queue: number[] = [];
  for (let c = 0; c < n; c++) if (zone[c] === 0 && !wet[c]) {
    ice.shore[c] = 0;
    queue.push(c);
  }
  for (let i = 0; i < queue.length; i++) {
    for (let k = 0; k < grid.neighborCount[queue[i]]; k++) {
      const next = grid.neighbors[queue[i] * 6 + k];
      if (ice.shore[next] >= 0 || zone[next] !== 0) continue;
      ice.shore[next] = ice.shore[queue[i]] + 1;
      queue.push(next);
    }
  }
  ecoIce_stretches(grid, (c) => zone[c] === 0 && !wet[c], ice.way);
  return ice;
}

/** The ice of the season set in `ice.season`; `values` with the ecology's seasons. */
export function ecoIce_freeze(ice: EcoIce, map: WorldBodyMap, values: WorldBodyValues, zone: Int16Array, wet: Uint8Array): void {
  if (!values.ocean) return;
  let [changed, sea, frozen] = [false, 0, 0];
  for (let c = 0; c < ice.frozen.length; c++) {
    // Holes to the caves never freeze over.
    if (!wet[c] || zone[c] !== 0) continue;
    const now = map.temperature[c] + ice.season[c] < ice.freezing ? 1 : 0;
    if (now !== ice.frozen[c]) changed = true;
    ice.frozen[c] = now;
    sea++;
    frozen += now;
  }
  ice.percent = Math.trunc((frozen * 100) / Math.max(1, sea));
  if (changed) ecoIce_stretches(map.grid, (c) => zone[c] === 0 && (!wet[c] || ice.frozen[c] === 1), ice.way);
}

/** Whether a node is sea to a species of the land: the ice over it, or open water. */
export function ecoIce_atSea(place: { cells: number; wet: Uint8Array }, node: number, s: EcoIceWalker): boolean {
  return !s.wet && node < place.cells && place.wet[node] === 1;
}

/** Whether a species can go from a node to one beside it, or see what is there: its own patch, and for land animals whatever land the ice joins to it now. One that fell in the water swims anywhere. */
export function ecoIce_open(place: { cells: number; part: Int16Array; zone: Int16Array; ice: EcoIce }, from: number, at: number, s: EcoIceWalker): boolean {
  if (s.wet || s.rooted || at >= place.cells) return place.part[at] === s.part;
  const { way } = place.ice;
  return way[from] < 0 ? place.zone[at] === 0 : way[at] === way[from];
}

/** Whether one that wanders would step there: not too far out on the ice. */
export function ecoIce_near(place: { ice: EcoIce }, cell: number): boolean {
  return place.ice.shore[cell] <= ecoRules_CONFIG.ice.out;
}
