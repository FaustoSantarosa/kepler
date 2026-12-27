// @file Where each cell goes on the HUD map: at its true distance and direction from the player, over the round body, so
// the map has no gaps and shows every cell once. Drawing only: floats are fine here.
//
// Nothing is unfolded or cut. The room a flat map of a ball is missing is shared by all cells, a little more the farther
// from the player; no two cells come closer than one step (1). Pentagons are cells with five sides. Decision 0054.
import type { HexGrid } from './hexGrid';
import { hexGrid_SCALE } from './hexGrid';

type Vector = [number, number, number];

/** The player's cell as the map's middle: straight out of the body, and the way to the cell's neighbor 0 (facing 0), at 90 degrees. */
export interface GameViewMapEvenEye {
  out: Vector;
  ahead: Vector;
}

export interface GameViewMapEvenCell {
  cell: number;
  /** Steps from the player; x toward the player's neighbor 0, y counter-clockwise from it. */
  x: number;
  y: number;
  /** Radians, counter-clockwise from x: the way to the cell's own neighbor 0, fitted to all its neighbors. */
  turn: number;
  /** 6, or 5 (pentagon). */
  sides: number;
}

/** Angle between two neighboring pentagons, seen from the body's center. */
const EDGE = Math.acos(1 / Math.sqrt(5));
/** Numbers per cell in a spread: direction, then its two flat axes. */
const SPREAD = 9;

const spreads = new WeakMap<HexGrid, Float32Array>();
let last: { grid: HexGrid | null; center: number; reach: number; cells: GameViewMapEvenCell[] } = { grid: null, center: -1, reach: 0, cells: [] };

/**
 * Each cell's direction spread evenly, for the map only (the grid's own are up to 26 % farther apart in the middle of an
 * icosahedron face than by the pentagons), and its flat axes: u toward its neighbor 0 and v a quarter turn on.
 * About 10 to 20 ms, once per body size: the loading screen asks for it first.
 */
export function gameViewMapEven_spread(grid: HexGrid): Float32Array {
  const kept = spreads.get(grid);
  if (kept) return kept;
  const out = new Float32Array(grid.cellCount * SPREAD);
  const corners: Vector[] = [];
  for (let c = 0; c < grid.cellCount; c++) if (grid.neighborCount[c] === 5) corners.push(gameViewMapEven_direction(grid, c));
  const at: Vector[] = [];
  for (let c = 0; c < grid.cellCount; c++) at.push(gameViewMapEven_even(gameViewMapEven_direction(grid, c), corners, grid.subdivision));
  for (let c = 0; c < grid.cellCount; c++) {
    const p = at[c];
    const count = grid.neighborCount[c];
    const a = gameViewMapEven_flat(at[grid.neighbors[c * 6]], p);
    const b = gameViewMapEven_cross(p, a);
    let x = 0;
    let y = 0;
    for (let k = 0; k < count; k++) {
      const to = at[grid.neighbors[c * 6 + k]];
      const angle = Math.atan2(gameViewMapEven_dot(to, b), gameViewMapEven_dot(to, a)) - (k * 2 * Math.PI) / count;
      x += Math.cos(angle);
      y += Math.sin(angle);
    }
    const length = Math.hypot(x, y);
    for (let i = 0; i < 3; i++) {
      out[c * SPREAD + i] = p[i];
      out[c * SPREAD + 3 + i] = (a[i] * x + b[i] * y) / length;
      out[c * SPREAD + 6 + i] = (b[i] * x - a[i] * y) / length;
    }
  }
  spreads.set(grid, out);
  return out;
}

export function gameViewMapEven_eye(grid: HexGrid, center: number): GameViewMapEvenEye {
  const s = gameViewMapEven_spread(grid);
  const o = center * SPREAD;
  const out: Vector = [s[o], s[o + 1], s[o + 2]];
  // Measured between the real places (what the camera sees), then laid flat at the even one: mixing both turns the map.
  const ahead = gameViewMapEven_flat(gameViewMapEven_direction(grid, grid.neighbors[center * 6]), gameViewMapEven_direction(grid, center));
  return { out, ahead: gameViewMapEven_flat(ahead, out) };
}

/** Way from the player toward a direction of the body (radians, counter-clockwise from the player's neighbor 0). */
export function gameViewMapEven_angle(eye: GameViewMapEvenEye, toward: Vector): number {
  return Math.atan2(gameViewMapEven_dot(toward, gameViewMapEven_cross(eye.out, eye.ahead)), gameViewMapEven_dot(toward, eye.ahead));
}

/** A cell's direction on the map (gameViewMapEven_angle). */
export function gameViewMapEven_toCell(grid: HexGrid, cell: number): Vector {
  const s = gameViewMapEven_spread(grid);
  return [s[cell * SPREAD], s[cell * SPREAD + 1], s[cell * SPREAD + 2]];
}

/** The cells up to `reach` steps from the player's, nearest first (theirs is the first one). The last answer is kept: do not change it. */
export function gameViewMapEven_lay(grid: HexGrid, center: number, reach: number): readonly GameViewMapEvenCell[] {
  if (last.grid === grid && last.center === center && last.reach === reach) return last.cells;
  const s = gameViewMapEven_spread(grid);
  const { out: c, ahead: e } = gameViewMapEven_eye(grid, center);
  const f = gameViewMapEven_cross(c, e);
  const steps = grid.subdivision / EDGE;
  const lowest = reach / steps >= Math.PI ? -Infinity : Math.cos(reach / steps); // the whole body: rounding may not lose the far cell
  const cells: (GameViewMapEvenCell & { far: number })[] = [];
  for (let cell = 0, o = 0; cell < grid.cellCount; cell++, o += SPREAD) {
    const z = s[o] * c[0] + s[o + 1] * c[1] + s[o + 2] * c[2];
    if (cell !== center && z < lowest) continue;
    const x = s[o] * e[0] + s[o + 1] * e[1] + s[o + 2] * e[2];
    const y = s[o] * f[0] + s[o + 1] * f[1] + s[o + 2] * f[2];
    const side = Math.hypot(x, y);
    const sides = grid.neighborCount[cell];
    const u: Vector = [s[o + 3], s[o + 4], s[o + 5]];
    if (cell === center) {
      cells.push({ cell, x: 0, y: 0, turn: Math.atan2(gameViewMapEven_dot(u, f), gameViewMapEven_dot(u, e)), sides, far: 0 });
      continue;
    }
    const far = Math.atan2(side, z) * steps;
    // The cell exactly opposite the player is in every direction at once: it goes ahead.
    const cos = side > 1e-6 ? x / side : 1;
    const sin = side > 1e-6 ? y / side : 0;
    // Its axes against the way out from the player, which on the map points along (cos, sin).
    const a = -gameViewMapEven_dot(u, c);
    const b = -(s[o + 6] * c[0] + s[o + 7] * c[1] + s[o + 8] * c[2]);
    cells.push({ cell, x: cos * far, y: sin * far, turn: Math.atan2(sin, cos) - Math.atan2(b, a), sides, far });
  }
  cells.sort((a, b) => a.far - b.far);
  last = { grid, center, reach, cells };
  return cells;
}

/** A cell's direction with equal steps along its icosahedron face (corners: the 12 pentagons) turned into equal angles. */
function gameViewMapEven_even(p: Vector, corners: Vector[], n: number): Vector {
  const [a, b, c] = [...corners].sort((u, v) => gameViewMapEven_dot(v, p) - gameViewMapEven_dot(u, p));
  // p is a mix of the face's three corners; the shares are whole n-ths.
  const shares = [gameViewMapEven_cross(b, c), gameViewMapEven_cross(c, a), gameViewMapEven_cross(a, b)].map((side) => gameViewMapEven_dot(side, p));
  const sum = shares[0] + shares[1] + shares[2];
  const [i, j, k] = shares.map((share) => Math.sin((Math.round((share / sum) * n) / n) * EDGE));
  return gameViewMapEven_unit([a[0] * i + b[0] * j + c[0] * k, a[1] * i + b[1] * j + c[1] * k, a[2] * i + b[2] * j + c[2] * k]);
}

function gameViewMapEven_direction(grid: HexGrid, cell: number): Vector {
  const p = grid.positions;
  return gameViewMapEven_unit([p[cell * 3] / hexGrid_SCALE, p[cell * 3 + 1] / hexGrid_SCALE, p[cell * 3 + 2] / hexGrid_SCALE]);
}

/** The way toward `to`, flat on the ground at `p`. */
function gameViewMapEven_flat(to: Vector, p: Vector): Vector {
  const d = gameViewMapEven_dot(to, p);
  return gameViewMapEven_unit([to[0] - d * p[0], to[1] - d * p[1], to[2] - d * p[2]]);
}

function gameViewMapEven_unit(v: Vector): Vector {
  const length = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
}

function gameViewMapEven_dot(a: Vector, b: Vector): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function gameViewMapEven_cross(a: Vector, b: Vector): Vector {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
