// @file The living ecosystems of a flight (decision 0086): every CB's goes on in numbers, a step each 2 s, also where nobody is; on the planets with crew each animal, egg and plant of it is a thing of the game.
//
// Host only. The ecology decides where they go, what they eat and when they breed and die; what the game does to a
// thing (killed, carried, pushed, taken to another planet) goes back to it before its next step. Seeds, spores, the
// dead and what lies on the ground are only drawn (gameNatureGround; bodies: the event `body`).
//
// Everywhere else (guests, saves) only `digests` are kept: a new host wakes them up and finds its things again.
import type { EcoState } from './ecoState';
import { ecoState_make } from './ecoState';
import { ecoActs_airOf } from './ecoActs';
import { ecoDigest_read, ecoDigest_write } from './ecoDigest';
import { ecoPlace_make } from './ecoPlace';
import { ecoRules_CONFIG } from './ecoRules';
import { ecoStep_run } from './ecoStep';
import { gameNatureThings_after, gameNatureThings_before } from './gameNatureThings';
import { gamePlanets_enter, gamePlanets_simulated } from './gamePlanets';
import { gameRoom_mark } from './gameRoom';
import type { GameState, GameStateThing } from './gameState';
import { gameState_skyTick } from './gameState';
import { lifeNature_of } from './lifeNature';
import { lifeRelations_species } from './lifeRelations';
import type { LifeSpeciesDef } from './lifeSpecies';
import type { WorldBodyGameAir } from './worldBodyGame';
import { worldBodyGame_first, worldBodyGame_setAirs } from './worldBodyGame';
import { thingTypes_isGenerated } from './thingTypes';

/** One CB's ecosystem at work, and the thing of each slot (0 = none) with the serial it was made for. */
export interface GameNatureWeb {
  eco: EcoState;
  things: Int32Array;
  serials: Int32Array;
  /** By slot: the last step in which it stays where it is, busy (gameNatureActs). */
  busy: Int32Array;
}

export interface GameNature {
  /** Airs that are no longer the CB's first, by body index. */
  airs: Map<number, WorldBodyGameAir>;
  /** The ecosystems as last written down, by body index; a CB with life and none here is at its first minute. */
  digests: Map<number, Uint8Array>;
  /** Those awake (host only). */
  live: Map<number, GameNatureWeb>;
  /** By teller of the history (its place in the list): how much it has told (gameTales). */
  told: Map<number, number>;
  /** No line is told before this tick. */
  quiet: number;
}

export function gameNature_new(digests: ReadonlyMap<number, Uint8Array> = new Map(), airs: ReadonlyMap<number, WorldBodyGameAir> = new Map()): GameNature {
  return { airs: new Map(airs), digests: new Map(digests), live: new Map(), told: new Map(), quiet: 0 };
}

/** Whether a thing is kept by the ecosystem of its planet: of its species at home, or of a people whose settlers there lived through the past. */
export function gameNature_keeps(state: GameState, thing: GameStateThing, species: LifeSpeciesDef | undefined = thingTypes_isGenerated(thing.type) ? lifeRelations_species(state, thing) : undefined): boolean {
  if (!state.nature || !species) return false;
  return species.home === thing.body - 1 ? species.nature !== undefined : gameNature_settled(state, species, thing.body - 1);
}

/** Whether a people that is not from a body lives there as part of its ecosystem (a flight without a past has only visitors). */
export function gameNature_settled(state: GameState, species: LifeSpeciesDef, body: number): boolean {
  return !!state.past && !!species.societies && species.home !== body && species.visits.includes(body);
}

/** Wakes a CB's ecosystem up (null: no life there). Things it does not know are taken in by gameNatureThings_before. */
function gameNature_web(state: GameState, body: number): GameNatureWeb | null {
  const nature = state.nature!;
  const known = nature.live.get(body);
  if (known) return known;
  const species = lifeNature_of(state.system, body);
  const digest = nature.digests.get(body);
  // A CB without life of its own can still have settlers.
  const place = species.length || digest?.length ? ecoPlace_make(state.system, body) : null;
  if (!place) return null;
  const read = digest?.length ? ecoDigest_read(place, species, digest) : null;
  const eco = read?.state ?? ecoState_make(place, species);
  const things = read?.things ?? new Int32Array(eco.kind.length);
  const web = { eco, things, serials: Int32Array.from(eco.serial), busy: new Int32Array(eco.kind.length).fill(-1) };
  nature.live.set(body, web);
  return web;
}

/** Wakes the entered planet's ecosystem up without showing it: what is put there next keeps off its plants (gameRoom). */
export function gameNature_wake(state: GameState): void {
  if (state.nature) gameNature_web(state, state.planet.bodyIndex);
}

/** The entered planet's ecosystem as things: made, moved and removed until they say the same as it. */
export function gameNature_show(state: GameState): void {
  const web = state.nature && gameNature_web(state, state.planet.bodyIndex);
  if (!web) return;
  gameNatureThings_before(state, web);
  gameNatureThings_after(state, web);
}

/** Each tick: one step for the CBs whose turn it is. */
export function gameNature_tick(state: GameState): void {
  if (!state.nature) return;
  const every = ecoRules_CONFIG.time.stepTicks;
  let simulated: number[] | null = null;
  for (const { index: body, kind } of state.system.bodies) {
    if (kind === 'star' || (state.header.tick + body * 7) % every !== 0 || state.header.destroyed & (1 << body)) continue;
    const web = gameNature_web(state, body);
    if (!web) continue;
    simulated ??= gamePlanets_simulated(state);
    const here = simulated.includes(body + 1);
    if (here) {
      gamePlanets_enter(state, body + 1);
      gameNatureThings_before(state, web);
    }
    gameRoom_mark(state, web.eco, body);
    web.eco.sky = gameState_skyTick(state) - web.eco.step * every;
    ecoStep_run(web.eco);
    if (here) gameNatureThings_after(state, web);
    gameNature_air(state, body, web.eco);
  }
}

/** Its air has become another: everything that asks for the CB's air gets the new one. */
function gameNature_air(state: GameState, body: number, eco: EcoState): void {
  const { airs } = state.nature!;
  const first = worldBodyGame_first(state.system, body)?.air ?? 'none';
  const now = ecoActs_airOf(eco);
  if (now === (airs.get(body) ?? first)) return;
  if (now === first) airs.delete(body);
  else airs.set(body, now);
  worldBodyGame_setAirs(state.system, airs);
  const world = state.worlds.get(body + 1);
  if (world) world.planet.air = now;
  if (state.here === body + 1) state.planet.air = now;
}

/** Writes the ecosystems down, for keyframes, saves and copies. Those asleep stay as they were written. */
export function gameNature_digests(nature: GameNature): Map<number, Uint8Array> {
  for (const [body, web] of nature.live) nature.digests.set(body, ecoDigest_write(web.eco, web.things));
  return nature.digests;
}

/** A copy for a throwaway state: its things are not this one's. */
export function gameNature_copy(nature: GameNature): GameNature {
  const digests = new Map<number, Uint8Array>();
  for (const [body, digest] of gameNature_digests(nature)) digests.set(body, digest.slice());
  return gameNature_new(digests, nature.airs);
}
