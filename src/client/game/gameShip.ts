// @file Ship state: boarding and leaving, take-off, free XYZ flight pulled by every body's gravity, landing (or crashing).
//
// WORLD.md §1: in space the ship moves freely in integer fixed-point XYZ (z units, 1/64 world unit), system frame.
// Ship numbers live in the header (shipMode, shipX…, shipFuel), so they travel in every motion packet and keyframe.
// Split crew: the ship takes off with whoever is aboard; the others stay on the planet (and keep being simulated).
// Pilot = the first player aboard in seat order. Keys in flight: W thrust, S brake, Q/E turn, L (jump) thrust away
// from the nearest body. Landing on another body switches the simulated planet (gameTravel).
// Refuelling: tapping the landed ship while holding a battery turns the battery into fuel.
import { peerProtocol_KEY } from '../../shared/peerProtocol';
import type { GameState, GameStatePlayer, GameStateThing } from './gameState';
import { gameState_SLOT, gameState_blocked, gameState_event, gameState_groundAt, gameState_setHolder } from './gameState';
import { gameEvents_KIND } from './gameEvents';
import { gameRules_damage, gameRules_removeThing } from './gameRules';
import { gamePlanets_enter } from './gamePlanets';
import { gameTravel_bodyPoint, gameTravel_land } from './gameTravel';
import { gameTrig_ONE, gameTrig_cos, gameTrig_sin } from './gameTrig';
import { hexGrid_ring } from './hexGrid';
import { thingTypes_get, thingTypes_id } from './thingTypes';
import { worldSystem_position } from './worldSystem';

export const gameShip_TUNING = {
  fuel: 4000,
  /** z units / tick² of thrust (64 z units = 1 world unit). */
  thrust: 4,
  /** Gravity: accel × 64 = gravity × size² / distance² (z units). At a planet's surface: gravity / 65536 z units/tick² (2). */
  gravity: 131072,
  turnStep: 48,
  /** Relative speed (z units/tick) under which touching a body is a landing; above it the ship is damaged. */
  safeLanding: 96,
  /** Take-off: height above the surface and speed away from it (z units, z units/tick). */
  launchHeight: 192,
  launchSpeed: 40,
  maxSpeed: 4000,
  /** Fuel one battery gives (ticks of thrust); the tank holds `fuel` at most. */
  batteryFuel: 1000,
} as const;

/** Phrases the ship's computer says (bubbles over the ship). Continues gameRobot_PHRASE. */
export const gameShip_PHRASE = { /** No longer said (the ship leaves with whoever is aboard); kept so ids stay stable. */ waitCrew: 13, tooDamaged: 14, noFuel: 15, takeOff: 16, landed: 17, refuelled: 18, tankFull: 19 } as const;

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
  if (gameShip_pilot(state, ship) !== player) return;
  const h = state.header;
  if (player.keys & peerProtocol_KEY.turnLeft) h.shipYaw = (h.shipYaw + gameShip_TUNING.turnStep) & 4095;
  if (player.keys & peerProtocol_KEY.turnRight) h.shipYaw = (h.shipYaw - gameShip_TUNING.turnStep) & 4095;
  if (player.keys & peerProtocol_KEY.back) {
    h.shipVX -= Math.trunc(h.shipVX / 16);
    h.shipVY -= Math.trunc(h.shipVY / 16);
    h.shipVZ -= Math.trunc(h.shipVZ / 16);
  }
  if (h.shipFuel <= 0) return;
  const t = gameShip_TUNING.thrust;
  if (player.keys & peerProtocol_KEY.forward) {
    h.shipVX += Math.trunc((gameTrig_cos(h.shipYaw) * t) / gameTrig_ONE);
    h.shipVZ += Math.trunc((gameTrig_sin(h.shipYaw) * t) / gameTrig_ONE);
    h.shipFuel--;
  }
  if (player.keys & peerProtocol_KEY.jump) {
    const away = gameShip_awayFromNearest(state);
    h.shipVX += Math.trunc((away[0] * t) / gameTrig_ONE);
    h.shipVY += Math.trunc((away[1] * t) / gameTrig_ONE);
    h.shipVZ += Math.trunc((away[2] * t) / gameTrig_ONE);
    h.shipFuel--;
  }
}

/** Flight physics, once per tick while flying: gravity of every body, move, then touch-down checks. */
export function gameShip_tick(state: GameState): void {
  const h = state.header;
  if (h.shipMode !== 1) return;
  const ship = gameShip_find(state);
  if (!ship) return;
  gamePlanets_enter(state, ship.body);
  const tick = h.tick;
  for (const body of state.system.bodies) {
    if (h.destroyed & (1 << body.index)) continue; // exploded: gone
    const p = worldSystem_position(state.system, body.index, tick);
    const dx = p[0] * 64 - h.shipX;
    const dy = p[1] * 64 - h.shipY;
    const dz = p[2] * 64 - h.shipZ;
    const d2 = dx * dx + dy * dy + dz * dz;
    const d = Math.max(1, Math.floor(Math.sqrt(d2)));
    const radius = gameShip_radius(body.kind, body.size);
    if (d <= radius) {
      if (body.kind === 'star') return gameShip_burn(state);
      return gameShip_touchDown(state, ship, body.index, p);
    }
    const accel = Math.floor((gameShip_TUNING.gravity * body.size * body.size) / Math.max(1, d2));
    h.shipVX += Math.trunc((dx * accel) / (d * 64));
    h.shipVY += Math.trunc((dy * accel) / (d * 64));
    h.shipVZ += Math.trunc((dz * accel) / (d * 64));
  }
  const max = gameShip_TUNING.maxSpeed;
  h.shipVX = Math.max(-max, Math.min(max, h.shipVX));
  h.shipVY = Math.max(-max, Math.min(max, h.shipVY));
  h.shipVZ = Math.max(-max, Math.min(max, h.shipVZ));
  h.shipX += h.shipVX;
  h.shipY += h.shipVY;
  h.shipZ += h.shipVZ;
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
  const type = thingTypes_get(ship.type);
  const phrase = ship.health * 2 < type.maxHealth ? gameShip_PHRASE.tooDamaged : state.header.shipFuel <= 0 ? gameShip_PHRASE.noFuel : 0;
  if (phrase) {
    gameState_event(state, gameEvents_KIND.say, ship.id, phrase);
    return;
  }
  const h = state.header;
  const body = ship.body - 1;
  h.planetBody = ship.body;
  const tick = h.tick;
  const center = worldSystem_position(state.system, body, tick);
  const next = worldSystem_position(state.system, body, tick + 1);
  const up = gameTravel_bodyPoint(state, body, ship.cell, tick); // unit direction × ONE, system frame
  const radius = gameShip_radius('planet', state.system.bodies[body].size) + gameShip_TUNING.launchHeight;
  h.shipX = center[0] * 64 + Math.trunc((up[0] * radius) / gameTrig_ONE);
  h.shipY = center[1] * 64 + Math.trunc((up[1] * radius) / gameTrig_ONE);
  h.shipZ = center[2] * 64 + Math.trunc((up[2] * radius) / gameTrig_ONE);
  const s = gameShip_TUNING.launchSpeed;
  h.shipVX = (next[0] - center[0]) * 64 + Math.trunc((up[0] * s) / gameTrig_ONE);
  h.shipVY = (next[1] - center[1]) * 64 + Math.trunc((up[1] * s) / gameTrig_ONE);
  h.shipVZ = (next[2] - center[2]) * 64 + Math.trunc((up[2] * s) / gameTrig_ONE);
  h.shipMode = 1;
  gameState_event(state, gameEvents_KIND.say, ship.id, gameShip_PHRASE.takeOff);
}

/** Touching a body: a landing when slow, a crash landing (ship damage by speed) when fast. */
function gameShip_touchDown(state: GameState, ship: GameStateThing, body: number, center: [number, number, number]): void {
  const h = state.header;
  const next = worldSystem_position(state.system, body, h.tick + 1);
  const rvx = h.shipVX - (next[0] - center[0]) * 64;
  const rvy = h.shipVY - (next[1] - center[1]) * 64;
  const rvz = h.shipVZ - (next[2] - center[2]) * 64;
  const speed = Math.floor(Math.sqrt(rvx * rvx + rvy * rvy + rvz * rvz));
  h.shipMode = 0;
  h.shipVX = h.shipVY = h.shipVZ = 0;
  gameTravel_land(state, ship, body, [h.shipX - center[0] * 64, h.shipY - center[1] * 64, h.shipZ - center[2] * 64]);
  if (speed > gameShip_TUNING.safeLanding) gameRules_damage(state, ship, Math.min(ship.health - 1, Math.floor((speed - gameShip_TUNING.safeLanding) / 48) + 1), 0);
  gameState_event(state, gameEvents_KIND.say, ship.id, gameShip_PHRASE.landed);
}

/** Into the star: everyone aboard dies. */
function gameShip_burn(state: GameState): void {
  const ship = gameShip_find(state);
  state.header.shipMode = 0;
  if (!ship) return;
  for (const player of state.players.values()) {
    const astro = state.things.get(player.thingId);
    if (astro && astro.health > 0 && astro.holder === ship.id && astro.slot === gameState_SLOT.aboard) gameRules_damage(state, astro, astro.health, ship.id);
  }
}

/** Unit vector × ONE pointing away from the nearest body. */
function gameShip_awayFromNearest(state: GameState): [number, number, number] {
  const h = state.header;
  let best: [number, number, number] = [0, gameTrig_ONE, 0];
  let bestD2 = Infinity;
  for (const body of state.system.bodies) {
    const p = worldSystem_position(state.system, body.index, h.tick);
    const dx = h.shipX - p[0] * 64;
    const dy = h.shipY - p[1] * 64;
    const dz = h.shipZ - p[2] * 64;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= bestD2) continue;
    bestD2 = d2;
    const d = Math.max(1, Math.floor(Math.sqrt(d2)));
    best = [Math.trunc((dx * gameTrig_ONE) / d), Math.trunc((dy * gameTrig_ONE) / d), Math.trunc((dz * gameTrig_ONE) / d)];
  }
  return best;
}
