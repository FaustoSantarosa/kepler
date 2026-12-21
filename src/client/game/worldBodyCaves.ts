// @file A body's cave cells (notes WORLD.md §7, decision 0023): holes grown on the surface grid, each hole's pocket
// grown on the cave grid (half the surface's subdivision), the wall band out to the joining silhouette, and pockets that
// touch joined into cave systems. Cells only: the heights (floor, stalactite ceiling, the Z pass) are worldCave's.
//
// Growth ("propagation") picks a frontier neighbor at random, each weighted roundness ^ (its selected neighbors), so
// blobs come out round-ish. Integers only.
import type { HexGrid } from './hexGrid';
import { hexGrid_get } from './hexGrid';
import type { WorldBodyConfig, WorldBodyRng, WorldBodyValues } from './worldBody';

/** The cave grid under a surface grid of even subdivision n: subdivision n / 2, each cave cell exactly under a surface cell. */
export interface WorldBodyCavesHalf {
  coarse: HexGrid;
  /** Surface cell over each cave cell. */
  fineOf: Int32Array;
  /** Per surface cell, the two cave cells it lies between (the same one twice for a cell right over a cave cell). */
  parents: Int32Array;
}

/** What worldBodyCaves_build marks on the surface grid's cells. */
export interface WorldBodyCavesCells {
  /** 1 on hole cells. */
  hole: Uint8Array;
  /** How open the cave is under each cell: 100 inside a pocket, falling to 0 on the joining silhouette and in rock. */
  open: Uint8Array;
  /** Cave system id of every cell with open > 0 or a hole, -1 elsewhere. */
  cave: Int16Array;
  /** Per system: its hole cells and how many pockets joined into it. */
  systems: { holes: number[]; pockets: number; cells: number }[];
}

const halfCache = new Map<number, WorldBodyCavesHalf>();

/** The cave grid for a surface grid (its subdivision must be even). */
export function worldBodyCaves_half(fine: HexGrid): WorldBodyCavesHalf {
  let half = halfCache.get(fine.subdivision);
  if (half) return half;
  const coarse = hexGrid_get(Math.max(1, fine.subdivision >> 1));
  const byPosition = new Map<string, number>();
  for (let c = 0; c < fine.cellCount; c++) byPosition.set(`${fine.positions[c * 3]},${fine.positions[c * 3 + 1]},${fine.positions[c * 3 + 2]}`, c);
  const fineOf = new Int32Array(coarse.cellCount);
  const coarseOf = new Int32Array(fine.cellCount).fill(-1);
  for (let c = 0; c < coarse.cellCount; c++) {
    const f = byPosition.get(`${coarse.positions[c * 3]},${coarse.positions[c * 3 + 1]},${coarse.positions[c * 3 + 2]}`) ?? -1;
    if (f < 0) throw new Error(`worldBodyCaves: subdivision ${fine.subdivision} is not even`);
    fineOf[c] = f;
    coarseOf[f] = c;
  }
  const parents = new Int32Array(fine.cellCount * 2).fill(-1);
  for (let f = 0; f < fine.cellCount; f++) {
    if (coarseOf[f] >= 0) {
      parents[f * 2] = parents[f * 2 + 1] = coarseOf[f];
      continue;
    }
    // The middle of a cave edge: exactly two of its neighbors lie over cave cells, the edge's ends.
    let found = 0;
    for (let k = 0; k < fine.neighborCount[f] && found < 2; k++) {
      const c = coarseOf[fine.neighbors[f * 6 + k]];
      if (c >= 0) parents[f * 2 + found++] = c;
    }
    if (found === 1) parents[f * 2 + 1] = parents[f * 2];
  }
  half = { coarse, fineOf, parents };
  halfCache.set(fine.subdivision, half);
  return half;
}

/** Holes, pockets, wall bands and cave systems for a body with caves. */
export function worldBodyCaves_build(grid: HexGrid, rng: WorldBodyRng, values: WorldBodyValues, settings: WorldBodyConfig): WorldBodyCavesCells {
  const C = settings.caves;
  const n = grid.cellCount;
  const hole = new Uint8Array(n);
  const open = new Uint8Array(n);
  const owner = new Int16Array(n).fill(-1);
  const half = worldBodyCaves_half(grid);
  const parent: number[] = [];
  const worldBodyCaves_root = (p: number): number => (parent[p] === p ? p : (parent[p] = worldBodyCaves_root(parent[p])));
  const worldBodyCaves_claim = (c: number, h: number) => {
    if (owner[c] >= 0 && worldBodyCaves_root(owner[c]) !== worldBodyCaves_root(h)) parent[worldBodyCaves_root(owner[c])] = worldBodyCaves_root(h);
    owner[c] = h;
  };
  const holeCells: number[][] = [];
  for (let h = 0; h < values.holes; h++) {
    parent.push(h);
    // The hole: a random surface cell, grown to its size.
    const cells = worldBodyCaves_grow(grid, rng, rng.below(n), rng.range(C.holeCells[0], C.holeCells[1]), C.roundness);
    holeCells.push(cells);
    // The pocket's seed: a cave cell whose center is inside the hole, or the cave cell under one of its cells.
    const inside = cells.map((f) => half.parents[f * 2]).filter((c, i) => half.fineOf[c] === cells[i]);
    const any = cells[rng.below(cells.length)];
    const seed = inside.length > 0 ? inside[rng.below(inside.length)] : half.parents[any * 2 + rng.below(2)];
    const pocket = worldBodyCaves_grow(half.coarse, rng, seed, rng.range(C.pocketCells[0], C.pocketCells[1]), C.roundness);
    const rings = rng.range(C.joinRings[0], C.joinRings[1]);
    for (const [c, percent] of worldBodyCaves_band(grid, half, pocket, rings * 2)) {
      if (percent === 0) continue;
      if (percent > open[c]) open[c] = percent;
      worldBodyCaves_claim(c, h);
    }
    for (const c of cells) {
      hole[c] = 1;
      worldBodyCaves_claim(c, h);
    }
  }
  const ids = new Map<number, number>();
  const systems: WorldBodyCavesCells['systems'] = [];
  for (let h = 0; h < values.holes; h++) {
    const r = worldBodyCaves_root(h);
    if (!ids.has(r)) {
      ids.set(r, systems.length);
      systems.push({ holes: [], pockets: 0, cells: 0 });
    }
    const system = systems[ids.get(r) as number];
    system.pockets++;
    for (const c of holeCells[h]) if (!system.holes.includes(c)) system.holes.push(c);
  }
  const cave = new Int16Array(n).fill(-1);
  for (let c = 0; c < n; c++) {
    if (owner[c] < 0 || (open[c] === 0 && !hole[c])) continue;
    const id = ids.get(worldBodyCaves_root(owner[c])) as number;
    cave[c] = id;
    systems[id].cells++;
  }
  return { hole, open, cave, systems };
}

/**
 * A pocket (cave cells) on the surface grid: every surface cell over a pocket cell or between two of them is fully
 * open (100); out from there the openness falls with each hop, to 0 on the joining silhouette `width` hops out.
 * Returns [cell, percent] for every cell with percent > 0 and the silhouette's cells (percent 0).
 */
function worldBodyCaves_band(grid: HexGrid, half: WorldBodyCavesHalf, pocket: number[], width: number): [number, number][] {
  const inPocket = new Set(pocket);
  const hops = new Map<number, number>();
  let queue: number[] = [];
  for (const c of pocket) {
    const f = half.fineOf[c];
    hops.set(f, 0);
    queue.push(f);
  }
  // Cells between two pocket cells (the middles of the pocket's own edges) are inside too.
  for (const f of [...queue]) {
    for (let k = 0; k < grid.neighborCount[f]; k++) {
      const m = grid.neighbors[f * 6 + k];
      if (!hops.has(m) && inPocket.has(half.parents[m * 2]) && inPocket.has(half.parents[m * 2 + 1])) {
        hops.set(m, 0);
        queue.push(m);
      }
    }
  }
  for (let d = 1; d <= width && queue.length > 0; d++) {
    const next: number[] = [];
    for (const f of queue) {
      for (let k = 0; k < grid.neighborCount[f]; k++) {
        const m = grid.neighbors[f * 6 + k];
        if (!hops.has(m)) {
          hops.set(m, d);
          next.push(m);
        }
      }
    }
    queue = next;
  }
  const out: [number, number][] = [];
  for (const [f, d] of hops) out.push([f, Math.floor(((width - d) * 100) / Math.max(1, width))]);
  return out;
}

/**
 * Grows a blob of `size` cells from `start`: each step picks one frontier cell (a neighbor of the blob), weighted
 * roundness ^ (how many blob cells touch it). In grid order, so every browser agrees.
 */
export function worldBodyCaves_grow(grid: HexGrid, rng: WorldBodyRng, start: number, size: number, roundness: number): number[] {
  const selected = new Set<number>([start]);
  const cells = [start];
  const frontier: number[] = [];
  const worldBodyCaves_add = (c: number) => {
    for (let k = 0; k < grid.neighborCount[c]; k++) {
      const m = grid.neighbors[c * 6 + k];
      if (!selected.has(m) && !frontier.includes(m)) frontier.push(m);
    }
  };
  worldBodyCaves_add(start);
  const base = Math.max(1, roundness);
  while (cells.length < size && frontier.length > 0) {
    const weights = frontier.map((c) => {
      let touching = 0;
      for (let k = 0; k < grid.neighborCount[c]; k++) if (selected.has(grid.neighbors[c * 6 + k])) touching++;
      return base ** touching;
    });
    let roll = rng.below(weights.reduce((a, b) => a + b, 0));
    let i = 0;
    while (roll >= weights[i]) roll -= weights[i++];
    const c = frontier[i];
    frontier.splice(i, 1);
    selected.add(c);
    cells.push(c);
    worldBodyCaves_add(c);
  }
  return cells;
}
