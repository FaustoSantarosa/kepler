// @file Ship state: the pilot's keys, take-off, free 3D flight (gameShipFlight), landing (or crashing).
//
// WORLD.md §1: in space the ship moves freely in integer fixed-point XYZ (z units, 1/64 world unit), system frame.
// Ship numbers live in the header (shipMode, shipX…, shipFuel), so they travel in every motion packet and keyframe.
// Split crew: the ship takes off with whoever is aboard, and robots and NPC mates right beside it (gameShipFollow); the others stay on the planet (and keep being simulated).
// Pilot = the first player who got in (gameShipPilot). A player aboard calls the crew's robots with J (gameRobotShip). Getting in and out: gameShipDoor; flying keys and gravity's reach: gameShipFlight; the warp: gameShipWarp.
// Landing on another body switches the simulated planet (gameTravel).
// Fuel and battery, how they fill: gameShipPower.
// Systems (gameShipDevices): flying needs the thrusters (a take-off burns takeOffFuel); a hard landing is a hit (gameShipDevices_hit); the ship's computer says why a key does nothing (on the press, not every tick).
import { peerProtocol_KEY } from '../../shared/peerProtocol';
import type { GameState, GameStatePlayer, GameStateThing } from './gameState';
import { gameState_SLOT, gameState_event, gameState_skyTick } from './gameState';
import { gameCrew_list } from './gameCrew';
import { gameEvents_KIND } from './gameEvents';
import { gameRobotShip_board, gameRobotShip_call } from './gameRobotShip';
import { gameRules_damage } from './gameRules';
import { gamePlanets_enter } from './gamePlanets';
import { gameShipDevices_works } from './gameShipDevices';
import { gameShipDoor_along, gameShipDoor_ask, gameShipDoor_busy } from './gameShipDoor';
import { gameShipPilot_of } from './gameShipPilot';
import { gameShipPower_tick } from './gameShipPower';
import { gameTravel_bodyPoint, gameTravel_land } from './gameTravel';
import { gameTrig_ONE } from './gameTrig';
import { thingTypes_get, thingTypes_id } from './thingTypes';
import { worldSystem_position } from './worldSystem';
import {
  gameShipFlight_FINE, gameShipFlight_TURN_KEYS, gameShipFlight_move, gameShipFlight_orient, gameShipFlight_pointNose,
  gameShipFlight_maneuver, gameShipFlight_pull, gameShipFlight_reach, gameShipFlight_steer,
} from './gameShipFlight';
import type { GameShipFlightCan } from './gameShipFlight';
import { gameShipWarp_start, gameShipWarp_tick } from './gameShipWarp';

export const gameShip_TUNING = {
  /** Fuel a take-off burns (needs at least this much). */
  takeOffFuel: 200,
  /** Gravity: accel × 64 = gravity × size² / distance² (z units). At a planet's surface: gravity / 65536 z units/tick² (2). */
  gravity: 131072,
  /** Relative speed (z units/tick) under which touching a body is a landing; above it the ship is damaged. */
  safeLanding: 96,
  /** Hard landing impact = 1 + (speed − safeLanding) / impactSpeed: the points of the hit (gameShipDevices_hit). */
  impactSpeed: 48,
  /** Take-off: height above the edge of the body's gravity reach (the ship starts free of its pull) and speed away from it (z units, z units/tick). */
  launchHeight: 192,
  launchSpeed: 40,
  /** Free way ahead of a take-off (z units): 3 s at launchSpeed. */
  launchClear: 2400,
  /** Top speed per axis (z units/tick). */
  maxSpeed: 4000,
} as const;

/** Phrases the ship's computer says (bubbles over the ship). Continues gameRobot_PHRASE. */
export const gameShip_PHRASE = { /** No longer said (the ship leaves with whoever is aboard); kept so ids stay stable. */ waitCrew: 13, /** No longer said. */ tooDamaged: 14, noFuel: 15, takeOff: 16, landed: 17, /** A loose battery (gameShipPower). */ charged: 18, /** No longer said. */ tankFull: 19,
  /** Ids 26+ (20–25 are lifeHumans_PHRASE). */
  noThrusters: 26, /** 27 and 29 are no longer said. */ noWarp: 28 } as const;

export function gameShip_find(state: GameState): GameStateThing | undefined {
  const type = thingTypes_id('ship');
  for (const thing of state.things.values()) if (thing.type === type) return thing;
  return undefined;
}

export function gameShip_isAboard(state: GameState, astro: GameStateThing): boolean {
  const ship = gameShip_find(state);
  return !!ship && astro.holder === ship.id && astro.slot === gameState_SLOT.aboard;
}

/** A player aboard: K leaves (landed), J calls the robots; once out of the ship since the flight's start, the pilot's L takes off; the pilot flies the crew's ship. Other ships do not fly: only the way out. */
export function gameShip_control(state: GameState, player: GameStatePlayer, astro: GameStateThing, ship: GameStateThing): void {
  const pressed = player.keys & ~player.prevKeys;
  const out = pressed & peerProtocol_KEY.rightHand;
  if (thingTypes_get(ship.type).key !== 'ship') {
    if (out) gameShipDoor_ask(state, astro);
    return;
  }
  if (state.header.shipMode === 0) {
    if (out) gameShipDoor_ask(state, astro);
    else if (pressed & peerProtocol_KEY.jump && gameShip_mayTakeOff(state, player, astro, ship)) gameShip_takeOff(state, ship);
    else if (pressed & peerProtocol_KEY.leftHand && gameShip_mayCall(state, astro)) gameRobotShip_call(state, ship);
    return;
  }
  if (gameShipPilot_of(state, ship) !== player || state.header.shipWarp > 0) return; // a warp cannot be steered or stopped
  const can = gameShip_can(ship);
  const K = peerProtocol_KEY;
  // The ship's computer says why a key does nothing.
  if (!can.fly && pressed & (gameShipFlight_TURN_KEYS | K.jump | K.rightHand)) gameState_event(state, gameEvents_KIND.say, ship.id, gameShip_PHRASE.noThrusters);
  else if (!can.warp && pressed & K.leftHand) gameState_event(state, gameEvents_KIND.say, ship.id, gameShip_PHRASE.noWarp);
  gameShipFlight_steer(state, player.keys, can);
  if (can.warp && pressed & K.leftHand) gameShipWarp_start(state);
}

/** Whoever is in, not in its door; not before they have been out, as the robot waits beside the door then. */
export function gameShip_mayCall(state: GameState, astro: GameStateThing): boolean {
  const suit = state.suits.get(astro.id);
  return !suit?.start && !suit?.passage;
}

/** The pilot, once out of the ship since the flight began, and nobody in its door. */
export function gameShip_mayTakeOff(state: GameState, player: GameStatePlayer, astro: GameStateThing, ship: GameStateThing): boolean {
  return !state.suits.get(astro.id)?.start && gameShipPilot_of(state, ship) === player && !gameShipDoor_busy(state, ship);
}

/** What answers the pilot now. */
function gameShip_can(ship: GameStateThing): GameShipFlightCan {
  return { fly: gameShipDevices_works(ship, 'thrusters'), warp: gameShipDevices_works(ship, 'negativeEnergy') };
}

/** The flying ship's maneuvering puffs now (gameShipFlight_MANEUVER bits, 0 = none): drawing only. */
export function gameShip_maneuver(state: GameState, ship: GameStateThing): number {
  if (state.header.shipMode !== 1) return 0;
  const pilot = gameShipPilot_of(state, ship);
  return pilot ? gameShipFlight_maneuver(state.header, pilot.keys, gameShip_can(ship)) : 0;
}

/**
 * Once per tick: battery and tank fill (gameShipPower); flying, a warp step, or gravity of every body in reach (pull, and the nose
 * turned away from the nearest), move, then touch-down checks.
 */
export function gameShip_tick(state: GameState): void {
  const h = state.header;
  const ship = gameShip_find(state);
  if (!ship) return;
  gamePlanets_enter(state, ship.body);
  gameShipPower_tick(state, ship);
  if (h.shipMode !== 1) return;
  if (h.shipWarp > 0) return gameShipWarp_tick(state);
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

function gameShip_takeOff(state: GameState, ship: GameStateThing): void {
  const phrase = !gameShipDevices_works(ship, 'thrusters') ? gameShip_PHRASE.noThrusters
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
  gameRobotShip_board(state, ship);
  gameShipDoor_along(state, ship);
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

/** Touching a body: a landing when slow, a crash landing (it may break systems, by speed) when fast. */
function gameShip_touchDown(state: GameState, ship: GameStateThing, body: number, center: [number, number, number]): void {
  const h = state.header;
  const next = worldSystem_position(state.system, body, gameState_skyTick(state) + 1);
  const F = gameShipFlight_FINE;
  const rvx = h.shipVX - (next[0] - center[0]) * F;
  const rvy = h.shipVY - (next[1] - center[1]) * F;
  const rvz = h.shipVZ - (next[2] - center[2]) * F;
  const speed = Math.floor(Math.sqrt(rvx * rvx + rvy * rvy + rvz * rvz) / F);
  h.shipMode = 0;
  h.shipLanded = h.tick; // robots and mates jump down a while later (gameShipFollow)
  h.shipVX = h.shipVY = h.shipVZ = 0;
  h.shipFX = h.shipFY = h.shipFZ = 0;
  gameTravel_land(state, ship, body, [h.shipX - center[0], h.shipY - center[1], h.shipZ - center[2]]);
  if (speed > gameShip_TUNING.safeLanding) {
    const impact = Math.floor((speed - gameShip_TUNING.safeLanding) / gameShip_TUNING.impactSpeed) + 1;
    gameRules_damage(state, ship, impact, 0);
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
