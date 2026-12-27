// @file The words of the told history (story/chronicleTell) for a line of a teller, in a language: made once per history.
import { chronicleClue_thanks } from '../story/chronicleClue';
import type { ChronicleTellLang, ChronicleTellStory } from '../story/chronicleTell';
import { chronicleTell_all } from '../story/chronicleTell';
import { gamePast_CONFIG, gamePast_chronicle } from './gamePast';
import type { GameState } from './gameState';

/** The last history asked for, in each language asked. */
let cache: { run: unknown; stories: Partial<Record<ChronicleTellLang, ChronicleTellStory[]>> } = { run: null, stories: {} };

/** Line 0 = its greeting, then one per event it knows, then its offer; '' = nothing to say there. */
export function gameTalesText_line(state: GameState, teller: number, line: number, lang: ChronicleTellLang): string {
  const story = gameTalesText_story(state, teller, lang);
  if (!story) return '';
  if (story.teller.errand && line === 1) return chronicleClue_thanks(story.teller, lang === 'es' ? 1 : 0); // it is done (gameErrand)
  return line === 0 ? story.greeting : (story.lines[line - 1]?.text ?? (line === story.lines.length + 1 ? (story.offer?.text ?? '') : ''));
}

/** A book's title; '' for whatever has none. */
export function gameTalesText_title(state: GameState, teller: number, lang: ChronicleTellLang): string {
  return gameTalesText_story(state, teller, lang)?.title ?? '';
}

function gameTalesText_story(state: GameState, teller: number, lang: ChronicleTellLang): ChronicleTellStory | undefined {
  const run = gamePast_chronicle(state.system, state.past);
  if (cache.run !== run) cache = { run, stories: {} };
  return (cache.stories[lang] ??= chronicleTell_all(gamePast_CONFIG, run, lang))[teller];
}
