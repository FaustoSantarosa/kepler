// @file Once a frame, after the camera moved: biota behind the eye's horizon left out (grass chunks now, lying things from the next frame on), what lies on the ground, then the biota cost counted (decision 0043).
import * as THREE from 'three';
import { renderBatches_eye, renderBatches_view } from './renderBatches';
import { renderBiota_frame } from './renderBiota';
import { renderGrassChunks_view } from './renderGrassChunks';
import { type RenderLitterPile, renderLitter_update } from './renderLitter';
import type { RenderTerrainInput } from './renderTerrain';

/** The entered CB's lowest ground radius: the ball that hides biota behind the horizon. */
let lowest = Infinity;
const eye = new THREE.Vector3();

/** A new CB entered. */
export function renderBiotaView_setWorld(world: Pick<RenderTerrainInput, 'radius' | 'ground' | 'zUnitSize'>): void {
  lowest = world.radius + world.ground.reduce((low, g) => Math.min(low, g), Infinity) * world.zUnitSize;
}

/** `litter`: what lies on the ground (the same list until it changes); null = none is seen. */
export function renderBiotaView_frame(camera: THREE.Camera, litter: readonly RenderLitterPile[] | null, dt: number): void {
  camera.getWorldPosition(eye);
  renderGrassChunks_view(eye);
  renderBatches_view(eye, lowest);
  renderLitter_update(litter, renderBatches_eye() ?? eye, lowest, dt);
  renderBiota_frame();
}
