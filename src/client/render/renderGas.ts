// @file Thruster gas: puffs out of firing thrusters (renderLights_firing), one particle system per kind (renderParticles: `jetpackGas`, or the disc's `userData.gas`, `shipGas` for ships): a strong burst when a thruster starts firing, then steady, weaker as the fuel runs out. Drawing only.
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

/** The kind a disc puffs when it names none (jetpacks). */
const DEFAULT_KIND = 'jetpackGas';

/** One system per kind, made on first use under `parent`. */
const systems = new Map<string, RenderParticles>();
let parent: THREE.Object3D | null = null;
/** How long each thruster (its disc) has been firing without a break, seconds. */
let firingFor = new Map<THREE.Object3D, number>();
const toLocal = new THREE.Quaternion();
const out = new THREE.Vector3();
const at = new THREE.Vector3();
const scale = new THREE.Vector3();

/** Puffs live in `parent`'s frame (the things' frame, which turns with the planet). */
export function renderGas_init(frame: THREE.Object3D): void {
  for (const system of systems.values()) renderParticles_dispose(system);
  systems.clear();
  parent = frame;
}

/** Settings: the kind in renderParticles.config.json (sizes and speeds for a disc drawn at size 1; a worn jetpack: 0.7). */
function renderGas_system(kind: string): RenderParticles | null {
  let system = systems.get(kind);
  const settings = renderParticles_KINDS[kind];
  if (!system && parent && settings) systems.set(kind, (system = renderParticles_create(parent, settings, renderClouds_gasMaterial())));
  return system ?? null;
}

/** Each frame: new puffs from every firing thruster, then every puff moves, grows or shrinks. */
export function renderGas_update(dt: number): void {
  if (!parent || dt <= 0) return;
  parent.updateMatrixWorld();
  parent.getWorldQuaternion(toLocal).invert();
  // Thrusters that stopped drop out of `firingFor`, so firing again starts a new burst.
  const nowFiring = new Map<THREE.Object3D, number>();
  for (const { disc, fuel } of renderLights_firing()) {
    const system = renderGas_system((disc.userData.gas as string | undefined) ?? DEFAULT_KIND);
    if (!system) continue;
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
  for (const system of systems.values()) renderParticles_update(system, dt);
}
