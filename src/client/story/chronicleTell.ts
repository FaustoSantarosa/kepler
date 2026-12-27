// @file Puts the history into words (English, Spanish): for every teller a greeting and one text per event it knows, with the label of the action that asks for it. Facts: chronicleTales.json; what is said around them: chronicleTalk.json. Facts never change here.
//
// Tellers of one history are told together, so that no two choose the same words while others are left, and none repeats
// itself. The same history always gives the same texts.
import { random_below } from '../../shared/random';
import type { ChronicleTalkPick } from './chronicleTalk';
import { chronicleTalk_greeting, chronicleTalk_offer, chronicleTalk_purpose, chronicleTalk_source } from './chronicleTalk';
import talk from './chronicleTalk.json';
import { chronicleClue_story } from './chronicleClue';
import { chronicleCycle_story } from './chronicleCycle';
import origins from './chronicleOrigins.json';
import tales from './chronicleTales.json';
import type { ChronicleTypesCard, ChronicleTypesConfig, ChronicleTypesEvent, ChronicleTypesHow, ChronicleTypesRun, ChronicleTypesTeller } from './chronicleTypes';
import { chronicleWhen_ago, chronicleWhen_entry, chronicleWhen_memory } from './chronicleWhen';
import type { ChronicleWordsRef, ChronicleWordsSpeaker } from './chronicleWords';
import { chronicleWords_knows, chronicleWords_part, chronicleWords_place, chronicleWords_senses, chronicleWords_sentences, chronicleWords_ship, chronicleWords_somebody, chronicleWords_species } from './chronicleWords';

export type ChronicleTellLang = 'en' | 'es';

export interface ChronicleTellLine {
  event: number;
  /** The action that asks for this line: "talk", "next entry", "what happened before?"… */
  ask: string;
  text: string;
  /** Why it is told (deal, ask, warn, errand, invite, threat, help, confess), '' when only to be known; and what can be answered. */
  act: string;
  answers: string[];
}

export interface ChronicleTellStory {
  teller: ChronicleTypesTeller;
  /** What it says first ('' when nothing). */
  greeting: string;
  /** A book's title ('' for the rest). */
  title: string;
  /** In the order it tells them. */
  lines: ChronicleTellLine[];
  /** What it offers when it has no more to tell: the book of its people, or its archive. The next teller. */
  offer: Omit<ChronicleTellLine, 'event'> | null;
  /** Every name it uses, and what each names. */
  refs: ChronicleWordsRef[];
}

type Text = string[];
type Dice = (n: number) => number;
/** A tale: [English, Spanish], or several to choose from. */
type Tale = Record<string, Text | Text[]>;

/** Random purpose of the telling (gameRandom_PURPOSE.chronicleTell). */
const PURPOSE = 50;
const CARDS = tales.cards as unknown as Record<string, Tale>;
const BECAUSE = tales.because as unknown as Record<string, Text>;
const AIRS = tales.airs as unknown as Record<string, Text>;
const ORES = tales.ores as unknown as Record<string, Text>;
const TONES = tales.tones as unknown as Record<string, Record<string, Text[]>>;
/** Ways that something began: card.option → tone → ways, each by speaker. */
const ORIGINS = origins as unknown as Record<string, Record<string, Record<string, Text>[]> | undefined>;
const VOICES = tales.voices as unknown as Record<string, string>;
const LABELS = talk.labels as unknown as Record<string, { first: Text; next: Text[] }>;
const ANSWERS = talk.answers as unknown as Record<string, Text[]>;
const ASIDES = talk.asides as unknown as Record<string, Text[]>;
const LIVING = ['people', 'astronaut', 'robot', 'immortal'];
const KINDS = [...LIVING, 'blackBox', 'deadRobot', 'paint', 'carving', 'ground', 'book', 'archive', 'treatise', 'lesson', 'clue', 'errand'];
/** Causes only science can name. */
const SCIENCE = ['gasBubble', 'livingAir', 'airBlown', 'oxygenGift', 'collapse'];

export function chronicleTell_all(config: ChronicleTypesConfig, run: ChronicleTypesRun, lang: ChronicleTellLang): ChronicleTellStory[] {
  /** How often each text was said in this history, by anybody. */
  const said = new Map<string, number>();
  return run.tellers.map((teller) => chronicleTell_story(config, { run, teller, l: lang === 'es' ? 1 : 0 }, said));
}

/** below(n): 0 … n−1, the same for the same teller and event. */
function chronicleTell_dice(s: ChronicleWordsSpeaker, event: number): Dice {
  let calls = 0;
  const teller = s.teller.who.id * 16 + KINDS.indexOf(s.teller.kind) + 1;
  return (n) => random_below(n, s.run.seed, teller, (event + 1) * 64 + ++calls, PURPOSE);
}

function chronicleTell_story(config: ChronicleTypesConfig, s: ChronicleWordsSpeaker, said: Map<string, number>): ChronicleTellStory {
  const { teller, l, run } = s;
  const mine = new Set<string>();
  const chronicleTell_pick: ChronicleTalkPick = (list, dice) => {
    const fresh = list.filter((t) => !mine.has(t[0]));
    const least = Math.min(...fresh.map((t) => said.get(t[0]) ?? 0));
    const rare = fresh.filter((t) => (said.get(t[0]) ?? 0) === least);
    if (!rare.length) return null;
    const text = rare[dice(rare.length)];
    mine.add(text[0]);
    said.set(text[0], least + 1);
    return text;
  };
  const refs: ChronicleWordsRef[] = [];
  if (teller.cycle || teller.clue || teller.errand) {
    const dice = chronicleTell_dice(s, -1);
    const told = teller.cycle ? chronicleCycle_story(s, teller.cycle, chronicleTell_pick, dice, refs) : chronicleClue_story(s, chronicleTell_pick, dice, refs);
    return { teller, ...told, title: chronicleTell_title(teller, told.greeting), offer: null, refs };
  }
  const offer = chronicleTalk_offer(s, chronicleTell_pick, chronicleTell_dice(s, -2));
  const greeting = chronicleWords_sentences(chronicleTalk_greeting(s, chronicleTell_pick, chronicleTell_dice(s, -1), refs), l);
  const told: { card: string; event: number }[] = [];
  const lines = teller.knows.map((k, i): ChronicleTellLine => {
    const e = run.events[k.event];
    const card = config.cards.find((c) => c.key === e.card)!;
    const dice = chronicleTell_dice(s, e.id);
    const place = chronicleWords_place(s, e.body, refs);
    const parts = [chronicleTell_fact(s, e, k.how, place, i, told, chronicleTell_pick, dice, refs)];
    const cause = chronicleTell_cause(s, e, card, chronicleTell_pick, dice, refs);
    if (cause) parts.push(cause);
    else parts.push(chronicleTell_comment(s, e, card, k.how, parts[0], chronicleTell_pick, dice));
    const why = LIVING.includes(teller.kind) && teller.kind !== 'robot' ? chronicleTalk_purpose(s, e, k.how, place, chronicleTell_pick, dice) : null;
    if (why) parts.push(why.text);
    if (teller.kind === 'robot' && i === teller.knows.length - 1 && i > 0 && !offer) parts.push(chronicleTell_pick(talk.chain.last, dice)?.[l] ?? '');
    told.push({ card: e.card, event: e.id });
    const labels = LABELS[teller.kind];
    return {
      event: e.id, ask: (i === 0 ? labels.first : labels.next[(i - 1) % labels.next.length])[l], text: chronicleWords_sentences(parts.filter(Boolean).map((t) => `${t}.`).join(' '), l),
      act: why?.act ?? '', answers: why ? ANSWERS[why.act].map((t) => t[l]) : [],
    };
  });
  return { teller, greeting, title: chronicleTell_title(teller, greeting), lines, offer, refs };
}

/** A book opens with its title, in quotes. */
function chronicleTell_title({ kind }: ChronicleTypesTeller, greeting: string): string {
  return kind === 'book' || kind === 'treatise' || kind === 'clue' ? (/^[“«](.*?)[”»]/.exec(greeting)?.[1] ?? '') : '';
}

/** The fact with its time and its source, each in one place or another. */
function chronicleTell_fact(s: ChronicleWordsSpeaker, e: ChronicleTypesEvent, how: ChronicleTypesHow, place: string, i: number, told: { card: string; event: number }[], pick: ChronicleTalkPick, dice: Dice, refs: ChronicleWordsRef[]): string {
  const { teller, l } = s;
  const text = chronicleTell_text(s, e, how, place, told, pick, dice, refs);
  const entry = chronicleWhen_entry(s, e, refs);
  if (entry) return `${entry} ${text}`;
  if (tales.timeless.includes(e.card)) return text;
  const ago = chronicleWhen_ago(s, e, dice);
  // Who did it needs no source.
  const source = chronicleTell_origin(s, e, how)?.mine ? '' : chronicleTalk_source(s, e, how, pick, dice);
  if (teller.kind === 'robot') {
    // Backwards from the latest, each record linked to the one before.
    const link = i === 0 ? pick(talk.chain.first, dice) : pick(talk.chain.next, dice) ?? talk.chain.next[i % talk.chain.next.length];
    return `${link?.[l] ?? ''}${ago}, ${source ? `${source} ` : ''}${text}`;
  }
  // After the fact: at the end of its first sentence, when that is short and has a single verb.
  const end = text.search(/[.?!:;]( |$)/);
  const first = end < 0 ? text : text.slice(0, end);
  if (!LIVING.includes(teller.kind) || first.length > 90 || /,| and | y |\d$/.test(first) || dice(5) < 2) return `${source ? `${source} ` : ''}${ago}, ${text}`;
  const late = end < 0 ? `${text} ${ago}` : `${text.slice(0, end)} ${ago}${text.slice(end)}`;
  return `${source ? `${source} ` : ''}${late}`;
}

function chronicleTell_text(s: ChronicleWordsSpeaker, e: ChronicleTypesEvent, how: ChronicleTypesHow, place: string, told: { card: string; event: number }[], pick: ChronicleTalkPick, dice: Dice, refs: ChronicleWordsRef[]): string {
  const origin = chronicleTell_origin(s, e, how);
  if (origin) return origin.text[s.l];
  const forms = [`${e.card}.${e.option}`, e.card].map((key) => CARDS[key]).filter((t): t is Tale => !!t);
  const chronicleTell_list = (tale: Text | Text[]): Text[] => (typeof tale[0] === 'string' ? [tale as Text] : (tale as Text[]));
  const last = told.filter((t) => t.card === e.card).pop();
  const voices = chronicleTell_voices(s, e, how);
  // The same again: say so, unless the teller has no such words (myths, the sky) or it is its own story.
  if (last && how !== 'own' && (s.teller.tech > 0 || s.teller.kind !== 'people')) voices.unshift(last.event < e.id ? 'again' : 'before');
  let spare: Text | null = null;
  for (const voice of voices) {
    for (const form of forms) {
      if (!form[voice]) continue;
      const list = chronicleTell_list(form[voice]);
      const text = pick(list, dice);
      if (text) return chronicleTell_fill(text[s.l], s, e, place, dice, refs);
      if (voice !== 'again' && voice !== 'before') spare ??= list[dice(list.length)];
    }
    if (spare) break;
  }
  return spare ? chronicleTell_fill(spare[s.l], s, e, place, dice, refs) : `[${e.card}]`;
}

/** How something of its own people began. The way belongs to the event, so that all its tellers agree; two peoples of a history do not share one while others are left. */
function chronicleTell_origin(s: ChronicleWordsSpeaker, e: ChronicleTypesEvent, how: ChronicleTypesHow): { text: Text; mine: boolean } | null {
  const { run, teller } = s;
  const ways = ORIGINS[`${e.card}.${e.option}`]?.[run.tone];
  if (!ways || teller.who.type !== 'people' || teller.who.facts.name !== e.who.facts.name || teller.kind === 'archive' || (how !== 'own' && teller.kind !== 'robot')) return null;
  const before = run.events.filter((x) => x.id < e.id && x.card === e.card && x.option === e.option).length;
  const way = ways[(random_below(ways.length, run.seed, 0, 0, PURPOSE) + before) % ways.length];
  if (teller.kind === 'robot') return { text: way.robot, mine: true };
  const mine = teller.kind === 'people' && teller.who === e.who && chronicleWhen_memory(s, e) === 'self' && !!way.me;
  return { text: mine ? way.me : way.we, mine };
}

/** Which versions of a tale fit this teller, best first. */
function chronicleTell_voices(s: ChronicleWordsSpeaker, e: ChronicleTypesEvent, how: ChronicleTypesHow): string[] {
  const { teller } = s;
  // Who does not know a mission's name tells of an alien ship.
  const strange = [e.who, e.target].some((x) => x?.type === 'mission' && !chronicleWords_knows(s, x));
  const chronicleTell_they = strange ? ['alien', 'they'] : ['they'];
  const science = [String(teller.tech), ...chronicleTell_they, '2', '1', '0'];
  if (teller.kind === 'ground') return ['ground', ...science];
  // The robot of a people speaks of its makers.
  if (teller.kind === 'archive') return [...(e.who.facts.name === teller.who.facts.name ? ['archive'] : []), ...chronicleTell_they, ...science];
  if (teller.kind === 'robot' && teller.who.type === 'people') return [e.made === teller.who ? 'robotMade' : 'robot', ...chronicleTell_they, ...science];
  if (how === 'dug') return ['dug', ...chronicleTell_they, ...science];
  if (how === 'sky') return [`sky${Math.min(1, teller.tech)}`, ...science];
  if (how !== 'own' || teller.kind === 'paint') return [...chronicleTell_they, ...science];
  if (e.made === teller.who) return ['made', 'we', 'they'];
  if (e.target === teller.who) return ['us', 'they', ...science];
  // An astronaut does not speak for its robot nor the robot for it; and a recording of the dead has no "we".
  const speaker = VOICES[`${e.card}.${e.option}`] ?? VOICES[e.card];
  const mission = teller.who.type === 'mission';
  const mine = !speaker || !mission || speaker === (teller.kind === 'deadRobot' ? 'robot' : teller.kind === 'blackBox' ? 'astronaut' : teller.kind);
  return mine && !(teller.kind === 'blackBox' && mission && !e.then.astronauts) ? ['we', 'they', ...science] : ['they', ...science];
}

function chronicleTell_fill(text: string, s: ChronicleWordsSpeaker, e: ChronicleTypesEvent, place: string, dice: Dice, refs: ChronicleWordsRef[]): string {
  const { l, teller } = s;
  // Measured by the event alone: whoever measures it finds the same.
  const p = 55 + random_below(36, s.run.seed, e.id, 0, PURPOSE);
  const who = e.who.type === 'game' ? e.made ?? e.who : e.who;
  const chronicleTell_name = (entity: ChronicleTypesEvent['target'], crew = false): string => {
    if (entity?.type === 'mission') {
      const ship = chronicleWords_ship(s, entity, crew);
      refs.push({ word: ship, who: entity });
      return ship;
    }
    const word = String(entity?.facts.name ?? '');
    const mine = entity?.type === 'people' && teller.who.type === 'people' && word === teller.who.facts.name;
    if (mine && (teller.kind === 'robot' || teller.kind === 'archive')) return ['the people who made me', 'mis creadores'][l];
    if (mine) return ['our people', 'los nuestros'][l];
    if (entity?.type === 'people' && word) refs.push({ word, who: entity });
    return word;
  };
  const words: Record<string, () => string> = {
    who: () => chronicleTell_name(who),
    crew: () => chronicleTell_name(who, true),
    other: () => chronicleTell_name(e.target),
    cb: () => place,
    at: () => (e.body && e.body === teller.body ? ['here', 'aquí'][l] : `${['on', 'en'][l]} ${place}`),
    air: () => AIRS[String(e.card === 'oxygenGift' ? 'oxygen' : e.then.air ?? 'none')]?.[l] ?? '',
    airWas: () => AIRS[String(e.then.airWas ?? 'none')]?.[l] ?? '',
    lost: () => chronicleWords_species(e.then.lost, Number(e.then.lostStep), l),
    eater: () => {
      const word = String(e.then.eater ?? '');
      const people = s.run.entities.find((x) => (x.type === 'people' || x.type === 'mission') && x.facts.name === word);
      return people ? chronicleTell_name(people) : word ? chronicleWords_species(word, 2, l) : ['something with teeth', 'algo con dientes'][l];
    },
    ore: () => ORES[String(e.then.ore ?? 'iron')][l],
    p: () => String(p),
    q: () => String(100 - p),
    my: () => chronicleWords_part(who, l, dice(6)).my,
    parts: () => chronicleWords_part(who, l, dice(6)).parts,
  };
  return text.replace(/\{(\w+)\}/g, (_, key: string) => words[key]?.() ?? '');
}

function chronicleTell_cause(s: ChronicleWordsSpeaker, e: ChronicleTypesEvent, card: ChronicleTypesCard, pick: ChronicleTalkPick, dice: Dice, refs: ChronicleWordsRef[]): string {
  const { teller, l } = s;
  const mythical = teller.tech === 0 && (teller.kind === 'people' || teller.kind === 'book');
  if (mythical && (card.stage === 'nature' || card.stage === 'check')) {
    const myth = dice(2) ? pick(talk.myths, dice)?.[l] : '';
    if (!myth) return '';
    const food = tales.foods[dice(tales.foods.length)][l];
    return myth.replace('{a}', chronicleWords_somebody(s, e.id * 2, refs)).replace('{b}', () => chronicleWords_somebody(s, e.id * 2 + 1, refs)).replace('{food}', food);
  }
  const cause = teller.knows.some((k) => k.event === e.cause) ? s.run.events[e.cause].card : '';
  return cause && BECAUSE[cause] && !(mythical && SCIENCE.includes(cause)) ? pick([BECAUSE[cause]], dice)?.[l] ?? '' : '';
}

/** Whose memory it is, what their society made of it, or how it felt, in the game's tone. */
function chronicleTell_comment(s: ChronicleWordsSpeaker, e: ChronicleTypesEvent, card: ChronicleTypesCard, how: ChronicleTypesHow, fact: string, pick: ChronicleTalkPick, dice: Dice): string {
  const { teller, l } = s;
  if (!LIVING.includes(teller.kind) || (teller.kind === 'robot' && teller.who.type === 'people') || dice(3) === 0) return '';
  if (teller.kind === 'people' && teller.tech < 2 && how !== 'sky' && dice(3) === 0) {
    const memory = chronicleWhen_memory(s, e);
    // It has just said who told it.
    if (talk.sources[memory].some((t) => fact.startsWith(t[l]))) return '';
    return (memory === 'self' ? pick([[chronicleWords_senses(s, 0).seen]], dice)?.[0] : pick([talk.witness[memory]], dice)?.[l]) ?? '';
  }
  if (teller.kind === 'people' && how !== 'own') return pick(ASIDES[teller.tech], dice)?.[l] ?? '';
  const mood = card.options?.find((o) => o.key === e.option)?.mood ?? card.mood;
  return mood && (how === 'own' || how === 'saw') ? pick(TONES[s.run.tone][mood], dice)?.[l] ?? '' : '';
}
