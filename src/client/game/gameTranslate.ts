// @file Whose words are alien, and whether a listener's translator puts them into theirs (user 2026-12-27): it is in the helmet, so without one, or with a broken one, they are gibberish.
import { gameCast_ALIEN } from './gameCast';
import type { GameState, GameStateThing } from './gameState';
import { gameTales_isAlien } from './gameTales';
import { gameView_TRANSLATOR } from './gameView';
import { thingTypes_get, thingTypes_isGenerated } from './thingTypes';

/** How a listener gets someone's words: as they are said, through the translator, or not at all. */
export type GameTranslateHeard = 'plain' | 'translated' | 'garbled';

export function gameTranslate_heard(state: GameState, listenerThingId: number, speakerThingId: number): GameTranslateHeard {
  const speaker = state.things.get(speakerThingId);
  if (!speaker || !gameTranslate_isAlien(state, speaker)) return 'plain';
  const suit = state.suits.get(listenerThingId);
  return suit?.helmetOn === 1 && (suit.instruments & gameView_TRANSLATOR) === 0 ? 'translated' : 'garbled';
}

/** Alien species, their robots, and what they wrote or recorded. Human missions, the crew's robot and the ship speak plainly. */
function gameTranslate_isAlien(state: GameState, speaker: GameStateThing): boolean {
  if (thingTypes_isGenerated(speaker.type) || gameTales_isAlien(state, speaker)) return true;
  return thingTypes_get(speaker.type).key === 'otherRobot' && speaker.species >= gameCast_ALIEN;
}
