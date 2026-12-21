// @file The open room in a cave as it is drawn, for the camera: floor and ceiling at any point, on the meshes' own triangles
// (renderCells knows whole cells only, and the rock between two cells' centers can stand in front of the camera).
import * as THREE from 'three';
import { renderCave_KIND } from './renderCave';
import { renderCells_at } from './renderCells';
import type { RenderTerrainInput } from './renderTerrain';
import { renderTerrain_cellDirection } from './renderTerrain';

/** The camera keeps this far from the rock (world units): over floors, under ceilings, and to its sides. */
const MARGIN = 0.22;
const SIDE = 0.14;
/** Step when looking for rock between the astronaut and the camera (world units). */
const STEP = 0.1;

interface RenderCaveRoomWorld {
  kind: Uint8Array;
  directions: Float32Array;
  floor: Float32Array;
  ceiling: Float32Array;
  /** Per cell: the cave triangles (3 cell ids each) touching it. */
  around: Map<number, number[]>;
}

let world: RenderCaveRoomWorld | null = null;
/** How far out the camera may stand now (0..1 of the way from the astronaut): in at once, out slowly. */
let reach = 1;
const probe = new THREE.Vector3();
const local = new THREE.Vector3();
const sideways = new THREE.Vector3();
const inverse = new THREE.Matrix3();

/** A new planet. */
export function renderCaveRoom_setWorld(input: RenderTerrainInput): void {
  world = null;
  reach = 1;
  const cave = input.cave;
  if (!cave) return;
  const n = cave.kind.length;
  const made: RenderCaveRoomWorld = { kind: cave.kind, directions: new Float32Array(n * 3), floor: new Float32Array(n), ceiling: new Float32Array(n), around: new Map() };
  for (let c = 0; c < n; c++) {
    if (cave.kind[c] === renderCave_KIND.rock) continue;
    renderTerrain_cellDirection(input, c).toArray(made.directions, c * 3);
    made.floor[c] = input.radius + cave.floor[c] * input.zUnitSize;
    made.ceiling[c] = input.radius + cave.ceiling[c] * input.zUnitSize;
  }
  for (let t = 0; t < input.triangles.length; t += 3) {
    const corners = [input.triangles[t], input.triangles[t + 1], input.triangles[t + 2]];
    if (corners.some((c) => cave.kind[c] === renderCave_KIND.rock)) continue;
    for (const c of corners) {
      const list = made.around.get(c);
      if (list) list.push(...corners);
      else made.around.set(c, corners.slice());
    }
  }
  world = made;
}

/** True when a point (planet frame) is in the open room of a cave, `margin` from its floor and ceiling. */
function renderCaveRoom_open(point: THREE.Vector3, margin: number): boolean {
  if (!world) return true;
  const list = world.around.get(renderCells_at(point));
  if (!list) return false;
  const r = point.length();
  const { directions: d, kind } = world;
  for (let t = 0; t < list.length; t += 3) {
    const a = list[t], b = list[t + 1], c = list[t + 2];
    // The point's direction as a sum of the corners' directions: all shares positive = this triangle is under it.
    inverse.set(d[a * 3], d[b * 3], d[c * 3], d[a * 3 + 1], d[b * 3 + 1], d[c * 3 + 1], d[a * 3 + 2], d[b * 3 + 2], d[c * 3 + 2]).invert();
    const share = local.copy(point).divideScalar(r).applyMatrix3(inverse);
    if (share.x < -1e-4 || share.y < -1e-4 || share.z < -1e-4) continue;
    const renderCaveRoom_height = (radii: Float32Array) => 1 / (share.x / radii[a] + share.y / radii[b] + share.z / radii[c]);
    if (r < renderCaveRoom_height(world.floor) + margin) return false;
    const K = renderCave_KIND;
    if (kind[a] === K.hole || kind[b] === K.hole || kind[c] === K.hole) return true; // open to the sky
    if (kind[a] !== K.open && kind[b] !== K.open && kind[c] !== K.open) return false; // floor and ceiling meet
    return r < renderCaveRoom_height(world.ceiling) - margin;
  }
  return false;
}

/**
 * Pulls the camera's spot in along the line from the astronaut's `head` until it stands clear of the rock (scene
 * space; `frame` = the planet's frame). Eases back out at `outRate` (per s).
 */
export function renderCaveRoom_keep(head: THREE.Vector3, spot: THREE.Vector3, frame: THREE.Object3D, outRate: number, dt: number): void {
  if (!world) return;
  const length = head.distanceTo(spot);
  if (length < STEP) return;
  sideways.subVectors(spot, head).cross(head).setLength(SIDE);
  let free = 0;
  for (let d = STEP; d < length + STEP; d += STEP) {
    const at = Math.min(1, d / length);
    let clear = true;
    for (const side of [0, 1, -1]) {
      probe.lerpVectors(head, spot, at).addScaledVector(sideways, side);
      if (!renderCaveRoom_open(frame.worldToLocal(probe), side === 0 ? MARGIN : 0)) clear = false;
    }
    if (!clear) break;
    free = at;
  }
  reach = free < reach ? free : reach + (free - reach) * (1 - Math.exp(-outRate * dt));
  spot.lerpVectors(head, spot, reach);
}

/** Out of the caves: the next one starts with the camera all the way out. */
export function renderCaveRoom_leave(): void {
  reach = 1;
}
