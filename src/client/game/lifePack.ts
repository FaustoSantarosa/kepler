// @file Packs: individuals of level 2+ of one group near each other share one list of opinions (LIFE.md §13).
//
// thing.pack = the pack's number (0 = alone), taken from the same counter as thing ids so it is never one of them.
// Every checkTicks, staggered by id: alone or in a pack, it joins its own kind within joinRings (two lists become one,
// each side counting half); in a pack with no member within leaveRings, it leaves with a copy of the list. The gap
// between the two distances keeps the edge from flickering. Players are not in packs.
import type { GameState, GameStateThing } from './gameState';
import { gameState_at } from './gameState';
import { gameNature_keeps } from './gameNature';
import { gameCrew_isPlayer } from './gameCrew';
import { hexGrid_ring } from './hexGrid';
import { lifeOpinion_copy, lifeOpinion_group, lifeOpinion_merge, lifeOpinion_sweep } from './lifeOpinion';
import { thingTypes_get, thingTypes_isGenerated } from './thingTypes';

export const lifePack_TUNING = { checkTicks: 40, joinRings: 2, leaveRings: 4, sweepTicks: 1200 } as const;

/** Whether a thing can be in a pack: a living animal of level 2+, or another human who is not a player. */
export function lifePack_can(state: GameState, thing: GameStateThing): boolean {
  if (thing.health <= 0 || thing.holder !== 0) return false;
  const type = thingTypes_get(thing.type);
  if (type.key === 'astronaut') return !gameCrew_isPlayer(state, thing.id);
  return thingTypes_isGenerated(thing.type) && type.intelligence >= 2;
}

export function lifePack_tick(state: GameState): void {
  const T = lifePack_TUNING;
  const tick = state.header.tick;
  for (const thing of state.things.values()) {
    if ((tick + thing.id) % T.checkTicks !== 0 || thing.body !== state.here || !lifePack_can(state, thing) || gameNature_keeps(state, thing)) continue; // an ecosystem's packs: gameNaturePacks
    lifePack_check(state, thing);
  }
  if (tick % T.sweepTicks === 0) lifeOpinion_sweep(state);
}

function lifePack_check(state: GameState, thing: GameStateThing): void {
  const T = lifePack_TUNING;
  if (thing.pack && !lifePack_near(state, thing, T.leaveRings, (kin) => kin.pack === thing.pack)) {
    lifeOpinion_copy(state, thing.pack, thing.id);
    thing.pack = 0;
  }
  const kin = lifePack_near(state, thing, T.joinRings, (other) => other.pack === 0 || other.pack !== thing.pack);
  if (kin) lifePack_join(state, thing, kin);
}

/** Two loners, a loner and a pack, or two packs become one pack. */
function lifePack_join(state: GameState, a: GameStateThing, b: GameStateThing): void {
  const packs = [a.pack, b.pack].filter((p) => p > 0);
  const pack = packs.length ? Math.min(...packs) : state.header.nextId++;
  const [first, second] = [a.pack || a.id, b.pack || b.id];
  lifeOpinion_merge(state, first, second, pack);
  const gone = packs.find((p) => p !== pack);
  if (gone) for (const thing of state.things.values()) if (thing.pack === gone) thing.pack = pack;
  a.pack = b.pack = pack;
}

/** The first of its own kind within `rings` (nearest cells first) that passes the test. */
function lifePack_near(state: GameState, thing: GameStateThing, rings: number, test: (kin: GameStateThing) => boolean): GameStateThing | undefined {
  const group = lifeOpinion_group(thing);
  for (const cell of hexGrid_ring(state.grid, thing.cell, rings)) {
    for (const id of gameState_at(state, thing.layer, cell)) {
      const kin = state.things.get(id);
      if (kin && kin.id !== thing.id && lifeOpinion_group(kin) === group && lifePack_can(state, kin) && test(kin)) return kin;
    }
  }
  return undefined;
}
