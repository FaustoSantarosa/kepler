// @file Ship state: boarding and leaving, take-off, free 3D flight (gameShipFlight), landing (or crashing).
//
// WORLD.md §1: in space the ship moves freely in integer fixed-point XYZ (z units, 1/64 world unit), system frame.
// Ship numbers live in the header (shipMode, shipX…, shipFuel), so they travel in every motion packet and keyframe.
// Split crew: the ship takes off with whoever is aboard; the others stay on the planet (and keep being simulated).
// Pilot = the first player aboard in seat order. Flying keys, gravity's reach and warp: gameShipFlight.
// Landing on another body switches the simulated planet (gameTravel).
// Refuelling: tapping the landed ship while holding a battery turns the battery into fuel.
// Devices (gameShipDevices): take-off needs propulsion (and burns takeOffFuel), the battery refills only while the reactor
// works; a hard landing is a hit (hull and devices, gameShipDevices_hit); the ship's computer says why a key does nothing (on the press, not every tick).
import { peerProtocol_KEY } from '../../shared/peerProtocol';
import type { GameState, GameStatePlayer, GameStateThing } from './gameState';
import { gameState_SLOT, gameState_blocked, gameState_event, gameState_groundAt, gameState_setHolder, gameState_skyTick } from './gameState';
import { gameCrew_list } from './gameCrew';
import { gameEvents_KIND } from './gameEvents';
import { gameRules_damage, gameRules_removeThing } from './gameRules';
import { gamePlanets_enter } from './gamePlanets';
import type { GameShipDevicesKey } from './gameShipDevices';
import { gameShipDevices_hit, gameShipDevices_state, gameShipDevices_works } from './gameShipDevices';
import { gameTravel_bodyPoint, gameTravel_land } from './gameTravel';
import { gameTrig_ONE } from './gameTrig';
import { hexGrid_ring } from './hexGrid';
import { thingTypes_id } from './thingTypes';
import { worldSystem_position } from './worldSystem';
import {
  gameShipFlight_FINE, gameShipFlight_TUNING, gameShipFlight_move, gameShipFlight_orient, gameShipFlight_pointNose, gameShipFlight_pull,
  gameShipFlight_TURN_KEYS, gameShipFlight_reach, gameShipFlight_steer, gameShipFlight_warpTick,
} from './gameShipFlight';

export const gameShip_TUNING = {
  fuel: 4000,
  /** Fuel a take-off burns (needs at least this much). */
  takeOffFuel: 200,
  /** Gravity: accel × 64 = gravity × size² / distance² (z units). At a planet's surface: gravity / 65536 z units/tick² (2). */
  gravity: 131072,
  /** Relative speed (z units/tick) under which touching a body is a landing; above it the ship is damaged. */
  safeLanding: 96,
  /** Hard landing impact = 1 + (speed − safeLanding) / impactSpeed: hull damage (never the last point) and device breaks. */
  impactSpeed: 48,
  /** Take-off: height above the edge of the body's gravity reach (the ship starts free of its pull) and speed away from it (z units, z units/tick). */
  launchHeight: 192,
  launchSpeed: 40,
  /** Free way ahead of a take-off (z units): 3 s at launchSpeed. */
  launchClear: 2400,
  /** Top speed per axis (z units/tick). */
  maxSpeed: 4000,
  /** Fuel one battery gives (ticks of thrust); the tank holds `fuel` at most. */
  batteryFuel: 1000,
} as const;

/** Phrases the ship's computer says (bubbles over the ship). Continues gameRobot_PHRASE. */
export const gameShip_PHRASE = { /** No longer said (the ship leaves with whoever is aboard); kept so ids stay stable. */ waitCrew: 13, tooDamaged: 14, noFuel: 15, takeOff: 16, landed: 17, refuelled: 18, tankFull: 19,
  /** Ids 26+ (20–25 are lifeHumans_PHRASE). */
  noPropulsion: 26, noManeuver: 27, noWarp: 28, chassisLow: 29 } as const;

export function gameShip_find(state: GameState): GameStateThing | undefined {
  const type = thingTypes_id('ship');
  for (const thing of state.things.values()) if (thing.type === type) return thing;
  return undefined;
}

export function gameShip_isAboard(state: GameState, astro: GameStateThing): boolean {
  const ship = gameShip_find(state);
  return !!ship && astro.holder === ship.id && astro.slot === gameState_SLOT.aboard;
}

/** An astronaut taps the ship with an empty hand: in (when the ship is landed). */
export function gameShip_board(state: GameState, astro: GameStateThing, ship: GameStateThing): void {
  if (state.header.shipMode !== 0) return;
  gameState_setHolder(state, astro, ship.id, gameState_SLOT.aboard, ship.cell);
  astro.vz = 0;
  gameState_event(state, gameEvents_KIND.board, astro.id, ship.id);
}

/** A battery given to the landed ship becomes fuel. False when the ship cannot take it (flying), so the hand does its usual thing. */
export function gameShip_refuel(state: GameState, battery: GameStateThing, ship: GameStateThing): boolean {
  const h = state.header;
  if (h.shipMode !== 0) return false;
  if (h.shipFuel >= gameShip_TUNING.fuel) {
    gameState_event(state, gameEvents_KIND.say, ship.id, gameShip_PHRASE.tankFull);
    return true;
  }
  h.shipFuel = Math.min(gameShip_TUNING.fuel, h.shipFuel + gameShip_TUNING.batteryFuel);
  gameRules_removeThing(state, battery.id);
  gameState_event(state, gameEvents_KIND.say, ship.id, gameShip_PHRASE.refuelled);
  return true;
}

/** Out of the ship, to the first free cell around it. */
export function gameShip_leave(state: GameState, astro: GameStateThing, ship: GameStateThing): void {
  if (state.header.shipMode !== 0) return;
  const ring = hexGrid_ring(state.grid, ship.cell, 3).filter((c) => !hexGrid_ring(state.grid, ship.cell, 2).includes(c));
  const cell = ring.find((c) => !gameState_blocked(state, 1, c, astro.id)) ?? ring[0];
  gameState_setHolder(state, astro, 0, 0, cell);
  astro.z = gameState_groundAt(state, 1, cell, astro.id);
  gameState_event(state, gameEvents_KIND.leave, astro.id, ship.id);
}

/** A player aboard: hand keys leave (landed); the pilot flies. */
export function gameShip_control(state: GameState, player: GameStatePlayer, astro: GameStateThing, ship: GameStateThing): void {
  const pressed = player.keys & ~player.prevKeys;
  const handTap = pressed & (peerProtocol_KEY.leftHand | peerProtocol_KEY.rightHand);
  if (state.header.shipMode === 0) {
    if (handTap) return gameShip_leave(state, astro, ship);
    if (pressed & peerProtocol_KEY.jump && gameShip_pilot(state, ship) === player) gameShip_takeOff(state, ship);
    return;
  }
  if (gameShip_pilot(state, ship) !== player || state.header.shipWarp > 0) return; // a warp cannot be steered or stopped
  const can = {
    turn: gameShipDevices_works(ship, 'maneuver'),
    thrust: gameShipDevices_works(ship, 'propulsion'),
    warp: gameShipDevices_works(ship, 'warp'),
  };
  const K = peerProtocol_KEY;
  if (!can.turn && pressed & gameShipFlight_TURN_KEYS) gameShip_sayDown(state, ship, 'maneuver');
  else if (!can.thrust && pressed & (K.jump | K.rightHand)) gameShip_sayDown(state, ship, 'propulsion');
  else if (!can.warp && pressed & K.leftHand) gameShip_sayDown(state, ship, 'warp');
  gameShipFlight_steer(state, player.keys, pressed, can);
}

/** The ship's computer says why a device does not answer: its own fault, or the chassis too damaged for it. */
function gameShip_sayDown(state: GameState, ship: GameStateThing, key: GameShipDevicesKey): void {
  const P = gameShip_PHRASE;
  const phrase = gameShipDevices_state(ship, key) === 'chassis' ? P.chassisLow
    : key === 'maneuver' ? P.noManeuver : key === 'propulsion' ? P.noPropulsion : P.noWarp;
  gameState_event(state, gameEvents_KIND.say, ship.id, phrase);
}

/**
 * Once per tick: the warp battery charges (reactor working); flying, a warp step, or gravity of every body in reach (pull, and the nose
 * turned away from the nearest), move, then touch-down checks.
 */
export function gameShip_tick(state: GameState): void {
  const h = state.header;
  const ship = gameShip_find(state);
  if (!ship) return;
  h.shipBattery = Math.min(h.shipBattery, gameShipFlight_TUNING.battery); // older saves had a bigger battery
  if (h.shipWarp === 0 && h.shipBattery < gameShipFlight_TUNING.battery && gameShipDevices_works(ship, 'reactor')) h.shipBattery++;
  if (h.shipMode !== 1) return;
  gamePlanets_enter(state, ship.body);
  if (h.shipWarp > 0) return gameShipFlight_warpTick(h);
  const tick = gameState_skyTick(state);
  let nearest: { d: number; away: [number, number, number] } | null = null;
  for (const body of state.system.bodies) {
    if (h.destroyed & (1 << body.index)) continue; // exploded: gone
    const p = worldSystem_position(state.system, body.index, tick);
    const dx = p[0] - h.shipX;
    const dy = p[1] - h.shipY;
    const dz = p[2] - h.shipZ;
    const d = Math.max(1, Math.floor(Math.sqrt(dx * dx + dy * dy + dz * dz)));
    if (d <= gameShip_radius(body.kind, body.size)) {
      if (body.kind === 'star') return gameShip_burn(state);
      return gameShip_touchDown(state, ship, body.index, p);
    }
    if (d > gameShipFlight_reach(body.kind, body.size)) continue; // out of its reach: no pull
    gameShipFlight_pull(h, dx, dy, dz, d, body.size, gameShip_TUNING.gravity);
    if (!nearest || d < nearest.d) nearest = { d, away: [-dx, -dy, -dz] };
  }
  if (nearest) gameShipFlight_orient(h, nearest.away);
  const max = gameShip_TUNING.maxSpeed * gameShipFlight_FINE;
  h.shipVX = Math.max(-max, Math.min(max, h.shipVX));
  h.shipVY = Math.max(-max, Math.min(max, h.shipVY));
  h.shipVZ = Math.max(-max, Math.min(max, h.shipVZ));
  gameShipFlight_move(h);
}

/** Surface radius of a body in z units (planets and moons: subdivision / 2 world units; the star: its size). */
export function gameShip_radius(kind: string, size: number): number {
  return kind === 'star' ? size * 64 : size * 32 + 32;
}

function gameShip_pilot(state: GameState, ship: GameStateThing): GameStatePlayer | undefined {
  for (const player of state.players.values()) {
    const astro = state.things.get(player.thingId);
    if (astro && astro.holder === ship.id && astro.slot === gameState_SLOT.aboard && astro.health > 0) return player;
  }
  return undefined;
}

function gameShip_takeOff(state: GameState, ship: GameStateThing): void {
  const propulsion = gameShipDevices_state(ship, 'propulsion');
  const phrase = propulsion === 'chassis' ? gameShip_PHRASE.tooDamaged : propulsion === 'broken' ? gameShip_PHRASE.noPropulsion
    : state.header.shipFuel < gameShip_TUNING.takeOffFuel ? gameShip_PHRASE.noFuel : 0;
  if (phrase) {
    gameState_event(state, gameEvents_KIND.say, ship.id, phrase);
    return;
  }
  const h = state.header;
  h.shipFuel -= gameShip_TUNING.takeOffFuel;
  const body = ship.body - 1;
  h.planetBody = ship.body;
  const tick = gameState_skyTick(state);
  const center = worldSystem_position(state.system, body, tick);
  const next = worldSystem_position(state.system, body, tick + 1);
  const up = gameTravel_bodyPoint(state, body, ship.cell, tick); // unit direction × ONE, system frame
  const radius = gameShip_launchRadius(state, body, up, tick);
  h.shipX = center[0] + Math.trunc((up[0] * radius) / gameTrig_ONE);
  h.shipY = center[1] + Math.trunc((up[1] * radius) / gameTrig_ONE);
  h.shipZ = center[2] + Math.trunc((up[2] * radius) / gameTrig_ONE);
  h.shipFX = h.shipFY = h.shipFZ = 0;
  const F = gameShipFlight_FINE;
  const s = gameShip_TUNING.launchSpeed * F;
  h.shipVX = (next[0] - center[0]) * F + Math.trunc((up[0] * s) / gameTrig_ONE);
  h.shipVY = (next[1] - center[1]) * F + Math.trunc((up[1] * s) / gameTrig_ONE);
  h.shipVZ = (next[2] - center[2]) * F + Math.trunc((up[2] * s) / gameTrig_ONE);
  gameShipFlight_pointNose(h, up);
  h.shipWarp = 0;
  h.shipMode = 1;
  gameState_event(state, gameEvents_KIND.say, ship.id, gameShip_PHRASE.takeOff);
}

/**
 * How far from the body's center (z units) a take-off along `up` puts the ship: just outside its gravity reach, or
 * past any other body lying there or within launchClear above it (its close moon, or the planet a moon goes round).
 */
function gameShip_launchRadius(state: GameState, body: number, up: [number, number, number], tick: number): number {
  const own = state.system.bodies[body];
  const center = worldSystem_position(state.system, body, tick);
  const step = gameShip_TUNING.launchHeight;
  const others = state.system.bodies
    .filter((b) => b.index !== body && !(state.header.destroyed & (1 << b.index)))
    .map((b) => ({ p: worldSystem_position(state.system, b.index, tick), clear: gameShip_radius(b.kind, b.size) + step }));
  let radius = gameShipFlight_reach(own.kind, own.size) + step;
  for (let r = radius; r <= radius + gameShip_TUNING.launchClear; r += step) {
    const [x, y, z] = up.map((u, k) => center[k] + Math.trunc((u * r) / gameTrig_ONE));
    const hit = others.some(({ p, clear }) => (x - p[0]) ** 2 + (y - p[1]) ** 2 + (z - p[2]) ** 2 < clear * clear);
    if (hit) radius = r + step; // look again from past it
  }
  return radius;
}

/** Touching a body: a landing when slow, a crash landing (hull damage and broken devices by speed) when fast. */
function gameShip_touchDown(state: GameState, ship: GameStateThing, body: number, center: [number, number, number]): void {
  const h = state.header;
  const next = worldSystem_position(state.system, body, gameState_skyTick(state) + 1);
  const F = gameShipFlight_FINE;
  const rvx = h.shipVX - (next[0] - center[0]) * F;
  const rvy = h.shipVY - (next[1] - center[1]) * F;
  const rvz = h.shipVZ - (next[2] - center[2]) * F;
  const speed = Math.floor(Math.sqrt(rvx * rvx + rvy * rvy + rvz * rvz) / F);
  h.shipMode = 0;
  h.shipVX = h.shipVY = h.shipVZ = 0;
  h.shipFX = h.shipFY = h.shipFZ = 0;
  gameTravel_land(state, ship, body, [h.shipX - center[0], h.shipY - center[1], h.shipZ - center[2]]);
  if (speed > gameShip_TUNING.safeLanding) {
    const impact = Math.floor((speed - gameShip_TUNING.safeLanding) / gameShip_TUNING.impactSpeed) + 1;
    gameRules_damage(state, ship, Math.min(ship.health - 1, impact), 0); // rolls devices for the hull damage
    gameShipDevices_hit(state, ship, impact); // the full impact, even when the hull has nothing left to lose
  }
  gameState_event(state, gameEvents_KIND.say, ship.id, gameShip_PHRASE.landed);
}

/** Into the star: everyone aboard dies. */
function gameShip_burn(state: GameState): void {
  const ship = gameShip_find(state);
  state.header.shipMode = 0;
  if (!ship) return;
  for (const astro of gameCrew_list(state)) {
    if (astro.health > 0 && astro.holder === ship.id && astro.slot === gameState_SLOT.aboard) gameRules_damage(state, astro, astro.health, ship.id);
  }
}
