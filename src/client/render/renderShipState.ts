// @file How a ship is, seen on it: the lights of its reactor, negative energy systems and oxygen tanks (renderShip); black smoke out of its hull, big with broken thrusters and little with broken negative energy systems; and the light inside its door, weak and jittering with a broken reactor (user 2026-12-27).
//
// The game says how it is (gameViewShip, renderThings_retarget). Smoke only on the ground; the smoke itself is a particle
// kind (`shipSmoke`) puffed by renderGas, which calls renderShipState_update each frame, before the door's light is set.
import * as THREE from 'three';
import { renderCharging_lit } from './renderCharging';
import type { RenderShipLightsOf } from './renderShip';
import type { RenderShipDoorLightLamp } from './renderShipDoorLight';
import type { RenderShipPlanShip } from './renderShipPlan';
import { renderVariation_rand } from './renderVariation';

export const renderShipState_KIND = 'shipSmoke';

/** A ship's state as the game gives it. */
export interface RenderShipStateNow {
  /** 0 empty … 1 full. */
  battery: number;
  reactor: boolean;
  /** Oxygen left to give, 0 … 1; 0 without life support. */
  oxygen: number;
  negativeEnergy: boolean;
  thrusters: boolean;
}

/** One place smoke comes out of, this frame. */
export interface RenderShipStatePuff {
  vent: THREE.Object3D;
  strength: number;
}

interface RenderShipStateShip {
  /** Its smoke, 0..1. */
  strength: number;
  /** The door light: whether the reactor gives it all it needs. */
  steady: boolean;
  flying: boolean;
  /** Charging a robot: its yellow lights blink hard (renderCharging). */
  charging: boolean;
  /** The door light's brightness now, where it is going and for how long still. */
  light: number;
  toward: number;
  left: number;
}

/** Smoke with broken thrusters, and with only the negative energy systems broken. */
const SMOKE = { thrusters: 1, negativeEnergy: 0.3 };
/** The door light with a broken reactor: its brightness (1 = whole) at least and at most, how fast it may fall and rise (shares a second: never a hard flash), and how long it heads one way (seconds). */
const JITTER = { low: 0.04, high: 0.42, fall: 2.5, rise: 4, hold: [0.05, 0.28] };
/** Places smoke comes out of: at most, how far round from the door (radians, the least), and how far they lean up. */
const VENTS = 3;
const FROM_DOOR = 1;
const LEAN = 0.9;
const SALT = 0x51c0de;

const ships = new Map<THREE.Object3D, RenderShipStateShip>();

/** Once per built ship: its smoke's places on the upper half of the hull, by its seed. */
export function renderShipState_add(holder: THREE.Object3D, ship: THREE.Object3D, plan: RenderShipPlanShip, seed: number): void {
  const rand = renderVariation_rand((Math.round(seed) * 104729) ^ SALT);
  const upper = plan.links.slice(Math.floor(plan.links.length / 2));
  holder.userData.smokeVents = Array.from({ length: VENTS }, (_, i) => {
    const link = upper[Math.floor(rand() * upper.length)];
    const angle = FROM_DOOR + ((i + rand()) / VENTS) * 2 * (Math.PI - FROM_DOOR);
    const vent = new THREE.Object3D();
    vent.name = `smoke ${i + 1}`;
    const out = link.radius * Math.cos(Math.PI / link.segments);
    vent.position.set(Math.sin(angle) * out, link.y + link.height * (0.3 + 0.6 * rand()), Math.cos(angle) * out);
    // Its +z looks out and up.
    vent.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(Math.sin(angle), LEAN, Math.cos(angle)).normalize());
    ship.add(vent);
    return vent;
  });
  holder.userData.lights = ship.userData.lights;
}

/** How much it smokes: 0 none … 1. */
export function renderShipState_smoke({ thrusters, negativeEnergy }: RenderShipStateNow): number {
  return !thrusters ? SMOKE.thrusters : !negativeEnergy ? SMOKE.negativeEnergy : 0;
}

/** The game's latest word on a drawn ship. */
export function renderShipState_set(holder: THREE.Object3D, now: RenderShipStateNow, flying: boolean, charging = false): void {
  let ship = ships.get(holder);
  if (!ship) ships.set(holder, (ship = { strength: 0, steady: now.reactor, flying, charging, light: 1, toward: 1, left: 0 }));
  ship.strength = renderShipState_smoke(now);
  ship.steady = now.reactor;
  ship.flying = flying;
  ship.charging = charging && now.negativeEnergy; // broken, its yellow lights stay dark
  const lights = holder.userData.lights as RenderShipLightsOf | undefined;
  lights?.show(now.battery, now.reactor, now.oxygen, now.negativeEnergy);
  if (ship.charging) lights?.flash(renderCharging_lit());
}

/** Each frame: the door light of every ship with a broken reactor jitters, the yellow lights of one charging a robot blink; returns where smoke comes out. */
export function renderShipState_update(dt: number): RenderShipStatePuff[] {
  const puffs: RenderShipStatePuff[] = [];
  for (const [holder, ship] of ships) {
    if (!holder.parent) {
      ships.delete(holder);
      continue;
    }
    renderShipState_jitter(holder, ship, dt);
    if (ship.charging) (holder.userData.lights as RenderShipLightsOf | undefined)?.flash(renderCharging_lit());
    if (ship.flying || ship.strength === 0 || !holder.visible || !holder.parent.visible) continue;
    const vents = holder.userData.smokeVents as THREE.Object3D[];
    const open = Math.min(vents.length, 1 + Math.floor(ship.strength * vents.length));
    for (const vent of vents.slice(0, open)) puffs.push({ vent, strength: ship.strength });
  }
  return puffs;
}

function renderShipState_jitter(holder: THREE.Object3D, ship: RenderShipStateShip, dt: number): void {
  const lamp = (holder.userData.door as { model: THREE.Object3D } | undefined)?.model.userData.doorLamp as RenderShipDoorLightLamp | undefined;
  if (!lamp) return;
  ship.left -= dt;
  if (ship.left <= 0) {
    ship.left = JITTER.hold[0] + Math.random() * (JITTER.hold[1] - JITTER.hold[0]);
    ship.toward = ship.steady ? 1 : JITTER.low + Math.random() * (JITTER.high - JITTER.low);
  }
  ship.light += Math.min(JITTER.rise * dt, Math.max(-JITTER.fall * dt, ship.toward - ship.light));
  if (lamp.flicker === ship.light) return;
  lamp.flicker = ship.light;
  lamp.glow(lamp.seen);
}
