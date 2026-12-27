// @file What a teller says around the facts (chronicleTalk.json): its greeting to an alien crew, where it knows a thing from, and why it tells it (a deal, a question, a warning, a favor…). Nothing here is a fact.
import type { ChronicleTypesEvent, ChronicleTypesHow } from './chronicleTypes';
import tales from './chronicleTales.json';
import talk from './chronicleTalk.json';
import { chronicleWhen_memory } from './chronicleWhen';
import type { ChronicleWordsRef, ChronicleWordsSpeaker } from './chronicleWords';
import { chronicleWords_met, chronicleWords_part, chronicleWords_people, chronicleWords_quote, chronicleWords_senses, chronicleWords_sentences, chronicleWords_ship } from './chronicleWords';

type Text = string[];

/** Chooses among texts, never one this teller has already said (null when none is left). */
export type ChronicleTalkPick = (list: readonly Text[], dice: (n: number) => number) => Text | null;

interface ChronicleTalkPurpose {
  act: string;
  text: Text;
  cards?: string[];
  kinds?: string[];
  how?: string[];
  tech?: number[];
  /** Only for what happened on another CB, or only on this one. */
  away?: boolean;
  /** Not for who only saw a light in the sky. */
  seen?: boolean;
  /** Only for who has more legs than a human. */
  legs?: boolean;
}

const SOURCES = talk.sources as unknown as Record<string, Text[]>;
const GREETINGS = talk.greetings as unknown as Record<string, Text[]>;
const OPENINGS = talk.openings as unknown as Record<string, Text[]>;
/** Of history books, by level of science. */
const TITLES = talk.titles as unknown as Text[][];
const OFFERS = talk.offers as unknown as Record<string, Text[]>;
const PURPOSES = talk.purposes as unknown as ChronicleTalkPurpose[];
const ORES = tales.ores as unknown as Record<string, Text>;
const USES = talk.uses as unknown as Record<string, Text>;

/** How this people first met humans, if it did: the mission, and how it went. */
export function chronicleTalk_met(s: ChronicleWordsSpeaker): { how: string; mission: ChronicleTypesEvent['who'] | null } {
  const met = chronicleWords_met(s);
  if (met) return { how: met.card === 'metPeople' ? met.option : met.card === 'missionWar' ? 'enemies' : 'friends', mission: met.who };
  const seen = s.teller.knows.some((k) => k.how === 'saw' && s.run.events[k.event].card === 'landing');
  return { how: seen ? 'seen' : `never${s.teller.tech}`, mission: null };
}

export function chronicleTalk_greeting(s: ChronicleWordsSpeaker, pick: ChronicleTalkPick, dice: (n: number) => number, refs: ChronicleWordsRef[]): string {
  const { teller, l } = s;
  const { kind, temper, who } = teller;
  if (kind === 'book' || kind === 'archive') {
    const opening = `${pick(OPENINGS[kind === 'book' ? `book${teller.tech}` : kind], dice)?.[l] ?? ''}.`;
    const title = kind === 'book' ? pick(TITLES[teller.tech], dice)?.[l].replace('{who}', String(who.facts.name)) : '';
    return title ? `${chronicleWords_quote(title, l)}. ${opening}` : opening;
  }
  if (!['people', 'robot', 'astronaut', 'immortal', 'blackBox', 'deadRobot'].includes(kind)) return '';
  const said: (Text | null | undefined)[] = [];
  const words: Record<string, string> = {};
  if (kind === 'people') {
    const { how, mission } = chronicleTalk_met(s);
    if (mission) {
      words.met = chronicleWords_ship(s, mission, false);
      refs.push({ word: words.met, who: mission });
    }
    // Never seen a human: our body is the news.
    const strange = [...(Number(who.facts.eyes) > 2 ? GREETINGS.eyes : []), ...(Number(who.facts.antennae) > 0 ? GREETINGS.antennae : [])];
    said.push(pick(GREETINGS[how], dice), how.startsWith('never') && dice(3) ? pick(strange, dice) : null);
  } else if (kind === 'robot' && who.type === 'people') {
    words.parts = chronicleWords_part(who, l, dice(6)).parts;
    said.push(pick(GREETINGS.alienRobot, dice));
  } else {
    if (kind !== 'blackBox' && kind !== 'deadRobot') said.push(pick(GREETINGS[temper] ?? GREETINGS[kind] ?? [], dice));
    if (who.type === 'mission') {
      const purposes = tales.purposes as unknown as Record<string, Text>;
      const crew = tales.crew as unknown as Record<string, Text>;
      const { purpose, amnesia, reputation } = who.facts;
      said.push(purposes[String(purpose)], amnesia ? purposes.amnesia : null, kind === 'robot' || kind === 'astronaut' ? crew[String(reputation)] : null);
    }
  }
  return said.filter((t): t is Text => !!t).map((t) => `${t[l].replace(/\{(\w+)\}/g, (_, key: string) => words[key] ?? '')}.`).join(' ');
}

/** "our telescopes recorded that", "my grandmother told me that"… '' when it simply knows. */
export function chronicleTalk_source(s: ChronicleWordsSpeaker, e: ChronicleTypesEvent, how: ChronicleTypesHow, pick: ChronicleTalkPick, dice: (n: number) => number): string {
  const { kind, tech } = s.teller;
  let key = '';
  let often = 2;
  if (how === 'dug') {
    // Always: nobody was there.
    key = kind === 'astronaut' || (kind !== 'archive' && e.body !== s.teller.body) ? 'dugSpace' : 'dug';
    often = 4;
  } else if (how === 'instruments' || (how === 'sky' && tech >= 2)) {
    key = kind === 'people' ? 'instruments2' : kind;
    often = 3;
  } else if (kind === 'people') {
    key = how === 'sky' && dice(2) ? `sky${Math.min(1, tech)}` : tech >= 2 ? 'archive2' : chronicleWhen_memory(s, e);
    often = tech >= 2 ? 1 : 2;
  }
  return SOURCES[key] && dice(4) < often ? pick(SOURCES[key], dice)?.[s.l] ?? '' : '';
}

/** What the living offer when they have no more to tell: their people's book, or a robot's files of its makers. */
export function chronicleTalk_offer(s: ChronicleWordsSpeaker, pick: ChronicleTalkPick, dice: (n: number) => number): { ask: string; text: string; act: string; answers: string[] } | null {
  const { teller, l, run } = s;
  const gift = teller.kind === 'people' ? 'book' : teller.kind === 'robot' ? 'archive' : '';
  if (!gift || !run.tellers.some((t) => t.offered && t.kind === gift && t.who === teller.who)) return null;
  const text = pick(OFFERS[gift === 'book' ? `book${teller.tech}` : gift], dice);
  return text && { ask: talk.labels[teller.kind === 'people' ? 'people' : 'robot'].last[l], text: chronicleWords_sentences(`${text[l]}.`, l), act: gift, answers: talk.answers[gift as 'book' | 'archive'].map((t) => t[l]) };
}

/** Why it tells this, for the living: the first choice is what fits this very event. */
export function chronicleTalk_purpose(s: ChronicleWordsSpeaker, e: ChronicleTypesEvent, how: ChronicleTypesHow, place: string, pick: ChronicleTalkPick, dice: (n: number) => number): { act: string; text: string } | null {
  const { teller, l } = s;
  const people = chronicleWords_people(teller);
  const fits = PURPOSES.filter(
    (p) =>
      (p.kinds ?? ['people']).includes(teller.kind) &&
      (!p.tech || p.tech.includes(teller.tech)) &&
      (!p.how || p.how.includes(how)) &&
      !(p.seen && how === 'sky' && teller.tech < 2) &&
      (p.away === undefined || p.away === (e.body !== teller.body)) &&
      (!p.legs || Number(people?.facts.legs) > 2) &&
      (!p.cards || p.cards.includes(e.card) || p.cards.includes(`${e.card}.${e.option}`)),
  );
  const said = pick(fits.filter((p) => p.cards).map((p) => p.text), dice) ?? pick(fits.filter((p) => !p.cards).map((p) => p.text), dice);
  if (!said) return null;
  const ore = String(e.then.ore ?? 'iron');
  const gifts = Object.keys(ORES).filter((k) => k !== ore);
  const gift = gifts[dice(gifts.length)];
  const words: Record<string, string> = {
    cb: place, see: chronicleWords_senses(s, dice(6)).see, hands: `${Number(people?.facts.hands) || 2} ${['hands', 'manos'][l]}`,
    ore: ORES[ore][l], need: String(10 + 5 * dice(4)), gift: ORES[gift][l], pay: String(3 + dice(6)), use: USES[gift][l],
  };
  return { act: fits.find((p) => p.text === said)!.act, text: said[l].replace(/\{(\w+)\}/g, (_, key: string) => words[key] ?? '') };
}
