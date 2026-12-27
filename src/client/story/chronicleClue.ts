// @file The words of whoever leads the crew on (decision 0125): the notes that lie by the ship at every landing and point to another CB, and what a living people asks of strangers. Which, whose and where to: game/gameClue. Words: chronicleClue.json.
import type { ChronicleTalkPick } from './chronicleTalk';
import texts from './chronicleClue.json';
import type { ChronicleCycleStory } from './chronicleCycle';
import { chronicleNames_alien } from './chronicleNames';
import type { ChronicleTypesTeller } from './chronicleTypes';
import type { ChronicleWordsRef, ChronicleWordsSpeaker } from './chronicleWords';
import { chronicleWords_number, chronicleWords_quote, chronicleWords_sentences } from './chronicleWords';

type Text = string[];

const AUTHORS = texts.authors as unknown as Record<string, Record<string, Text[]>>;
const ORES = texts.ores as unknown as Record<string, Text>;
const GIFTS = texts.errands.gifts as unknown as Record<string, Text>;
/** Number of the word a people greets its own with (chronicleNames). */
const WORD = 4242;

/** Pages after the opening: the reason, who lives there, what lies there, and the farewell. */
export const chronicleClue_PAGES = 4;

export function chronicleClue_story(s: ChronicleWordsSpeaker, pick: ChronicleTalkPick, dice: (n: number) => number, refs: ChronicleWordsRef[]): ChronicleCycleStory {
  const { teller, run, l } = s;
  const { clue, errand } = teller;
  const chronicleClue_say = (list: Text[], words: Record<string, string>): string => {
    const said = (pick(list, dice) ?? list[0])[l].replace(/\{(\w+)\}/g, (_, key: string) => words[key] ?? '');
    return chronicleWords_sentences(`${l ? said.replace(/\b([Dd]e|[Aa]) el /g, '$1l ') : said}.`, l);
  };
  if (errand) return { greeting: chronicleClue_say(texts.errands.ask[teller.tech], { ore: ORES[errand.ore][l], gift: GIFTS[errand.gift][l] }), lines: [] };
  if (!clue) return { greeting: '', lines: [] };
  const set = AUTHORS[clue.author];
  const owner = String((clue.people ?? teller.who).facts.name ?? 'Kepler');
  const words = {
    cb: chronicleWords_number(run, teller.body!, l), aim: chronicleWords_number(run, clue.aim, l), who: String(clue.people?.facts.name ?? ''),
    ores: chronicleClue_list(clue.ores.map((key) => ORES[key][l]), l), word: chronicleNames_alien(run.seed, owner, WORD),
  };
  refs.push({ word: words.cb, who: teller.body }, { word: words.aim, who: clue.aim });
  const title = set.title.length ? `${chronicleWords_quote((pick(set.title, dice) ?? set.title[0])[l], l)}. ` : '';
  const pages = [set.reason, clue.people ? set.people : set.empty, clue.ores.length ? set.ores : null, set.farewell];
  const lines = pages.map((page) => ({ event: -1, ask: texts.next[l], text: page ? chronicleClue_say(page, words) : '', act: '', answers: [] }));
  return { greeting: title + chronicleClue_say(set.opening, words), lines };
}

/** What a people says once it has what it asked for. */
export function chronicleClue_thanks(teller: ChronicleTypesTeller, l: number): string {
  return `${texts.errands.thanks[teller.who.id % texts.errands.thanks.length][l]}.`;
}

function chronicleClue_list(items: string[], l: number): string {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} ${['and', 'y'][l]} ${items[items.length - 1]}`;
}
