// @file A body's cave heights (notes WORLD.md §7, §11, decision 0023), from its cave cells (worldBodyCaves) and its surface
// heights: the cave floor (each pocket's own floor radius plus a noise on the cave grid; a step where two pockets meet), the stalactite ceiling (the
// surface offset down by the roof, then by a smooth or pointy noise), eased together across the wall band to meet at
// their middle on the joining silhouette, and the Z pass: every cell keeps `minClear` of room (the floor sinks), holes
// drop straight to the floor, and round a hole the roof pinches to nothing (surface and ceiling meet at their middle).
// No wall to climb out by: the jetpack lifts a thing out of a hole (gameMove_layer).
// Heights in z units in the surface's frame (0 = the body's nominal radius, 64 per world unit). Integers only.
//
// The game and the planet lab both build caves through this: the game's ground (worldPlanet) or the lab's own heights.
import type { HexGrid } from './hexGrid';
import type { WorldBodyConfig, WorldBodyValues } from './worldBody';
import { worldBodyCaves_half } from './worldBodyCaves';
import type { WorldBodyMap } from './worldBodyMap';
import { worldBodyMap_SURFACE } from './worldBodyMap';

/** What lies under a surface cell. */
export const worldCave_KIND = {
  /** Solid rock: no cave. */
  rock: 0,
  /** Open cave (floor under a ceiling). */
  open: 1,
  /** A hole: open from the cave floor to the sky. */
  hole: 2,
  /** On the cave's edge: floor and ceiling meet (the joining silhouette, a rim over rock). */
  edge: 3,
} as const;

/** z units per world unit; r10 (tenths of a unit) to z: × 64 / 10. */
const Z_PER_UNIT = 64;

export interface WorldCave {
  /** worldCave_KIND per surface cell. */
  kind: Uint8Array;
  /** Cave floor per cell (z units); valid where kind is not rock. */
  floor: Int16Array;
  /** Cave ceiling per cell (z units); on a hole, the roof's bottom there (where a thing changes layer). */
  ceiling: Int16Array;
  /** The surface with the roof pinched round the holes, and the holes down at their floor (z units). */
  surface: Int16Array;
  /** 1 on cells next to a hole (the roof is pinched there: surface = ceiling). */
  rim: Uint8Array;
  /** 1 on hole and rim cells of a dry cave system: open ground that lies below the sea's level, yet the sea is not there. */
  dry: Uint8Array;
  /** Per pocket: its liquid's level (z units), or null when it has no liquid of its own to draw. */
  seaLevels: (number | null)[];
  /** The cave system under each cell (worldBodyMap's `cave`), -1 rock. */
  system: Int16Array;
  /** The pocket under each cell (worldBodyMap's `pocket`), -1 rock: its own floor, liquid and conditions. */
  pocket: Int16Array;
}

/** Integer hash of a few numbers, 0 … 2^31 − 1. */
function worldCave_hash(a: number, b: number, c: number, d: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x27d4eb2f) ^ Math.imul(c + 0x165667b1, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 13), 0x85ebca77) ^ Math.imul(d + 0x7f4a7c15, 0xc2b2ae3d);
  h ^= h >>> 16;
  return h & 0x7fffffff;
}

/** Integer square root (exact for the sizes used here). */
function worldCave_sqrt(x: number): number {
  return Math.floor(Math.sqrt(Math.max(0, x)));
}

/**
 * The caves' heights for a body with caves, over `surface` (z units per cell, the body's own grid).
 * Null when the body has no caves.
 */
export function worldCave_build(seed: number, values: WorldBodyValues, map: WorldBodyMap, surface: ArrayLike<number>, settings: WorldBodyConfig): WorldCave | null {
  if (!values.caves || map.caves.length === 0) return null;
  const grid: HexGrid = map.grid;
  const n = grid.cellCount;
  const C = settings.caves;
  const K = worldCave_KIND;
  const half = worldBodyCaves_half(grid);

  // Floor: each pocket's floor radius plus a noise on the cave grid, carried to the surface cells (a cell between two
  // cave cells takes their middle). A rock cell on the edge takes a neighboring pocket's.
  const floorZ = map.pockets.map((p) => Math.trunc(((p.floor - values.surfaceRadius) * Z_PER_UNIT) / 10));
  const pocketAt = new Int16Array(n);
  for (let f = 0; f < n; f++) {
    let p = map.pocket[f];
    for (let k = 0; k < grid.neighborCount[f] && p < 0; k++) p = map.pocket[grid.neighbors[f * 6 + k]];
    pocketAt[f] = Math.max(0, p);
  }
  const coarseNoise = new Int32Array(half.coarse.cellCount);
  for (let c = 0; c < coarseNoise.length; c++) coarseNoise[c] = (worldCave_hash(seed, values.index, c, 1) % (2 * C.floorNoise + 1)) - C.floorNoise;
  // Stalactites: smooth (averaged with the neighbors, twice) or pointy (squared: mostly short, a few long spikes).
  const depth = Math.max(1, C.stalactiteDepth);
  let hang = new Int32Array(n);
  for (let f = 0; f < n; f++) hang[f] = worldCave_hash(seed, values.index, f, 2) % (depth + 1);
  if (values.stalactites === 'smooth') {
    for (let pass = 0; pass < 2; pass++) {
      const next = new Int32Array(n);
      for (let f = 0; f < n; f++) {
        let sum = hang[f] * 2;
        for (let k = 0; k < grid.neighborCount[f]; k++) sum += hang[grid.neighbors[f * 6 + k]];
        next[f] = Math.floor(sum / (grid.neighborCount[f] + 2));
      }
      hang = next;
    }
  } else for (let f = 0; f < n; f++) hang[f] = Math.floor((hang[f] * hang[f]) / depth);

  const floorBase = new Int32Array(n);
  const ceilingBase = new Int32Array(n);
  for (let f = 0; f < n; f++) {
    ceilingBase[f] = surface[f] - C.roof - hang[f];
    const noise = (coarseNoise[half.parents[f * 2]] + coarseNoise[half.parents[f * 2 + 1]]) >> 1;
    // Z pass: room everywhere a cave can open (the floor sinks under a low ceiling).
    floorBase[f] = Math.min(floorZ[pocketAt[f]] + noise, ceilingBase[f] - C.minClear);
  }

  const kind = new Uint8Array(n);
  for (let f = 0; f < n; f++) kind[f] = map.hole[f] ? K.hole : map.open[f] > 0 ? K.open : K.rock;
  const rim = new Uint8Array(n);
  for (let f = 0; f < n; f++) {
    if (kind[f] === K.rock || kind[f] === K.edge) continue;
    for (let k = 0; k < grid.neighborCount[f]; k++) {
      const m = grid.neighbors[f * 6 + k];
      if (kind[m] === K.rock) kind[m] = K.edge;
      if (kind[f] === K.hole && kind[m] !== K.hole) rim[m] = 1;
    }
  }

  const floor = new Int16Array(n);
  const ceiling = new Int16Array(n);
  const ground = new Int16Array(n);
  for (let f = 0; f < n; f++) ground[f] = surface[f];
  for (let f = 0; f < n; f++) {
    const fb = floorBase[f];
    const cb = ceilingBase[f];
    const mid = (fb + cb) >> 1;
    if (kind[f] === K.hole) {
      floor[f] = fb;
      ceiling[f] = cb;
      ground[f] = fb;
      continue;
    }
    // Across the wall band floor and ceiling ease toward their middle: a round profile (a quarter circle), 0 on the
    // joining silhouette, full room inside the pocket.
    const e = kind[f] === K.open ? map.open[f] * 10 : 0;
    const ease = worldCave_sqrt(1000000 - (1000 - e) * (1000 - e));
    let fl = mid + Math.trunc(((fb - mid) * ease) / 1000);
    let ce = mid + Math.trunc(((cb - mid) * ease) / 1000);
    if (rim[f]) {
      // Round a hole the roof pinches to nothing: surface and ceiling meet at their middle (over rock, the floor too).
      const lip = (surface[f] + ce) >> 1;
      ce = lip;
      ground[f] = lip;
      if (kind[f] === K.edge) fl = lip;
    }
    floor[f] = fl;
    ceiling[f] = ce;
  }

  // Holes and pinched rims reach below the sea's level: on land they are dry, unless their system is joined to the ocean.
  const dry = new Uint8Array(n);
  for (let f = 0; f < n; f++) {
    if (kind[f] !== K.hole || map.caves[map.cave[f]]?.underwater) continue;
    dry[f] = 1;
    for (let k = 0; k < grid.neighborCount[f]; k++) {
      const m = grid.neighbors[f * 6 + k];
      if (map.surface[m] === worldBodyMap_SURFACE.ground) dry[m] = 1;
    }
  }

  // Each pocket's own liquid (its system's cave sea, or a lava cave's lava) fills its lowest third; underwater caves
  // are full of the sea (nothing of their own to draw).
  const seaLevels = map.pockets.map((p) => {
    if (!p.sea || map.caves[p.system].underwater) return null;
    let lowest = Infinity;
    let room = 0;
    for (let f = 0; f < n; f++) {
      if (map.pocket[f] !== p.id || kind[f] !== K.open || floor[f] >= lowest) continue;
      lowest = floor[f];
      room = ceiling[f] - floor[f];
    }
    return Number.isFinite(lowest) ? lowest + Math.floor(room / 3) : null;
  });
  return { kind, floor, ceiling, surface: ground, rim, dry, seaLevels, system: map.cave, pocket: map.pocket };
}
