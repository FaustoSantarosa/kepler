// @file The enormous robot (user 2026-12-27, decision 0126): a mission's robot that history left alone and that took apart whatever it found. It wears dozens of parts and is drawn several times the size.
//
// Its parts are real fitted parts (gameRobotKit), so it loses them one by one like any robot, and they are worth having.
import { gamePast_chronicle } from './gamePast';
import type { GameRobotKitKind } from './gameRobotKit';
import { gameRobotKit_group, gameRobotKit_parts, gameRobotKit_place, gameRobotKit_value } from './gameRobotKit';
import type { GameState, GameStateThing } from './gameState';
import { gameState_SLOT, gameState_spawn } from './gameState';
import { gameTales_group } from './gameTales';
import { thingTypes_get, thingTypes_id } from './thingTypes';

const TUNING = {
  /** Parts it wears at least, and at most. */
  least: 30,
  most: 48,
  /** Times the size of any other robot. */
  size: 4,
} as const;
/** What it puts on, over and over; the first two open joints for the rest. */
const KINDS: readonly GameRobotKitKind[] = ['storage', 'battery', 'grabbing', 'laser', 'storage', 'wheels', 'battery', 'light', 'magnetism', 'radiation'];

let cache: { run: unknown; group: number; parts: number } = { run: null, group: -1, parts: 0 };

/** The group of the mission whose robot this is; -1 = none in this run. */
export function gameGiant_group(state: GameState): number {
  const run = gamePast_chronicle(state.system, state.past);
  if (cache.run !== run) {
    const who = run.entities.find((e) => e.type === 'mission' && e.facts.destroyer && Number(e.facts.robot) > 0);
    cache = { run, group: who ? gameTales_group(state, who.id) : -1, parts: Number(who?.facts.parts) || 0 };
  }
  return cache.group;
}

export function gameGiant_is(state: GameState, thing: GameStateThing): boolean {
  return thingTypes_get(thing.type).key === 'otherRobot' && thing.species === gameGiant_group(state);
}

export function gameGiant_size(state: GameState, thing: GameStateThing): number {
  return gameGiant_is(state, thing) ? TUNING.size : 1;
}

/** Puts on all it took, once (robot.scanned = 1), as soon as its joints are known (without a renderer: never). */
export function gameGiant_grow(state: GameState, robot: GameStateThing): void {
  if (robot.scanned || !gameGiant_is(state, robot)) return;
  const goal = Math.min(TUNING.most, TUNING.least + cache.parts * 2);
  let count = gameRobotKit_parts(state, robot).length;
  if (count === 0) return;
  robot.scanned = 1;
  const group = gameRobotKit_group(robot);
  for (let n = 0, misses = 0; count < goal && misses < KINDS.length * 3; n++) {
    const value = gameRobotKit_value(KINDS[n % KINDS.length], 1 + (Math.floor(n / KINDS.length) + n) % 3);
    const place = gameRobotKit_place(state, robot, group, value);
    if (place <= 0) {
      misses++;
      continue;
    }
    misses = 0;
    gameState_spawn(state, thingTypes_id('robotPart'), robot.cell, { species: group, value, goal: place, holder: robot.id, slot: gameState_SLOT.fitted, layer: robot.layer, body: robot.body, prevOwner: robot.id });
    count++;
  }
}
