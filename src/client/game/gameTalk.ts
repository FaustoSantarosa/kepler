// @file Talking to whoever is near (a player's `talk` action, gameActions): aliens, other humans, NPC crew mates, other missions' robots and records say something only when asked; only the crew's own robot speaks up by itself.
//
// Asking starts a conversation (suit.talkWith, decision 0108): the player neither moves nor turns, whoever is asked waits
// (gameConversation), and the keys are its own: J one line back ("Sorry, what?"), K on, L leaves it;
// J is there only with a line before, K only with one to come. Whoever has a part of
// the history to tell gives its next line (gameTales), one per press; the rest answer with a phrase for how they are and
// what they feel for the crew. Whoever is not of the crew first asks who one is and says who it is (gameMeet, decision 0124). A record told to its end starts again; robots with nothing left to tell are not offered.
// suit.talkTeller = 1 + the teller whose line was said last (0 = a phrase, below 0 = its first words), talkLine = that line (or the phrase).
import { peerProtocol_KEY } from '../../shared/peerProtocol';
import { gameBoss_silences } from './gameBoss';
import { gameColony_isNpc } from './gameColony';
import { gameConversation_end, gameConversation_leave, gameConversation_partner } from './gameConversation';
import { gameCrew_is, gameCrew_isPlayer } from './gameCrew';
import { gameErrand_open } from './gameErrand';
import { gameEvents_KIND } from './gameEvents';
import type { GameState, GameStatePlayer, GameStateSuit, GameStateThing } from './gameState';
import { gameMeet_STAGE, gameMeet_answer, gameMeet_start } from './gameMeet';
import { gameState_event } from './gameState';
import { gameTales_again, gameTales_beside, gameTales_isBook, gameTales_next, gameTales_repeat, gameTales_step, gameTales_tell, gameTales_told, gameTales_worded } from './gameTales';
import { hexGrid_ring } from './hexGrid';
import { lifeBrain_phrase } from './lifeBrain';
import { lifeHumans_answer } from './lifeHumans';
import { lifeMind_TUNING } from './lifeMind';
import config from './lifeNpc.config.json';
import { lifeOpinion_felt } from './lifeOpinion';
import { lifeRelations_species } from './lifeRelations';
import { lifeWalk_faceToward } from './lifeWalk';
import { thingTypes_get } from './thingTypes';

/** Pushed farther apart than this (cells) they no longer hear each other. */
const HEARS = config.astronauts.actions.talk.reach + 1;

/** What the key says for this one ('' = it is not talked to): talk, or listen / read for whoever has a line of the history. */
export function gameTalk_offer(state: GameState, thing: GameStateThing): '' | 'talk' | 'listen' | 'read' {
  if (thing.health <= 0 || thing.asleep || thing.holder !== 0 || thing.called < 0) return '';
  if (gameTales_next(state, thing) >= 0) return gameTales_isBook(state, thing) ? 'read' : 'listen';
  if (gameTales_again(state, thing) >= 0) return gameTales_isBook(state, thing) ? 'read' : 'listen';
  return gameTalk_chats(state, thing) ? 'talk' : '';
}

/** Someone who means harm: with something in hand one defends oneself instead of talking. */
export function gameTalk_isHostile(state: GameState, thing: GameStateThing): boolean {
  return (gameColony_isNpc(thing) || gameTalk_isAlien(state, thing)) && lifeOpinion_felt(state, thing, 0) <= lifeMind_TUNING.attackBelow;
}

/** Starts a conversation: both turn to each other, and its first line. */
export function gameTalk_start(state: GameState, astro: GameStateThing, thing: GameStateThing): void {
  const suit = state.suits.get(astro.id);
  if (!suit || !gameTalk_offer(state, thing)) return;
  if (thingTypes_get(thing.type).key !== 'record') thing.facing = lifeWalk_faceToward(state, thing, astro.cell);
  gameConversation_leave(suit);
  suit.talkWith = thing.id;
  if (gameMeet_start(state, suit, thing) || gameTalk_next(state, suit, thing)) return;
  const again = gameTales_again(state, thing);
  if (again < 0) return gameTalk_chat(state, suit, thing);
  suit.talkTeller = again + 1; // a record read to its end: from its first page
  suit.talkLine = Math.max(0, gameTales_worded(state, again, 0));
  gameTales_repeat(state, thing, again, suit.talkLine);
}

/** One tick of a player's conversation, from its keys. False when there is none (or it just ended by itself): the player acts as usual. */
export function gameTalk_control(state: GameState, player: GameStatePlayer, astro: GameStateThing, suit: GameStateSuit): boolean {
  if (!suit.talkWith) return false;
  const thing = gameConversation_partner(state, astro.id);
  if (!thing || !gameTalk_lasts(state, astro, thing)) {
    gameConversation_end(state, astro);
    return false;
  }
  suit.airTicks = -2; // the L that leaves is not a jump: it counts for nothing until released (gameControls)
  const pressed = player.keys & ~player.prevKeys;
  if (pressed & peerProtocol_KEY.jump) gameConversation_leave(suit);
  else if (pressed & peerProtocol_KEY.leftHand) gameTalk_back(state, suit, thing);
  else if (pressed & peerProtocol_KEY.rightHand) gameTalk_on(state, suit, thing);
  return true;
}

function gameTalk_lasts(state: GameState, astro: GameStateThing, thing: GameStateThing): boolean {
  if (thing.health <= 0 || thing.asleep || astro.asleep || thing.holder !== 0 || thing.exchange !== 0 || astro.exchange !== 0) return false;
  return thing.body === astro.body && thing.layer === astro.layer && hexGrid_ring(state.grid, astro.cell, HEARS).includes(thing.cell);
}

/** K: who the player is, then the history, or a phrase if there is none. */
function gameTalk_on(state: GameState, suit: GameStateSuit, thing: GameStateThing): void {
  if (suit.talkTeller === gameMeet_STAGE.ask) return gameMeet_answer(state, suit, thing);
  if (!gameTalk_next(state, suit, thing) && suit.talkTeller < 0 && gameTalk_chats(state, thing)) gameTalk_chat(state, suit, thing);
}

/** Its next line, already told or not. False when there is none: nothing is said. */
function gameTalk_next(state: GameState, suit: GameStateSuit, thing: GameStateThing): boolean {
  const next = gameTalk_ahead(state, suit, thing);
  if (!next) return false;
  suit.talkTeller = next.teller + 1;
  suit.talkLine = next.line;
  if (next.told) gameTales_repeat(state, thing, next.teller, next.line);
  else gameTales_tell(state, thing, next.teller);
  return true;
}

/** What it answers when it has nothing to tell. */
function gameTalk_chat(state: GameState, suit: GameStateSuit, thing: GameStateThing): void {
  const asks = gameErrand_open(state, thing);
  if (asks >= 0 && !gameTalk_isHostile(state, thing)) { // what its people still waits for, again
    [suit.talkTeller, suit.talkLine] = [asks + 1, 0];
    return gameTales_repeat(state, thing, asks, 0);
  }
  suit.talkTeller = 0;
  suit.talkLine = gameTalk_isAlien(state, thing) ? lifeBrain_phrase(state, thing) : lifeHumans_answer(state, thing);
  gameState_event(state, gameEvents_KIND.say, thing.id, suit.talkLine);
}

/** One line back; nothing when there is none. */
function gameTalk_back(state: GameState, suit: GameStateSuit, thing: GameStateThing): void {
  const last = gameTalk_behind(state, suit, thing);
  if (!last) return;
  suit.talkTeller = last.teller + 1;
  suit.talkLine = last.line;
  gameTales_repeat(state, thing, last.teller, last.line);
}

/** The line before the last one said; null = none (the first line of all, or a phrase). */
function gameTalk_behind(state: GameState, suit: GameStateSuit, thing: GameStateThing): { teller: number; line: number } | null {
  const now = suit.talkTeller - 1;
  if (now < 0) return null;
  const line = gameTales_worded(state, now, suit.talkLine - 1, -1);
  if (line >= 0) return { teller: now, line };
  const teller = gameTales_beside(state, thing, now, -1);
  return teller < 0 ? null : { teller, line: gameTales_worded(state, teller, gameTales_told(state, teller) - 1, -1) };
}

/** The line of the history that comes next in this conversation; null = none. */
function gameTalk_ahead(state: GameState, suit: GameStateSuit, thing: GameStateThing): { teller: number; line: number; told: boolean } | null {
  const now = suit.talkTeller - 1;
  if (now >= 0) {
    const line = gameTales_worded(state, now, suit.talkLine + 1);
    if (line >= 0 && line < gameTales_told(state, now)) return { teller: now, line, told: true };
    const after = gameTales_beside(state, thing, now, 1);
    if (after >= 0) return { teller: after, line: gameTales_worded(state, after, 0), told: true };
  }
  const teller = gameTales_next(state, thing);
  return teller < 0 ? null : { teller, line: gameTales_worded(state, teller, gameTales_told(state, teller)), told: false };
}

/** Whether J has a line to go back to in this conversation. */
export function gameTalk_hasBack(state: GameState, suit: GameStateSuit): boolean {
  const thing = state.things.get(suit.talkWith);
  return !!thing && gameTalk_behind(state, suit, thing) !== null;
}

/** What J and L say in this conversation (ui/uiText verb_…): things are not spoken to. */
export function gameTalk_words(state: GameState, suit: GameStateSuit): { back: string; leave: string } {
  const thing = state.things.get(suit.talkWith);
  if (!thing || thingTypes_get(thing.type).key !== 'record') return { back: 'talkBack', leave: 'talkBye' };
  return { back: gameTales_isBook(state, thing) ? 'talkBackPage' : 'talkBackEntry', leave: 'talkClose' };
}

/** What K says in this conversation (ui/uiText verb_…): by whether the next thing told happened after or before the last one; '' = that was the last line. */
export function gameTalk_ask(state: GameState, suit: GameStateSuit): string {
  const thing = state.things.get(suit.talkWith);
  if (suit.talkTeller === gameMeet_STAGE.ask) return 'talkName';
  const next = thing && gameTalk_ahead(state, suit, thing);
  if (!next) return thing && suit.talkTeller < 0 && gameTalk_chats(state, thing) ? 'talkHow' : '';
  if (suit.talkTeller < 0) return 'talkTell';
  return next.teller === suit.talkTeller - 1 ? gameTales_step(state, next.teller, suit.talkLine, next.line) : 'talkMore';
}

/** Whoever answers even with nothing to tell. */
function gameTalk_chats(state: GameState, thing: GameStateThing): boolean {
  return gameTalk_isHuman(state, thing) || gameTalk_isAlien(state, thing);
}

function gameTalk_isHuman(state: GameState, thing: GameStateThing): boolean {
  return gameColony_isNpc(thing) || (gameCrew_is(thing) && !gameCrew_isPlayer(state, thing.id));
}

function gameTalk_isAlien(state: GameState, thing: GameStateThing): boolean {
  const species = lifeRelations_species(state, thing);
  return species?.intelligence === 3 && thingTypes_get(thing.type).key !== 'egg' && !gameBoss_silences(state, thing);
}
