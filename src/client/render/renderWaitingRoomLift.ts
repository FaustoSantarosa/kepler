// @file The end of the boarding in the waiting room: the shut ship waits a moment, then takes off, its thrusters lit and puffing as in the game; the camera stands still (it has just arrived, renderWaitingRoom).
//
// Only for show, so not the game's take-off glide (renderThingsLift: 4 s, all the way to space): it speeds up steadily
// from rest, and goes on rising behind the fade to black.
import type * as THREE from 'three';
import config from './renderWaitingRoom.config.json';
import { renderClouds_gasMaterial } from './renderClouds';
import { renderGas_puff } from './renderGas';
import { renderLights_set } from './renderLights';
import type { RenderParticles } from './renderParticles';
import { renderParticles_create, renderParticles_dispose, renderParticles_KINDS, renderParticles_update } from './renderParticles';
import { type RenderWaitingRoomPlace, renderWaitingRoomPlace_LEVEL as LEVEL } from './renderWaitingRoomPlace';

/** Seconds since the door shut. */
let time = 0;
let gas: RenderParticles | null = null;
let discs: THREE.Object3D[] = [];
let justLeft = false;

/** Back to a ship that stands there. */
export function renderWaitingRoomLift_clear(): void {
  if (gas) renderParticles_dispose(gas);
  gas = null;
  discs = [];
  time = 0;
  justLeft = false;
}

/** True once, when the ship has just left the ground: the moment of its sound. */
export function renderWaitingRoomLift_takeOff(): boolean {
  const was = justLeft;
  justLeft = false;
  return was;
}

/** Seconds from the shut door to the start of the fade to black. */
export function renderWaitingRoomLift_seconds(): number {
  return config.lift.wait + config.lift.fadeAfter;
}

/** Seconds the shut ship still waits before it leaves the ground. */
export function renderWaitingRoomLift_left(): number {
  return Math.max(0, config.lift.wait - time);
}

/** Each frame. `shut`: everyone is in and the door is shut. True from when the picture may go black. */
export function renderWaitingRoomLift_update({ ship, stage }: RenderWaitingRoomPlace, shut: boolean, dt: number): boolean {
  if (!shut) return false;
  const { wait, acceleration } = config.lift;
  if (!gas) {
    gas = renderParticles_create(stage, renderParticles_KINDS.shipGas, renderClouds_gasMaterial()); // before it fires: its shader is ready by then
  }
  const before = time - wait;
  time += dt;
  const flown = time - wait;
  if (flown > 0) {
    if (discs.length === 0) renderWaitingRoomLift_fire(ship);
    ship.position.y = LEVEL + (acceleration * flown * flown) / 2;
    for (const disc of discs) renderGas_puff(gas, stage, disc, Math.max(0, before), dt);
  }
  renderParticles_update(gas, dt);
  return time >= renderWaitingRoomLift_seconds();
}

function renderWaitingRoomLift_fire(ship: THREE.Object3D): void {
  justLeft = true;
  renderLights_set(ship, { firing: true });
  ship.traverse((part) => {
    if (part.userData.gas) discs.push(part);
  });
}
