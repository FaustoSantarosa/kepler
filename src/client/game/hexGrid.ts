// @file The hex grid on an icosphere: cells (one per vertex), neighbor tables, 24-step directions and hops. Integer tables only.
//
// Built once per subdivision n from the icosahedron. Topology (neighbors, their counter-clockwise order) comes from
// the triangles' winding, so it is exact. Positions are computed with + - * / sqrt only (IEEE-exact in every browser)
// and then stored as integers (fixed point, HEXGRID_SCALE = 1.0), so game rules never touch floats.
// 12 cells are pentagons (5 neighbors); every rule must accept neighborCount 5.

/** Fixed-point scale of `positions`: a unit vector is stored as round(v * 65536). */
export const hexGrid_SCALE = 65536;
/** Directions are counted in 24 steps per full turn (15° each). Positive = counter-clockwise seen from outside (= left). */
export const hexGrid_STEPS = 24;

export interface HexGrid {
  subdivision: number;
  cellCount: number;
  /** cellCount * 3 integers: unit position * hexGrid_SCALE. */
  positions: Int32Array;
  /** cellCount * 6: neighbor ids in counter-clockwise order, -1 after the last (pentagons). */
  neighbors: Int32Array;
  neighborCount: Uint8Array;
  /** Triangles for drawing: 3 cell ids each, counter-clockwise seen from outside. */
  triangles: Uint32Array;
}

const gridCache = new Map<number, HexGrid>();

export function hexGrid_get(subdivision: number): HexGrid {
  let grid = gridCache.get(subdivision);
  if (!grid) {
    grid = hexGrid_build(subdivision);
    gridCache.set(subdivision, grid);
  }
  return grid;
}

/** Direction (in 24 steps, relative to the cell's neighbor 0) of the cell's k-th neighbor. Hexagons: 0,4,8…; pentagons: 0,5,10,14,19. */
export function hexGrid_neighborAngle(grid: HexGrid, cell: number, k: number): number {
  const count = grid.neighborCount[cell];
  return Math.floor((k * hexGrid_STEPS * 2 + count) / (count * 2));
}

/** Which neighbor slot k of `cell` is `other`, or -1. */
export function hexGrid_slotOf(grid: HexGrid, cell: number, other: number): number {
  for (let k = 0; k < grid.neighborCount[cell]; k++) if (grid.neighbors[cell * 6 + k] === other) return k;
  return -1;
}

/**
 * The neighbor slot closest to direction `dir`. When `dir` lies exactly between two slots, `parity` (0/1) picks one,
 * so alternating parity walks a straight zig-zag.
 */
export function hexGrid_closestSlot(grid: HexGrid, cell: number, dir: number, parity: number): number {
  let best = 0;
  let bestDistance = 99;
  for (let k = 0; k < grid.neighborCount[cell]; k++) {
    const d = hexGrid_angleDistance(hexGrid_neighborAngle(grid, cell, k), dir);
    if (d < bestDistance || (d === bestDistance && parity === 1)) {
      best = k;
      bestDistance = d;
    }
  }
  return best;
}

/** Facing after hopping from `cell` through slot k: keeps the same angle to the walking line, in the new cell's frame. */
export function hexGrid_carryFacing(grid: HexGrid, cell: number, k: number, facing: number): number {
  const next = grid.neighbors[cell * 6 + k];
  const back = hexGrid_slotOf(grid, next, cell);
  const outAngle = hexGrid_neighborAngle(grid, cell, k);
  const backAngle = hexGrid_neighborAngle(grid, next, back);
  return hexGrid_wrap(backAngle + hexGrid_STEPS / 2 + facing - outAngle);
}

export function hexGrid_wrap(dir: number): number {
  return ((dir % hexGrid_STEPS) + hexGrid_STEPS) % hexGrid_STEPS;
}

export function hexGrid_angleDistance(a: number, b: number): number {
  const d = hexGrid_wrap(a - b);
  return Math.min(d, hexGrid_STEPS - d);
}

/** Integer squared distance between two cells' positions (in hexGrid_SCALE units, divided by 2^16 to stay small). */
export function hexGrid_distance2(grid: HexGrid, a: number, b: number): number {
  const p = grid.positions;
  const dx = p[a * 3] - p[b * 3];
  const dy = p[a * 3 + 1] - p[b * 3 + 1];
  const dz = p[a * 3 + 2] - p[b * 3 + 2];
  return Math.floor((dx * dx + dy * dy + dz * dz) / 65536);
}

/** Cells within `rings` hops of `cell` (breadth-first, cell itself first). */
export function hexGrid_ring(grid: HexGrid, cell: number, rings: number): number[] {
  const seen = new Set<number>([cell]);
  let frontier = [cell];
  for (let r = 0; r < rings; r++) {
    const next: number[] = [];
    for (const c of frontier) {
      for (let k = 0; k < grid.neighborCount[c]; k++) {
        const n = grid.neighbors[c * 6 + k];
        if (!seen.has(n)) {
          seen.add(n);
          next.push(n);
        }
      }
    }
    frontier = next;
  }
  return [...seen];
}

/** The cell whose position is closest to an integer direction (any length). Linear search: for setup only. */
export function hexGrid_nearestCell(grid: HexGrid, x: number, y: number, z: number): number {
  let best = 0;
  let bestDot = -Infinity;
  const p = grid.positions;
  for (let c = 0; c < grid.cellCount; c++) {
    const dot = p[c * 3] * x + p[c * 3 + 1] * y + p[c * 3 + 2] * z;
    if (dot > bestDot) {
      bestDot = dot;
      best = c;
    }
  }
  return best;
}

function hexGrid_build(n: number): HexGrid {
  const phi = (1 + Math.sqrt(5)) / 2;
  const base: number[][] = [
    [-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0],
    [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi],
    [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1],
  ];
  const faces = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];
  const idByKey = new Map<string, number>();
  const points: number[] = [];
  const triangles: number[] = [];

  // A point is (wa*A + wb*B + wc*C)/n; its key lists nonzero (vertex, weight) pairs sorted by vertex, so shared edges match.
  const hexGrid_pointId = (pairs: [number, number][]): number => {
    const used = pairs.filter((pair) => pair[1] > 0).sort((a, b) => a[0] - b[0]);
    const key = used.map((pair) => `${pair[0]}:${pair[1]}`).join(',');
    let id = idByKey.get(key);
    if (id === undefined) {
      id = idByKey.size;
      idByKey.set(key, id);
      let x = 0, y = 0, z = 0;
      for (const [v, w] of used) {
        x += base[v][0] * w;
        y += base[v][1] * w;
        z += base[v][2] * w;
      }
      const length = Math.sqrt(x * x + y * y + z * z);
      points.push(Math.round((x / length) * hexGrid_SCALE), Math.round((y / length) * hexGrid_SCALE), Math.round((z / length) * hexGrid_SCALE));
    }
    return id;
  };

  for (const [a, b, c] of faces) {
    const hexGrid_at = (i: number, j: number) => hexGrid_pointId([[a, n - i - j], [b, i], [c, j]]);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n - i; j++) {
        triangles.push(hexGrid_at(i, j), hexGrid_at(i + 1, j), hexGrid_at(i, j + 1));
        if (i + j < n - 1) triangles.push(hexGrid_at(i + 1, j), hexGrid_at(i + 1, j + 1), hexGrid_at(i, j + 1));
      }
    }
  }

  const cellCount = idByKey.size;
  const positions = Int32Array.from(points);
  hexGrid_fixWinding(positions, triangles);
  const { neighbors, neighborCount } = hexGrid_buildNeighbors(cellCount, triangles);
  return { subdivision: n, cellCount, positions, neighbors, neighborCount, triangles: Uint32Array.from(triangles) };
}

/** Makes every triangle counter-clockwise seen from outside (integer cross/dot test). */
function hexGrid_fixWinding(p: Int32Array, triangles: number[]): void {
  for (let t = 0; t < triangles.length; t += 3) {
    const a = triangles[t] * 3, b = triangles[t + 1] * 3, c = triangles[t + 2] * 3;
    const ux = (p[b] - p[a]) / 256, uy = (p[b + 1] - p[a + 1]) / 256, uz = (p[b + 2] - p[a + 2]) / 256;
    const vx = (p[c] - p[a]) / 256, vy = (p[c + 1] - p[a + 1]) / 256, vz = (p[c + 2] - p[a + 2]) / 256;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * p[a] + ny * p[a + 1] + nz * p[a + 2] < 0) {
      const swap = triangles[t + 1];
      triangles[t + 1] = triangles[t + 2];
      triangles[t + 2] = swap;
    }
  }
}

/** For each cell, chains its triangles (v, x, y) — "after x comes y" — into a counter-clockwise ring, starting at the lowest id. */
function hexGrid_buildNeighbors(cellCount: number, triangles: number[]): { neighbors: Int32Array; neighborCount: Uint8Array } {
  const nextOf: Map<number, number>[] = Array.from({ length: cellCount }, () => new Map());
  for (let t = 0; t < triangles.length; t += 3) {
    for (let r = 0; r < 3; r++) {
      const v = triangles[t + r], x = triangles[t + ((r + 1) % 3)], y = triangles[t + ((r + 2) % 3)];
      nextOf[v].set(x, y);
    }
  }
  const neighbors = new Int32Array(cellCount * 6).fill(-1);
  const neighborCount = new Uint8Array(cellCount);
  for (let v = 0; v < cellCount; v++) {
    const ring = nextOf[v];
    let current = Math.min(...ring.keys());
    for (let k = 0; k < ring.size; k++) {
      neighbors[v * 6 + k] = current;
      current = ring.get(current) ?? -1;
    }
    neighborCount[v] = ring.size;
  }
  return { neighbors, neighborCount };
}
