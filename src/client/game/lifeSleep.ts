// @file Sleep: everyone tires; the exhausted slow down, then fall asleep where they stand (thing.tired, thing.asleep).
//
// Placeholder numbers and animation (user 2026-12-22). A rested astronaut lasts 30 minutes. Under a quarter of the
// meter it walks slower and slower; at zero it falls asleep and comes round in 30 s, a quarter rested. Sheltered (aboard
// a ship with its life support working, in a dome, or beside a dome, another ship or a dwelling) the meter fills in a minute, awake, while others play on.
// Animals of level 2+ sleep it off at once (a minute). A blow wakes anyone. Robots and plants do not sleep.
import type { GameState, GameStateThing } from './gameState';
import { gameState_SLOT, gameState_at } from './gameState';
import { gameNature_keeps } from './gameNature';
import { gameShipDevices_isShip, gameShipDevices_works } from './gameShipDevices';
import { hexGrid_ring } from './hexGrid';
import { thingTypes_get, thingTypes_isGenerated } from './thingTypes';

export const lifeSleep_TUNING = {
  /** thing.tired: 0 rested … full = falls asleep. From `slow` on (a quarter left) it walks slower. */
  full: 3600,
  slow: 2700,
  /** Astronauts, every astronautTicks: awake +1; asleep outside −15 (wakes at `slow`); sheltered −30. */
  astronautTicks: 10,
  awake: 1,
  asleep: 15,
  sheltered: 30,
  /** Animals, every animalTicks: awake +4; asleep −120, until rested. */
  animalTicks: 40,
  animalAwake: 4,
  animalAsleep: 120,
  /** Hurt while asleep: awake with this much. */
  startled: 3300,
} as const;

/** Structures one can sleep beside, while in fair shape (lifeSleep_fair). */
const SHELTERS = new Set(['base', 'otherShip', 'dwelling']);

export function lifeSleep_tick(state: GameState): void {
  const T = lifeSleep_TUNING;
  const tick = state.header.tick;
  for (const thing of state.things.values()) {
    if (thing.health <= 0 || thing.body !== state.here) continue;
    const type = thingTypes_get(thing.type);
    if (type.key === 'astronaut') {
      if ((tick + thing.id) % T.astronautTicks !== 0) continue;
      const change = lifeSleep_sheltered(state, thing) ? -T.sheltered : thing.asleep ? -T.asleep : T.awake;
      lifeSleep_set(thing, thing.tired + change, T.slow);
    } else if (thing.holder === 0 && thingTypes_isGenerated(thing.type) && !type.tied && type.intelligence >= 2) {
      if ((tick + thing.id) % T.animalTicks !== 0 || gameNature_keeps(state, thing)) continue;
      lifeSleep_set(thing, thing.tired + (thing.asleep ? -T.animalAsleep : T.animalAwake), 0);
    }
  }
}

/** New tiredness; falls asleep when full, wakes once down to `wakeAt`. */
function lifeSleep_set(thing: GameStateThing, tired: number, wakeAt: number): void {
  thing.tired = Math.max(0, Math.min(lifeSleep_TUNING.full, tired));
  if (thing.tired >= lifeSleep_TUNING.full) thing.asleep = 1;
  else if (thing.tired <= wakeAt) thing.asleep = 0;
}

/** Aboard a ship or a dome, or right beside a dome, another ship or a dwelling, in fair shape. */
export function lifeSleep_sheltered(state: GameState, thing: GameStateThing): boolean {
  if (thing.holder !== 0) return thing.slot === gameState_SLOT.aboard && lifeSleep_fair(state.things.get(thing.holder));
  for (const cell of hexGrid_ring(state.grid, thing.cell, 1)) {
    for (const id of gameState_at(state, thing.layer, cell)) {
      const place = state.things.get(id);
      if (place && SHELTERS.has(thingTypes_get(place.type).key) && lifeSleep_fair(place)) return true;
    }
  }
  return false;
}

/** A ship by its life support, the others by their health: at least half. */
function lifeSleep_fair(place: GameStateThing | undefined): boolean {
  if (!place) return false;
  return gameShipDevices_isShip(place) ? gameShipDevices_works(place, 'lifeSupport') : place.health * 2 >= thingTypes_get(place.type).maxHealth;
}

/** A blow wakes it. */
export function lifeSleep_wake(thing: GameStateThing): void {
  if (!thing.asleep) return;
  thing.asleep = 0;
  thing.tired = Math.min(thing.tired, lifeSleep_TUNING.startled);
}

/** A hop's ticks for someone this tired: up to twice as many. */
export function lifeSleep_hopTicks(thing: GameStateThing, ticks: number): number {
  const over = thing.tired - lifeSleep_TUNING.slow;
  return over <= 0 ? ticks : ticks + Math.floor((ticks * over) / (lifeSleep_TUNING.full - lifeSleep_TUNING.slow));
}
