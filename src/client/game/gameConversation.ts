// @file Who is in a conversation with whom (suit.talkWith): whoever is talked to stays where it is and does nothing else, and being hurt or falling asleep ends it. What is said, and the keys in it: gameTalk.
//
// Only data, so that every mind (life*, gameNatureThings) and the rules may ask without importing what is said.
import type { GameState, GameStateSuit, GameStateThing } from './gameState';

/** Whether a player is talking with this one now: it waits for the next question. */
export function gameConversation_holds(state: GameState, thing: GameStateThing): boolean {
  for (const suit of state.suits.values()) if (suit.talkWith === thing.id) return true;
  return false;
}

/** Whether it is in a conversation, asking or answering. */
export function gameConversation_in(state: GameState, thing: GameStateThing): boolean {
  return !!state.suits.get(thing.id)?.talkWith || gameConversation_holds(state, thing);
}

/** Whom this astronaut talks with; undefined when with nobody (or it is gone). */
export function gameConversation_partner(state: GameState, astroId: number): GameStateThing | undefined {
  const id = state.suits.get(astroId)?.talkWith ?? 0;
  return id ? state.things.get(id) : undefined;
}

/** Out of it. The walk is latched again from the keys held, as if just pressed. */
export function gameConversation_leave(suit: GameStateSuit): void {
  suit.talkWith = suit.talkTeller = suit.talkLine = suit.walkKeys = 0;
}

/** Ends every conversation this one is in, asking or answering. */
export function gameConversation_end(state: GameState, thing: GameStateThing): void {
  for (const suit of state.suits.values()) if (suit.talkWith && (suit.talkWith === thing.id || suit.thingId === thing.id)) gameConversation_leave(suit);
}
