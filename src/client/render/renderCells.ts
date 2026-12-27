// @file The drawn planet's cells for the camera: which cell lies under a point, and how high its top reaches.
//
// A cell's top is its ground, or the top of the tallest thing lying in it or reaching over it (a wide thing such as
// the ship or a tree counts in every cell its footprint covers). Astronauts do not count: they move about. The camera
// (renderCamera) rides on the ground alone (renderCells_ground, renderCells_groundBlocks); tops are for lightning.
// In a cave (renderCells_setLayer(0)) a cell's top is the cave floor, its ceiling the cave's, and rock blocks the view.
import * as THREE from 'three';
import { renderCave_KIND } from './renderCave';
import { renderIce_frozen } from './renderIce';
import type { RenderShapesLook } from './renderShapes';
import { renderKinds_size } from './renderKinds';
import { renderShapes_build } from './renderShapes';
import type { RenderTerrainInput } from './renderTerrain';
import { renderTerrain_cellDirection } from './renderTerrain';

/** A drawn thing, as much as the cells need (renderThings' list). */
export interface RenderCellsThing {
  typeKey: string;
  /** A ship on its way down: in the air. */
  firing?: boolean;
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
const surfacePoint = new THREE.Vector3();
/** The caves: what lies under each cell (renderCave_KIND), floor and ceiling radii; empty when none. */
let caveKind: Uint8Array = new Uint8Array(0);
let caveFloor = new Float32Array(0);
let caveCeiling = new Float32Array(0);
/** The layer the camera's astronaut is on: 1 the surface, 0 a cave. */
let layer = 1;
/** Height and footprint (farthest reach sideways) of each type's shape, measured once per set of looks. */
const typeSizes = new Map<string, { height: number; footprint: number }>();
let looks = new Map<string, RenderShapesLook>();
/** The last list seen and what its lying things were (type, cell, height): tops are worked out again only when it changes. */
let lastList: readonly RenderCellsThing[] | null = null;
let lastKey = '';
/** The season the ground's ice was last worked out for. */
let season = NaN;

/** A new planet (and its species' looks): cell directions, ground heights and the lookup grid. */
export function renderCells_setWorld(input: RenderTerrainInput, shapeLooks: Map<string, RenderShapesLook>): void {
  world = input;
  if (looks !== shapeLooks) typeSizes.clear(); // the same run: the same shapes
  looks = shapeLooks;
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
  const cave = input.cave;
  caveKind = cave ? cave.kind : new Uint8Array(0);
  caveFloor = new Float32Array(cave ? count : 0);
  caveCeiling = new Float32Array(cave ? count : 0);
  if (cave) {
    for (let c = 0; c < count; c++) {
      caveFloor[c] = input.radius + cave.floor[c] * input.zUnitSize;
      caveCeiling[c] = input.radius + cave.ceiling[c] * input.zUnitSize;
    }
  }
  layer = 1;
  season = NaN;
  tops = ground.slice();
}

/** Which layer the camera follows on (0 = in a cave): cell tops, ceilings and blocking change with it. */
export function renderCells_setLayer(next: number): void {
  const cave = next === 0 && caveKind.length > 0 ? 0 : 1;
  if (cave === layer) return;
  layer = cave;
  lastKey = '';
  lastList = null;
}

/** True when a point (planet frame) lies over or in a cave. */
export function renderCells_caveUnder(point: THREE.Vector3): boolean {
  return caveKind.length > 0 && (caveKind[renderCells_at(point)] ?? renderCave_KIND.rock) !== renderCave_KIND.rock;
}

/** True while the camera follows in a cave (renderCells_setLayer with 0). */
export function renderCells_inCaveLayer(): boolean {
  return layer === 0;
}

/** The ground heights in use (the surface's or, in a cave, its floor's): another list whenever renderCells_ground may answer otherwise for the same point. */
export function renderCells_floors(): Float32Array {
  return layer === 0 ? caveFloor : ground;
}

/** Each frame: the drawn things. When the things lying in the world changed, works out every cell's top again. */
export function renderCells_setThings(things: readonly RenderCellsThing[]): void {
  if (!world) return;
  renderCells_freeze(world);
  if (things === lastList) return;
  lastList = things;
  const lying = things.filter((t) => t.holder === 0 && !t.spaceSystem && !t.firing && t.typeKey !== 'astronaut' && !(t.maxHealth > 0 && t.health === 0) && (t.layer === 0) === (layer === 0));
  const key = `${layer}:` + lying.map((t) => `${t.typeKey}@${t.cell},${t.z}`).join(';');
  if (key === lastKey) return;
  lastKey = key;
  tops.set(layer === 0 ? caveFloor : ground);
  const center = new THREE.Vector3();
  for (const thing of lying) {
    const size = renderCells_typeSize(thing.typeKey);
    const top = world.radius + thing.z * world.zUnitSize + size.height;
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

/** The season moved: where the sea is frozen its ice is the ground. */
function renderCells_freeze(input: RenderTerrainInput): void {
  const { ice } = input;
  if (!ice || ice.season.value === season) return;
  season = ice.season.value;
  for (let c = 0; c < ground.length; c++) {
    if (!ice.moving[c]) continue;
    const now = input.radius + (renderIce_frozen(ice, c) ? ice.top : input.ground[c]) * input.zUnitSize;
    if (Math.abs(ground[c] - now) < 1e-4) continue;
    ground[c] = now;
    lastKey = '';
    lastList = null;
  }
}

/** A type's shape measured once: top above its base and farthest reach sideways (world units). */
export function renderCells_typeSize(typeKey: string): { height: number; footprint: number } {
  let size = renderKinds_size(typeKey) ?? typeSizes.get(typeKey);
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

/** Top of cell `cell`: distance from the planet's center (0 for no cell; in a cave, -Infinity for rock). */
export function renderCells_top(cell: number): number {
  if (cell < 0 || cell >= tops.length) return 0;
  if (layer === 0 && !renderCells_inCave(cell)) return -Infinity;
  return tops[cell];
}

/** The ceiling over cell `cell` (distance from the center): a cave's when the camera is in one, else Infinity. */
export function renderCells_ceiling(cell: number): number {
  if (layer !== 0 || cell < 0 || cell >= caveKind.length || caveKind[cell] !== renderCave_KIND.open) return Infinity;
  return caveCeiling[cell];
}

/**
 * The ground alone (no things) under a point, as one smooth surface through the cells around it: distance from the
 * planet's center, or null with no ground near (rock, in a cave). Moving the point moves it without steps.
 */
export function renderCells_ground(point: THREE.Vector3): number | null {
  if (!world) return null;
  const heights = layer === 0 ? caveFloor : ground;
  surfacePoint.copy(point).setLength(world.radius);
  let sum = 0;
  let total = 0;
  renderCells_near(surfacePoint, BUCKET, (c, distance2) => {
    if (layer === 0 && !renderCells_inCave(c)) return;
    const share = 1 - distance2 / (BUCKET * BUCKET);
    sum += share * share * heights[c];
    total += share * share;
  });
  return total > 1e-6 ? sum / total : null;
}

/** True when the ground at `cell` hides a line of sight passing over it at `height` (± slack): a cliff, or a cave's floor, ceiling and rock. */
export function renderCells_groundBlocks(cell: number, height: number, slack: number): boolean {
  if (cell < 0) return false;
  if (layer === 0 && !renderCells_inCave(cell)) return true;
  return (layer === 0 ? caveFloor : ground)[cell] > height + slack || renderCells_ceiling(cell) < height - slack;
}

/** Open cave or a hole (the camera may be there when in a cave). */
function renderCells_inCave(cell: number): boolean {
  const kind = caveKind[cell];
  return kind === renderCave_KIND.open || kind === renderCave_KIND.hole;
}

/** Calls `visit` for each cell within `reach` (world units, along the surface roughly) of `center`. */
function renderCells_near(center: THREE.Vector3, reach: number, visit: (cell: number, distance2: number) => void): void {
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
          const distance2 = dx * dx + dy * dy + dz * dz;
          if (distance2 <= reach2) visit(c, distance2);
        }
      }
    }
  }
}

function renderCells_key(x: number, y: number, z: number): string {
  return `${Math.floor(x / BUCKET)},${Math.floor(y / BUCKET)},${Math.floor(z / BUCKET)}`;
}
