// @file An ecosystem's packs are the game's packs: its members of level 2 and up carry one pack number, so what the crew does to one of them reaches all (lifeOpinion), as what the ecosystem does to it already does.
import type { GameNatureWeb } from './gameNature';
import type { GameState, GameStateThing } from './gameState';
import { lifeOpinion_copy, lifeOpinion_merge } from './lifeOpinion';

/** After a step: whoever left a pack goes with a copy of what it thinks, whoever came in adds its own. */
export function gameNaturePacks_follow(state: GameState, web: GameNatureWeb): void {
  const { eco, things } = web;
  const { packs } = eco;
  const numbers = new Map<number, number>();
  const taken = new Set<number>();
  const members: [GameStateThing, number][] = [];
  for (let slot = 0; slot < eco.top; slot++) {
    const thing = things[slot] && eco.kind[slot] >= 0 ? state.things.get(things[slot]) : undefined;
    if (!thing || eco.egg[slot] || eco.species[eco.kind[slot]].rooted) continue;
    // Below level 2 each thinks for itself, in a pack or not.
    const pack = eco.species[eco.kind[slot]].level >= 2 ? packs.of[slot] : -1;
    members.push([thing, pack]);
    // The number a pack had goes on: the first member that has one no other pack took.
    if (pack < 0 || !thing.pack || numbers.has(pack) || taken.has(thing.pack)) continue;
    numbers.set(pack, thing.pack);
    taken.add(thing.pack);
  }
  for (const [thing, pack] of members) {
    let number = pack < 0 ? 0 : numbers.get(pack);
    if (number === undefined) numbers.set(pack, (number = state.header.nextId++));
    if (thing.pack === number) continue;
    if (thing.pack) lifeOpinion_copy(state, thing.pack, thing.id);
    if (number) lifeOpinion_merge(state, thing.id, number, number);
    thing.pack = number;
  }
}
