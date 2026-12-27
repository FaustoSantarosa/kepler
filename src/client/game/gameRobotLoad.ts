// @file A robot's storages as the rules see them: raw materials, counted in units (gameComposition); how many fit, which storage the next thing goes into, using some up, and an astronaut throwing what it holds into a robot nearby.
//
// Everything goes in unless it is too big, and nothing comes back out: from then on it is only its materials, whatever
// it still looks like (user 2026-12-25). Things fill the fullest storage that has room for them (the user's rule).
// thing.bay = 1 + the storage (its place among the robot's storages, gameRobotKit_of `stores`); 0 = in none (handed to
// the crew's robot with its storages full or missing, for repairs).
import type { GameComposition } from './gameComposition';
import { gameComposition_add, gameComposition_none, gameComposition_of, gameComposition_total } from './gameComposition';
import { gameEvents_KIND } from './gameEvents';
import { gameRobotKit_isRobot, gameRobotKit_of, gameRobotKit_parts } from './gameRobotKit';
import type { GameState, GameStateThing } from './gameState';
import { gameState_SLOT, gameState_event, gameState_heldBy, gameState_remove, gameState_setHolder, gameState_spawn } from './gameState';
import { thingTypes_get, thingTypes_id } from './thingTypes';

/** Units of material a storage holds per level. */
export const gameRobotLoad_UNITS = 8;

/** Things in its load, in the order they came. */
export function gameRobotLoad_things(state: GameState, robot: GameStateThing): GameStateThing[] {
  return gameState_heldBy(state, robot.id).filter((t) => t.slot === gameState_SLOT.storage);
}

/** All its load as materials. */
export function gameRobotLoad_units(state: GameState, robot: GameStateThing): GameComposition {
  return gameRobotLoad_things(state, robot).reduce((sum, thing) => gameComposition_add(sum, gameComposition_of(state, thing)), gameComposition_none());
}

/** Units all its storages hold together. */
export function gameRobotLoad_room(state: GameState, robot: GameStateThing): number {
  return gameRobotKit_of(state, robot).stores.reduce((sum, level) => sum + level * gameRobotLoad_UNITS, 0);
}

/** Which storage a thing of `units` goes into: the fullest with room (by share; on a tie the first); -1 = none. */
export function gameRobotLoad_pick(state: GameState, robot: GameStateThing, units: number): number {
  const stores = gameRobotKit_of(state, robot).stores.map((level) => level * gameRobotLoad_UNITS);
  if (stores.length === 0) return -1;
  const inside = stores.map(() => 0);
  for (const thing of gameRobotLoad_things(state, robot)) if (thing.bay > 0 && thing.bay <= inside.length) inside[thing.bay - 1] += gameComposition_total(gameComposition_of(state, thing));
  let best = -1;
  stores.forEach((room, i) => {
    if (inside[i] + units <= room && (best < 0 || inside[i] * stores[best] > inside[best] * room)) best = i;
  });
  return best;
}

/** Puts a thing into a robot's storage (gameRobotLoad_pick's). */
export function gameRobotLoad_put(state: GameState, robot: GameStateThing, thing: GameStateThing, store: number): void {
  gameState_setHolder(state, thing, robot.id, gameState_SLOT.storage, robot.cell);
  thing.bay = store + 1;
}

/** Puts raw units in as rocks, over its room if need be (a part taken apart). */
export function gameRobotLoad_putUnits(state: GameState, robot: GameStateThing, units: GameComposition): void {
  units.forEach((amount, material) => {
    for (let i = 0; i < amount; i++) gameRobotLoad_rock(state, robot, material, Math.max(0, gameRobotLoad_pick(state, robot, 1)) + 1);
  });
}

function gameRobotLoad_rock(state: GameState, robot: GameStateThing, material: number, bay: number): void {
  gameState_spawn(state, thingTypes_id('rock'), robot.cell, { material, holder: robot.id, slot: gameState_SLOT.storage, bay, layer: robot.layer, body: robot.body });
}

/** The things of its load these units come from: the plainest and smallest first. */
export function gameRobotLoad_using(state: GameState, robot: GameStateThing, cost: GameComposition): GameStateThing[] {
  const left = [...cost];
  return gameRobotLoad_things(state, robot)
    .map((thing) => ({ thing, units: gameComposition_of(state, thing) }))
    .sort((a, b) => gameComposition_total(a.units) - gameComposition_total(b.units) || a.thing.id - b.thing.id)
    .filter(({ units }) => {
      const used = units.map((n, i) => Math.min(n, left[i]));
      used.forEach((n, i) => (left[i] -= n));
      return gameComposition_total(used) > 0;
    })
    .map(({ thing }) => thing);
}

/** Uses these units up. What a thing has over them stays in the storage, as raw rocks. */
export function gameRobotLoad_use(state: GameState, robot: GameStateThing, cost: GameComposition): void {
  const left = [...cost];
  for (const thing of gameRobotLoad_using(state, robot, cost)) {
    const over = gameComposition_of(state, thing).map((n, i) => {
      const used = Math.min(n, left[i]);
      left[i] -= used;
      return n - used;
    });
    const { bay } = thing;
    gameState_remove(state, thing.id);
    gameState_event(state, gameEvents_KIND.removed, thing.id);
    over.forEach((n, material) => {
      for (let i = 0; i < n; i++) gameRobotLoad_rock(state, robot, material, bay);
    });
  }
}

/**
 * Does something that may change which storages it has, and keeps each thing in its own. Returns the things whose storage
 * is gone (still held; the caller decides).
 */
export function gameRobotLoad_keeping(state: GameState, robot: GameStateThing, change: () => void): GameStateThing[] {
  const gameRobotLoad_refs = () => gameRobotKit_parts(state, robot).filter((part) => part.kind === 'storage').map((part) => part.ref);
  const before = gameRobotLoad_refs();
  change();
  const after = gameRobotLoad_refs();
  return gameRobotLoad_things(state, robot).filter((thing) => {
    if (thing.bay === 0) return false;
    thing.bay = after.indexOf(before[thing.bay - 1]) + 1;
    return thing.bay === 0;
  });
}

/** Whether a thing can go into a storage at all: not too big, and made of something. */
export function gameRobotLoad_takes(state: GameState, thing: GameStateThing): boolean {
  return thingTypes_get(thing.type).size !== 'large' && !gameRobotKit_isRobot(thing) && gameComposition_total(gameComposition_of(state, thing)) > 0;
}

/** Which storage of this robot would take it now; -1 = none. */
export function gameRobotLoad_for(state: GameState, robot: GameStateThing, thing: GameStateThing): number {
  return gameRobotLoad_takes(state, thing) ? gameRobotLoad_pick(state, robot, gameComposition_total(gameComposition_of(state, thing))) : -1;
}

/** The throw: straight into the storage (drawn as a flight, renderThingsToss). */
export function gameRobotLoad_throw(state: GameState, astro: GameStateThing, robot: GameStateThing, held: GameStateThing): void {
  const store = gameRobotLoad_for(state, robot, held);
  if (store < 0) return;
  gameRobotLoad_put(state, robot, held, store);
  held.prevOwner = astro.id;
  gameState_event(state, gameEvents_KIND.load, held.id, astro.id, robot.id);
}
