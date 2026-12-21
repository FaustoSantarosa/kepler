// @file Jetpack gas: puffs out of firing thrusters (renderLights_firing), a particle system (renderParticles, kind `jetpackGas`): a strong burst when a thruster starts firing, then steady, weaker as the fuel runs out. Drawing only.
//
// Shaded like the clouds (renderClouds_gasMaterial): each puff's normals point away from the middle of its plume (the
// puffs of one thruster), so a plume reads as one soft mass.
import * as THREE from 'three';
import { renderClouds_gasMaterial } from './renderClouds';
import { renderLights_firing } from './renderLights';
import { renderParticles_create, renderParticles_dispose, renderParticles_emit, renderParticles_KINDS, renderParticles_update } from './renderParticles';
import type { RenderParticles } from './renderParticles';

/** Gas strength (how many puffs and how fast, renderParticles_emit) follows the fuel left: full tank → FULL, last drop → EMPTY. */
const STRENGTH_FULL = 1;
const STRENGTH_EMPTY = 0.35;
/** Starting to fire puffs a burst: strength × BURST at the first moment, easing back to × 1 over BURST_SECONDS. */
const BURST = 2;
const BURST_SECONDS = 0.35;

let system: RenderParticles | null = null;
/** How long each thruster (its disc) has been firing without a break, seconds. */
let firingFor = new Map<THREE.Object3D, number>();
const toLocal = new THREE.Quaternion();
const out = new THREE.Vector3();
const at = new THREE.Vector3();
const scale = new THREE.Vector3();

/** Puffs live in `parent`'s frame (the things' frame, which turns with the planet). */
export function renderGas_init(parent: THREE.Object3D): void {
  if (system) renderParticles_dispose(system);
  // Settings: `jetpackGas` in renderParticles.config.json (sizes and speeds for a jetpack drawn at size 1; worn: 0.7).
  system = renderParticles_create(parent, renderParticles_KINDS.jetpackGas, renderClouds_gasMaterial());
}

/** Each frame: new puffs from every firing thruster, then every puff moves, grows or shrinks. */
export function renderGas_update(dt: number): void {
  const parent = system?.mesh.parent;
  if (!system || !parent || dt <= 0) return;
  parent.updateMatrixWorld();
  parent.getWorldQuaternion(toLocal).invert();
  // Thrusters that stopped drop out of `firingFor`, so firing again starts a new burst.
  const nowFiring = new Map<THREE.Object3D, number>();
  for (const { disc, fuel } of renderLights_firing()) {
    const age = firingFor.get(disc) ?? 0;
    nowFiring.set(disc, age + dt);
    disc.updateWorldMatrix(true, false);
    out.set(0, 0, 1).transformDirection(disc.matrixWorld).applyQuaternion(toLocal); // the disc faces out of the thruster
    parent.worldToLocal(disc.getWorldPosition(at));
    const byFuel = STRENGTH_EMPTY + (STRENGTH_FULL - STRENGTH_EMPTY) * Math.min(1, fuel / 100);
    const burst = 1 + (BURST - 1) * Math.max(0, 1 - age / BURST_SECONDS);
    renderParticles_emit(system, disc, at, out, disc.getWorldScale(scale).x, dt, byFuel * burst);
  }
  firingFor = nowFiring;
  renderParticles_update(system, dt);
}
