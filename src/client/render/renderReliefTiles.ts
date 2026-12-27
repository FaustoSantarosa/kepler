// @file The ground relief's seven little hexagons of every cell, as numbers: which heights, and who borders whom.
//
// The game draws one vertex per cell and the triangles between them. A cell's hexagon is made of 7 equal small ones: one
// on the cell, six on its corners. A corner is the middle of a triangle and is shared by the 3 cells round it, so every
// triangle holds one whole corner tile and a sixth of each of its 3 cells' middle tiles. With the triangle's barycentric numbers (a, b, c) the borders are straight: middle tile of cell A where a > 2/3, else corner tile.
import * as THREE from 'three';

export interface RenderReliefTiles {
  /** Cell ids, 3 per triangle. */
  triangles: ArrayLike<number>;
  /** Height -1..1 of each cell's middle tile, and of each triangle's corner tile. */
  cell: Float32Array;
  corner: Float32Array;
  /** Per triangle, 3: height of the corner tile past the edge facing corner A, B, C (0 at the mesh's rim). */
  beyond: Float32Array;
  /** 1 where that edge is the mesh's rim (nothing past it): what is modelled must end exactly there. */
  rim: Uint8Array;
}

/** A steady random number -1..1 for an integer. */
function renderReliefTiles_hash(n: number, salt: number): number {
  let h = Math.imul(n + 1, 0x9e3779b1) ^ salt;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (((h ^ (h >>> 16)) >>> 0) / 0xffffffff) * 2 - 1;
}

/** Tile heights of a mesh built by the game (indexed, one vertex per cell). Its rims (holes) stay at the game's height, so no gap opens there. `evenCorners`: all corner tiles at one height, only the cells' middle tiles differ. */
export function renderReliefTiles_build(geometry: THREE.BufferGeometry, evenCorners: boolean): RenderReliefTiles {
  const triangles = (geometry.index as THREE.BufferAttribute).array;
  const cells = geometry.getAttribute('position').count;
  const count = triangles.length / 3;
  const cell = new Float32Array(cells);
  const corner = new Float32Array(count);
  for (let c = 0; c < cells; c++) cell[c] = renderReliefTiles_hash(c, 0x51ab);
  if (!evenCorners) for (let t = 0; t < count; t++) {
    // From its cells, not its place in the list: cutting holes must not change the other tiles.
    const [a, b, c] = [triangles[t * 3], triangles[t * 3 + 1], triangles[t * 3 + 2]].sort((x, y) => x - y);
    corner[t] = renderReliefTiles_hash(Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791), 0x7f3d);
  }
  const edges = new Map<number, number>();
  const facing = new Int32Array(count * 3).fill(-1);
  for (let i = 0; i < count * 3; i++) {
    const t = Math.floor(i / 3);
    const [p, q] = [triangles[t * 3 + ((i + 1) % 3)], triangles[t * 3 + ((i + 2) % 3)]];
    const key = Math.min(p, q) * cells + Math.max(p, q);
    const other = edges.get(key);
    if (other === undefined) edges.set(key, i);
    else {
      facing[i] = Math.floor(other / 3);
      facing[other] = t;
      edges.delete(key);
    }
  }
  for (const i of edges.values()) { // edges with one triangle only: the rim
    const t = Math.floor(i / 3);
    cell[triangles[t * 3 + ((i + 1) % 3)]] = cell[triangles[t * 3 + ((i + 2) % 3)]] = 0;
  }
  const beyond = new Float32Array(count * 3);
  const rim = new Uint8Array(count * 3);
  for (let i = 0; i < beyond.length; i++) {
    rim[i] = facing[i] < 0 ? 1 : 0;
    beyond[i] = rim[i] ? 0 : corner[facing[i]];
  }
  return { triangles, cell, corner, beyond, rim };
}
