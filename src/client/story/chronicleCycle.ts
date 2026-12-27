// @file How the life of a CB works, in the words of who explains it (user 2026-12-27, decision 0107): books of religion or alchemy (myths), treatises (early science), and a robot that says it is science. The facts are the same for all: the CB's own food web (ChronicleTypesCycle).
import type { ChronicleTalkPick } from './chronicleTalk';
import texts from './chronicleCycle.json';
import { chronicleNames_alien } from './chronicleNames';
import type { ChronicleTypesCycle, ChronicleTypesTeller } from './chronicleTypes';
import type { ChronicleWordsRef, ChronicleWordsSpeaker } from './chronicleWords';
import { chronicleWords_people, chronicleWords_place, chronicleWords_quote, chronicleWords_sentences, chronicleWords_species } from './chronicleWords';

type Text = string[];

const PAGES = ['plants', 'grazers', 'hunter', 'dead', 'waste'] as const;
/** After its title or opening (line 0). */
export const chronicleCycle_PAGES = PAGES.length;

const SETS = texts.sets as unknown as Record<string, Record<string, Text[]>>;
/** By ingredient: in science, early science and myths. */
const MATTER = texts.matter as unknown as Record<string, Text[]>;
const ASK = texts.ask as unknown as Record<string, Text[]>;

/** The last line a teller has: its last page, or its offer after what it knows. */
export function chronicleCycle_last(teller: ChronicleTypesTeller): number {
  return teller.cycle ? chronicleCycle_PAGES : teller.clue ? 4 : teller.errand ? 0 : teller.knows.length + 1;
}

export interface ChronicleCycleStory {
  greeting: string;
  lines: { event: number; ask: string; text: string; act: string; answers: string[] }[];
}

export function chronicleCycle_story(s: ChronicleWordsSpeaker, cycle: ChronicleTypesCycle, pick: ChronicleTalkPick, dice: (n: number) => number, refs: ChronicleWordsRef[]): ChronicleCycleStory {
  const { teller, l } = s;
  const book = teller.kind === 'treatise';
  const set = SETS[!book ? 'lesson' : teller.tech > 0 ? 'treatise' : dice(2) ? 'religion' : 'alchemy'];
  const words = chronicleCycle_words(s, cycle, refs);
  const chronicleCycle_say = (list: Text[]): string => chronicleCycle_fill((pick(list, dice) ?? list[0])[l], words, l);
  const title = book ? `${chronicleWords_quote(chronicleCycle_say(set.title), l)}. ` : '';
  const { waste, steps } = cycle;
  const lines = PAGES.map((page, i) => {
    const key = page === 'waste' ? (!waste ? 'none' : waste.gas ? 'air' : 'ground') : page === 'hunter' && steps[2].people === teller.who ? 'hunterUs' : page;
    let text = `${chronicleCycle_say(set[key])}.`;
    const lost = steps.filter((step) => step.lost).map((_, k, all) => chronicleWords_species(all[k].name, steps.indexOf(all[k]), l));
    // A book was written before; a robot keeps its data up to date.
    if (!book && page === 'waste' && lost.length) text += ` ${chronicleCycle_fill(texts.lost[l], { x: lost.join([' and ', ' ni '][l]) }, l)}.`;
    return { event: -1, ask: ASK[teller.kind][Math.min(1, i)][l], text: chronicleWords_sentences(text, l), act: '', answers: [] };
  });
  return { greeting: chronicleWords_sentences(`${title}${chronicleCycle_say(set.opening)}.`, l), lines };
}

function chronicleCycle_words(s: ChronicleWordsSpeaker, cycle: ChronicleTypesCycle, refs: ChronicleWordsRef[]): Record<string, string> {
  const { teller, run, l } = s;
  const people = chronicleWords_people(teller);
  const cb = chronicleWords_place(s, teller.body, refs);
  const world = people && teller.body ? chronicleNames_alien(run.seed, String(people.facts.name), teller.body.id) : cb;
  refs.push({ word: world, who: teller.body });
  const words: Record<string, string> = { cb, world };
  const chronicleCycle_matter = (key: string): string => MATTER[key][2 - teller.tech][l];
  'pgh'.split('').forEach((key, i) => {
    const { name, body } = cycle.steps[i];
    words[key] = chronicleWords_species(name, i, l);
    words[`${key}m`] = chronicleCycle_matter(cycle.steps[i].main);
    words[`${key}u`] = body.map(([matter, n], k) => `${n} ${k ? '' : [n === 1 ? 'unit ' : 'units ', n === 1 ? 'unidad ' : 'unidades '][l]}${['of', 'de'][l]} ${chronicleCycle_matter(matter)}`).join([' and ', ' y '][l]);
  });
  if (cycle.waste) Object.assign(words, { w: chronicleCycle_matter(cycle.waste.matter), x: words['pgh'[cycle.waste.by]] });
  return words;
}

function chronicleCycle_fill(text: string, words: Record<string, string>, l: number): string {
  const said = text.replace(/\{(\w+)\}/g, (_, key: string) => words[key] ?? '');
  return l ? said.replace(/\b(de|a) el /g, '$1l ') : said;
}
