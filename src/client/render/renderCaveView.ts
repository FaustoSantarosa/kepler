// @file Caves for the viewer, called by renderWorld: which layer the camera keeps to, how much daylight reaches them, when the rock mask is drawn.
import * as THREE from 'three';
import type { RenderTerrainInput } from './renderTerrain';
import { renderCaveLight_openness, renderCaveLight_setWorld, renderCaveLight_viewer } from './renderCaveLight';
import { renderCaveMask_show } from './renderCaveMask';
import { renderCaveRoom_setWorld } from './renderCaveRoom';
import { renderCells_caveUnder, renderCells_setLayer } from './renderCells';

let inCave = false;
/** Daylight reaching the viewer: 1 outside … 0 deep in a cave (renderCaveLight). */
let open = 1;
const eye = new THREE.Vector3();

/** A new planet: its caves' shape for the camera and their daylight. */
export function renderCaveView_setWorld(world: RenderTerrainInput): void {
  renderCaveRoom_setWorld(world);
  renderCaveLight_setWorld(world.cave ? renderCaveLight_openness(world.triangles, world.cave.kind) : null);
}

/** Each frame, before the camera: in a cave it keeps under the ceiling (renderCells: tops, ceilings and rock of layer 0). */
export function renderCaveView_viewer(me: { layer: number; cell: number } | undefined, dt: number): void {
  inCave = me?.layer === 0;
  renderCells_setLayer(me?.layer ?? 1);
  open = renderCaveLight_viewer(me?.layer ?? 1, me?.cell ?? -1, dt);
}

export function renderCaveView_open(): number {
  return open;
}

/** Each frame, after the camera: the rock mask only in a cave or with one right under the camera. `planet`: its turning frame. */
export function renderCaveView_mask(onGround: boolean, planet: THREE.Object3D, camera: THREE.Vector3): void {
  renderCaveMask_show(onGround && (inCave || renderCells_caveUnder(planet.worldToLocal(eye.copy(camera)))));
}
