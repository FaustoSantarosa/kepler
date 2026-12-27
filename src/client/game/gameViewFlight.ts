// @file The ship's numbers for whoever is aboard: fuel, battery, warp target, nearest body and speed.
import type { GameState } from './gameState';
import { gameState_SLOT, gameState_skyTick } from './gameState';
import { worldSystem_position, worldSystem_tag } from './worldSystem';
import { gameShip_find } from './gameShip';
import { gameShipDevices_works } from './gameShipDevices';
import { gameShipFlight_FINE } from './gameShipFlight';
import type { GameShipLightsCount } from './gameShipLights';
import { gameShipLights_ALL, gameShipLights_count, gameShipLights_full } from './gameShipLights';
import { gameShipPower_TUNING } from './gameShipPower';
import { gameShipWarp_charged, gameShipWarp_target } from './gameShipWarp';

export interface GameViewFlight {
  flying: boolean;
  fuel: number;
  fuelMax: number;
  /** The warp battery (a warp needs half and uses it all). */
  battery: number;
  batteryMax: number;
  oxygen: number;
  oxygenMax: number;
  /** How many lights show each. */
  lights: GameShipLightsCount;
  /** Whether these systems work. */
  lifeSupport: boolean;
  reactor: boolean;
  /** Flying: the body a warp would go to now (its tag, '' = none in line), whether the battery allows it, ticks into a warp (0 = none). */
  warpBody: string;
  /** World units to the warp's stop point (0 without a target). */
  warpDistance: number;
  warpCharged: boolean;
  warp: number;
  /** Nearest body's tag (worldSystem_tag), distance to its surface (world units) and the ship's speed relative to it (world units/s). */
  nearest: string;
  distance: number;
  speed: number;
}

/** Ship numbers for the HUD when this astronaut is aboard the crew's ship; null otherwise. */
export function gameViewFlight_of(state: GameState, thingId: number): GameViewFlight | null {
  const astro = state.things.get(thingId);
  if (!astro || astro.slot !== gameState_SLOT.aboard || astro.holder === 0) return null;
  const h = state.header;
  const thing = gameShip_find(state);
  if (!thing || astro.holder !== thing.id) return null;
  const batteryMax = gameShipLights_full('battery');
  const ship = {
    // A new flight's battery has no measure until its first tick, which the robot's introduction holds back (gameShipPower): full.
    lifeSupport: gameShipDevices_works(thing, 'lifeSupport'), reactor: gameShipDevices_works(thing, 'reactor'),
    fuel: h.shipFuel, fuelMax: gameShipPower_TUNING.fuel, battery: h.shipBattery >= gameShipLights_ALL ? batteryMax : h.shipBattery, batteryMax, oxygen: h.shipOxygen, oxygenMax: gameShipLights_full('oxygen'), lights: gameShipLights_count(), warpCharged: gameShipWarp_charged(h), warp: h.shipWarp,
  };
  if (h.shipMode !== 1) return { flying: false, ...ship, warpBody: '', warpDistance: 0, nearest: worldSystem_tag(state.system.bodies[state.planet.bodyIndex]), distance: 0, speed: 0 };
  const target = h.shipWarp > 0 ? null : gameShipWarp_target(state);
  const warpBody = target ? worldSystem_tag(state.system.bodies[target.body]) : '';
  const warpDistance = target ? Math.round(target.length / 64) : 0;
  const tick = gameState_skyTick(state);
  const F = gameShipFlight_FINE;
  let best = { name: '', d: Infinity, speed: 0 };
  for (const body of state.system.bodies) {
    const p = worldSystem_position(state.system, body.index, tick);
    const q = worldSystem_position(state.system, body.index, tick + 1);
    const d = Math.hypot(h.shipX - p[0], h.shipY - p[1], h.shipZ - p[2]) / 64 - (body.kind === 'star' ? body.size : body.size / 2);
    if (d >= best.d) continue;
    const speed = (Math.hypot(h.shipVX / F - (q[0] - p[0]), h.shipVY / F - (q[1] - p[1]), h.shipVZ / F - (q[2] - p[2])) / 64) * 20;
    best = { name: worldSystem_tag(body), d, speed };
  }
  return { flying: true, ...ship, warpBody, warpDistance, nearest: best.name, distance: Math.max(0, Math.round(best.d)), speed: Math.round(best.speed) };
}
