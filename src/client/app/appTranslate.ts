// @file Alien words as the local player gets them now: under a "translation:" header with a working translator, else as gibberish. Asked each frame, so taking the helmet off changes what is being said.
import type { GameState } from '../game/gameState';
import { gameMeet_name } from '../game/gameMeet';
import { gameTranslate_heard } from '../game/gameTranslate';
import { uiPhrases_garble } from '../ui/uiPhrases';
import { uiText_t } from '../ui/uiText';
import { appFlight_myId } from './appFlight';

/** `header`: '' for words that needed no translator, or that none translated. */
export function appTranslate_words(state: GameState, speakerId: number, text: string): { header: string; text: string } {
  const heard = gameTranslate_heard(state, state.players.get(appFlight_myId())?.thingId ?? 0, speakerId);
  return { header: heard === 'translated' ? uiText_t('translation') : '', text: heard === 'garbled' ? uiPhrases_garble(text, appTranslate_names(state, speakerId)) : text };
}

/** Names need no translator: the speaker's own and the players'. */
function appTranslate_names(state: GameState, speakerId: number): string[] {
  const speaker = state.things.get(speakerId);
  return [speaker ? gameMeet_name(state, speaker) : '', ...[...state.players.values()].map((p) => p.name)];
}
