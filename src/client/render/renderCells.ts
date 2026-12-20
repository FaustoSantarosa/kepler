// @file The drawn planet's cells for the camera: which cell lies under a point, and how high its top reaches.
//
// A cell's top is its ground, or the top of the tallest thing lying in it or reaching over it (a wide thing such as
// the ship or a tree counts in every cell its footprint covers). Astronauts do not count: they move about. The camera
// (renderCamera) stands on top of the cell it is in, so it never goes into the ground or a thing.
import * as THREE from 'three';
import { config_Z_UNITS_PER_LAYER } from '../../shared/config';
import type { RenderShapesLook } from './renderShapes';
import { renderShapes_build } from './renderShapes';
import type { RenderTerrainInput } from './renderTerrain';
import { renderTerrain_cellDirection } from './renderTerrain';

/** A drawn thing, as much as the cells need (renderThings' list). */
export interface RenderCellsThing {
  typeKey: string;
  cell: number;
  layer: number;
  z: number;
  holder: number;
  health: number;
  maxHealth: number;
  /** Flying (the ship in space): not on the ground. */
  spaceSystem?: [number, number, number] | null;
}

/** Bucket size of the lookup grid (world units, about two cells). */
const BUCKET = 1.2;

let world: RenderTerrainInput | null = null;
/** Unit direction of each cell's center. */
let directions = new Float32Array(0);
/** Ground of each cell: distance from the planet's center. */
let ground = new Float32Array(0);
/** Top of each cell (ground, or the tallest thing over it). */
let tops = new Float32Array(0);
const buckets = new Map<string, number[]>();
/** Height and footprint (farthest reach sideways) of each type's shape, measured once per set of looks. */
const typeSizes = new Map<string, { height: number; footprint: number }>();
let looks = new Map<string, RenderShapesLook>();
/** The last list seen and what its lying things were (type, cell, height): tops are worked out again only when it changes. */
let lastList: readonly RenderCellsThing[] | null = null;
let lastKey = '';

/** A new planet (and its species' looks): cell directions, ground heights and the lookup grid. */
export function renderCells_setWorld(input: RenderTerrainInput, shapeLooks: Map<string, RenderShapesLook>): void {
  world = input;
  looks = shapeLooks;
  typeSizes.clear();
  lastList = null;
  lastKey = '';
  const count = input.ground.length;
  directions = new Float32Array(count * 3);
  ground = new Float32Array(count);
  buckets.clear();
  for (let c = 0; c < count; c++) {
    const d = renderTerrain_cellDirection(input, c);
    directions.set([d.x, d.y, d.z], c * 3);
    ground[c] = input.radius + input.ground[c] * input.zUnitSize;
    const key = renderCells_key(d.x * input.radius, d.y * input.radius, d.z * input.radius);
    let list = buckets.get(key);
    if (!list) buckets.set(key, (list = []));
    list.push(c);
  }
  tops = ground.slice();
}

/** Each frame: the drawn things. When the things lying in the world changed, works out every cell's top again. */
export function renderCells_setThings(things: readonly RenderCellsThing[]): void {
  if (!world || things === lastList) return;
  lastList = things;
  const lying = things.filter((t) => t.holder === 0 && !t.spaceSystem && t.typeKey !== 'astronaut' && !(t.maxHealth > 0 && t.health === 0));
  const key = lying.map((t) => `${t.typeKey}@${t.cell},${t.layer},${t.z}`).join(';');
  if (key === lastKey) return;
  lastKey = key;
  tops.set(ground);
  const center = new THREE.Vector3();
  for (const thing of lying) {
    const size = renderCells_typeSize(thing.typeKey);
    const top = world.radius + ((thing.layer - 1) * config_Z_UNITS_PER_LAYER + thing.z) * world.zUnitSize + size.height;
    if (size.footprint <= BUCKET * 0.25) {
      if (top > tops[thing.cell]) tops[thing.cell] = top;
      continue;
    }
    center.fromArray(directions, thing.cell * 3).multiplyScalar(world.radius);
    renderCells_near(center, size.footprint, (c) => {
      if (top > tops[c]) tops[c] = top;
    });
  }
}

/** A type's shape measured once: top above its base and farthest reach sideways (world units). */
function renderCells_typeSize(typeKey: string): { height: number; footprint: number } {
  let size = typeSizes.get(typeKey);
  if (size) return size;
  const shape = renderShapes_build(typeKey, looks.get(typeKey));
  shape.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(shape);
  size = box.isEmpty()
    ? { height: 0, footprint: 0 }
    : { height: Math.max(0, box.max.y), footprint: Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z, 0) };
  typeSizes.set(typeKey, size);
  return size;
}

/** The cell whose center is closest to `point` (any height), or -1 when no planet is shown. */
export function renderCells_at(point: THREE.Vector3): number {
  if (!world) return -1;
  const onSurface = point.clone().setLength(world.radius);
  let best = -1;
  let bestDot = -Infinity;
  const dir = point.clone().normalize();
  renderCells_near(onSurface, BUCKET, (c) => {
    const dot = directions[c * 3] * dir.x + directions[c * 3 + 1] * dir.y + directions[c * 3 + 2] * dir.z;
    if (dot > bestDot) { bestDot = dot; best = c; }
  });
  return best;
}

/** Top of cell `cell`: distance from the planet's center (0 for no cell). */
export function renderCells_top(cell: number): number {
  return cell >= 0 && cell < tops.length ? tops[cell] : 0;
}

/** Calls `visit` for each cell within `reach` (world units, along the surface roughly) of `center`. */
function renderCells_near(center: THREE.Vector3, reach: number, visit: (cell: number) => void): void {
  if (!world) return;
  const r = world.radius;
  const span = Math.ceil(reach / BUCKET);
  const bx = Math.floor(center.x / BUCKET);
  const by = Math.floor(center.y / BUCKET);
  const bz = Math.floor(center.z / BUCKET);
  const reach2 = reach * reach;
  for (let x = bx - span; x <= bx + span; x++) {
    for (let y = by - span; y <= by + span; y++) {
      for (let z = bz - span; z <= bz + span; z++) {
        const list = buckets.get(`${x},${y},${z}`);
        if (!list) continue;
        for (const c of list) {
          const dx = directions[c * 3] * r - center.x;
          const dy = directions[c * 3 + 1] * r - center.y;
          const dz = directions[c * 3 + 2] * r - center.z;
          if (dx * dx + dy * dy + dz * dz <= reach2) visit(c);
        }
      }
    }
  }
}

function renderCells_key(x: number, y: number, z: number): string {
  return `${Math.floor(x / BUCKET)},${Math.floor(y / BUCKET)},${Math.floor(z / BUCKET)}`;
}
