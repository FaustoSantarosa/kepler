// @file Thruster gas: puffs out of firing thrusters (renderLights_firing), one particle system per kind (renderParticles: `jetpackGas`, or the disc's `userData.gas`, `shipGas` for ships): a strong burst when a thruster starts firing, then steady, weaker as the fuel runs out. Drawing only.
//
// Shaded like the clouds (renderClouds_gasMaterial): each puff's normals point away from the middle of its plume (the
// puffs of one thruster), so a plume reads as one soft mass.
import * as THREE from 'three';
import { renderClouds_gasMaterial } from './renderClouds';
import { renderLights_firing } from './renderLights';
import { renderParticles_create, renderParticles_dispose, renderParticles_emit, renderParticles_KINDS, renderParticles_update } from './renderParticles';
import type { RenderParticles } from './renderParticles';
import { renderShipState_KIND, renderShipState_update } from './renderShipState';
import { renderThingsManeuver_KIND, renderThingsManeuver_puffs } from './renderThingsManeuver';

/** Gas strength (how many puffs and how fast, renderParticles_emit) follows the fuel left: full tank → FULL, last drop → EMPTY. */
const STRENGTH_FULL = 1;
const STRENGTH_EMPTY = 0.35;
/** Starting to fire puffs a burst: strength × BURST at the first moment, easing back to × 1 over BURST_SECONDS. */
const BURST = 2;
const BURST_SECONDS = 0.35;

/** A ship's smoke: its size at the least trouble (1 at the most), and how wide it spreads (radians). */
const SMOKE_SIZE = 0.5;
const SMOKE_CONE = 0.5;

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
const carry = new THREE.Vector3();
/**
 * Maneuvering puffs live round the flying ship, not in the things' frame: this group goes where the ship is drawn and
 * never turns. In the things' frame (it turns with the planet left behind, far away) a fast ship left its puffs behind
 * by more the faster it flew, for the rest of the flight. `ship` = the one it follows.
 */
const rider = { group: new THREE.Group(), ship: null as THREE.Object3D | null };
/** Each puffing maneuver vent's place last frame (rider frame: only the ship's turning moves it): its speed is given to its puffs. */
let ventWas = new Map<THREE.Object3D, THREE.Vector3>();

/** Puffs live in `parent`'s frame (the things' frame, which turns with the planet). */
export function renderGas_init(frame: THREE.Object3D): void {
  for (const system of systems.values()) renderParticles_dispose(system);
  systems.clear();
  parent = frame;
  rider.ship = null;
  frame.add(rider.group);
}

/** Settings: the kind in renderParticles.config.json (sizes and speeds for a disc drawn at size 1; a worn jetpack: 0.7). */
function renderGas_system(kind: string, frame = parent): RenderParticles | null {
  let system = systems.get(kind);
  const settings = renderParticles_KINDS[kind];
  if (!system && frame && settings) systems.set(kind, (system = renderParticles_create(frame, settings, renderClouds_gasMaterial())));
  return system ?? null;
}

/** Each frame: new puffs from every firing thruster, then every puff moves, grows or shrinks. */
export function renderGas_update(dt: number): void {
  if (!parent || dt <= 0) return;
  parent.updateMatrixWorld();
  // Thrusters that stopped drop out of `firingFor`, so firing again starts a new burst.
  const nowFiring = new Map<THREE.Object3D, number>();
  for (const { disc, fuel } of renderLights_firing()) {
    const system = renderGas_system((disc.userData.gas as string | undefined) ?? DEFAULT_KIND);
    if (!system) continue;
    const age = firingFor.get(disc) ?? 0;
    nowFiring.set(disc, age + dt);
    renderGas_puff(system, parent, disc, age, dt, fuel);
  }
  firingFor = nowFiring;
  parent.getWorldQuaternion(toLocal).invert();
  renderGas_maneuver(dt);
  renderGas_smoke(parent, dt);
  for (const system of systems.values()) renderParticles_update(system, dt);
}

/** One frame's puffs out of one thruster's disc into a system living in `frame`: `age` = seconds it has fired, `fuel` 0..100. */
export function renderGas_puff(system: RenderParticles, frame: THREE.Object3D, disc: THREE.Object3D, age: number, dt: number, fuel = 100): void {
  disc.updateWorldMatrix(true, false);
  frame.getWorldQuaternion(toLocal).invert();
  out.set(0, 0, 1).transformDirection(disc.matrixWorld).applyQuaternion(toLocal); // the disc faces out of the thruster
  frame.worldToLocal(disc.getWorldPosition(at));
  const byFuel = STRENGTH_EMPTY + (STRENGTH_FULL - STRENGTH_EMPTY) * Math.min(1, fuel / 100);
  const burst = 1 + (BURST - 1) * Math.max(0, 1 - age / BURST_SECONDS);
  renderParticles_emit(system, disc, at, out, disc.getWorldScale(scale).x, dt, byFuel * burst);
}

/** Black smoke out of damaged ships (renderShipState), thicker and faster the worse they are. */
function renderGas_smoke(frame: THREE.Object3D, dt: number): void {
  for (const { vent, strength } of renderShipState_update(dt)) {
    const system = renderGas_system(renderShipState_KIND);
    if (!system) return;
    vent.updateWorldMatrix(true, false);
    out.set(0, 0, 1).transformDirection(vent.matrixWorld).applyQuaternion(toLocal);
    renderParticles_emit(system, vent, frame.worldToLocal(vent.getWorldPosition(at)), out, SMOKE_SIZE + (1 - SMOKE_SIZE) * strength, dt, strength, SMOKE_CONE);
  }
}

/** A flying ship's maneuvering vents (renderThingsManeuver): the puffs ride with the ship (`rider`) and leave with the vent's own speed as the ship turns. */
function renderGas_maneuver(dt: number): void {
  if (!parent) return;
  const nowAt = new Map<THREE.Object3D, THREE.Vector3>();
  const system = renderGas_system(renderThingsManeuver_KIND, rider.group);
  const puffs = renderThingsManeuver_puffs();
  if (puffs.length > 0 && puffs[0].ship !== rider.ship) {
    rider.ship = puffs[0].ship;
    if (system) system.list.length = 0; // the last ship's puffs
  }
  const { group, ship } = rider;
  if (ship?.parent) parent.worldToLocal(ship.getWorldPosition(group.position)); // also while quiet: puffs still fading go along
  group.quaternion.copy(toLocal);
  group.updateMatrixWorld(true);
  for (const puff of puffs) {
    if (!system) break;
    const vent = puff.vent;
    let place = nowAt.get(vent);
    if (!place) {
      vent.updateWorldMatrix(true, false);
      place = group.worldToLocal(vent.getWorldPosition(new THREE.Vector3()));
      nowAt.set(vent, place);
    }
    const was = ventWas.get(vent);
    if (was) carry.subVectors(place, was).divideScalar(dt);
    else carry.set(0, 0, 0);
    out.copy(puff.direction).transformDirection((vent.parent ?? vent).matrixWorld); // the rider's axes are the world's
    renderParticles_emit(system, puff.source, place, out, vent.getWorldScale(scale).x, dt, puff.strength, puff.cone, carry);
  }
  ventWas = nowAt;
}
