// @file The player crew: which astronauts belong to it (players and NPC crew mates alike), and the NPC mates' names.
//
// Crew = an astronaut of group 0 (thing.species), with a player or not (LIFE.md §14). Every crew astronaut has a suit
// record (other missions' people have none), so the crew is found through the suits.
import type { GameState, GameStateThing } from './gameState';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import { thingTypes_get } from './thingTypes';
import { crewColors_of } from '../../shared/crewColors';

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

/** Crew astronauts and the crew robot, alive. */
export function gameCrew_mates(state: GameState): GameStateThing[] {
  const list = gameCrew_list(state).filter((t) => t.health > 0);
  for (const t of state.things.values()) if (t.health > 0 && thingTypes_get(t.type).key === 'robot') list.push(t);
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

/**
 * A crew member's color (crewColors): players by seat (their place among the crew's players, the host first), NPC
 * mates by their place among the NPCs, the crew robot its own. '' for anyone else.
 */
export function gameCrew_color(state: GameState, id: number): string {
  const thing = state.things.get(id);
  if (!thing) return '';
  if (thingTypes_get(thing.type).key === 'robot') return crewColors_of(-1, -1);
  if (!gameCrew_is(thing)) return '';
  let seat = 0;
  let npc = 0;
  for (const mate of gameCrew_list(state)) {
    const player = gameCrew_isPlayer(state, mate.id);
    if (mate.id === id) return player ? crewColors_of(seat, -1) : crewColors_of(-1, npc);
    if (player) seat++;
    else npc++;
  }
  return '';
}
