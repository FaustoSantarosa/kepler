// @file The player crew: which astronauts belong to it (players and NPC crew mates alike), and the NPC mates' names.
//
// Crew = an astronaut of group 0 (thing.species), with a player or not (LIFE.md §14). Every crew astronaut has a suit
// record (other missions' people have none), so the crew is found through the suits.
import type { GameState, GameStateThing } from './gameState';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import { thingTypes_get } from './thingTypes';

/** NPC crew mates (?npc=<n>): at most this many. */
export const gameCrew_MAX_NPC = 8;

const NAMES = ['Ada', 'Bruno', 'Cleo', 'Dario', 'Edda', 'Fermín', 'Gala', 'Hugo', 'Iris', 'Jonás', 'Kira', 'Leo'];

/** Whether a thing is an astronaut of the player crew, player or NPC. */
export function gameCrew_is(thing: GameStateThing | undefined): boolean {
  return !!thing && thing.species === 0 && thingTypes_get(thing.type).key === 'astronaut';
}

/** Every crew astronaut (dead ones too), in the order they joined. */
export function gameCrew_list(state: GameState): GameStateThing[] {
  const list: GameStateThing[] = [];
  for (const id of state.suits.keys()) {
    const thing = state.things.get(id);
    if (thing && gameCrew_is(thing)) list.push(thing);
  }
  return list;
}

/** Whether a player plays this astronaut. */
export function gameCrew_isPlayer(state: GameState, id: number): boolean {
  for (const player of state.players.values()) if (player.thingId === id) return true;
  return false;
}

/** The number an NPC mate keeps in thing.value: 1 + its place in the names, a different one for each. */
export function gameCrew_nameValue(state: GameState, index: number): number {
  return 1 + ((gameRandom_below(NAMES.length, state.header.seed, 0, 0, gameRandom_PURPOSE.crew) + index) % NAMES.length);
}

/** A crew astronaut's name: the player's, or the NPC mate's. '' when it is not of the crew. */
export function gameCrew_name(state: GameState, id: number): string {
  for (const player of state.players.values()) if (player.thingId === id) return player.name;
  const thing = state.things.get(id);
  return thing && gameCrew_is(thing) ? (NAMES[thing.value - 1] ?? NAMES[0]) : '';
}
