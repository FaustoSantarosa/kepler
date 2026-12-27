// @file The history of a solar system before the crew arrives, as data: the cards of the possibility tree (chronicle.config.json), and what a run of them leaves (events with their causes, who is where at the end, who can tell what).
//
// Every card needs something, happens by chance year after year, changes facts, and so allows or forbids other cards.
// Facts and expressions are the story graph's (storyTypes, storyExpr). Design: dev/story/HISTORY.md.
import type { StoryTypesEntity, StoryTypesFact, StoryTypesStage, StoryTypesValue } from './storyTypes';

export type ChronicleTypesTone = 'tragicHumor' | 'balanced' | 'dark' | 'hopeful';
export type ChronicleTypesMood = 'wonder' | 'loss' | 'change' | 'conflict' | 'bond' | 'hope' | 'lonely';

export interface ChronicleTypesOption {
  key: string;
  label?: string;
  weight: number | string;
  when?: string;
  /** How it feels, instead of the card's. */
  mood?: ChronicleTypesMood;
  sets?: Record<string, StoryTypesValue>;
}

export interface ChronicleTypesCard {
  key: string;
  label: string;
  stage: string;
  /** Whom it happens to: "game", "body" (planet or moon), "planet", "people", "mission", "immortal". */
  scope: string;
  /** Off = never happens. */
  off?: boolean;
  /** Before the first year, once, instead of year after year. */
  start?: boolean;
  when?: string;
  /** In 10,000, per year: a number or an expression (no "=" needed). */
  chance: number | string;
  /** At most once per entity. */
  once?: boolean;
  /** start cards: a fact saying how many times. */
  repeat?: string;
  /** Picks a target: which kind, which ones (`target.`), and an optional weight expression. No target, no event. */
  from?: string;
  where?: string;
  choose?: string;
  /** One of these happens too; its facts are set before the card's own. */
  options?: ChronicleTypesOption[];
  sets?: Record<string, StoryTypesValue>;
  /** A new entity and its facts, in order (`parent` = whom the card happens to). */
  creates?: string;
  makes?: Record<string, StoryTypesValue>;
  /** Cards that can have caused it, most telling first. */
  because?: string[];
  /** 0 = never told … 5 = the heart of a story. */
  weight: number;
  /** Who notices: 0 only those it happens to, 1 whoever is on that CB, 2 also from its planet or moons, and with instruments from anywhere. */
  public?: 0 | 1 | 2;
  /** Not even those it happens to know it: only the ground tells it. Told whenever its cause is. */
  secret?: boolean;
  mood?: ChronicleTypesMood;
  /** Breaks a rule of the game: never during play. */
  pastOnly?: boolean;
  /** Dice stand in for the simulation where there is none (the story lab, tests): with one, what happens comes from it (chronicleNature). */
  standIn?: boolean;
  note?: string;
}

export interface ChronicleTypesTelling {
  /** How much telling its story moves the relation to the crew. */
  bond: number;
  /** What it does once it has told all: follow, protect, attack… */
  then: string;
  note?: string;
}

export interface ChronicleTypesConfig {
  version: number;
  note?: string;
  /** Minutes the simulation runs, how many told minutes each counts for, and told minutes in a year. */
  time: { simulated: [number, number]; scale: number; yearMinutes: number };
  tones: Record<ChronicleTypesTone, number>;
  /** Events someone can tell, fewest and most, and the least weight told (a history short of the fewest also tells lighter ones). */
  told: { fewest: number; most: number; least: number };
  /** What matters most to peoples of each level of science (card → how much; 4 or more: told even when the history would leave it out). */
  cares: Record<string, number>[];
  /** By level of science: chance in % that a people owns a history book, and how many things it holds at most. A robot's archive holds as many as a book of science. */
  books: { chance: number[]; most: number[]; /** Chance in % that a people of myths or early science left a book about how the life of its CB works (gameCycle). */ cycle: number[] };
  /** Things the living tell at least, when they know that many. */
  leastSaid: number;
  telling: Record<string, ChronicleTypesTelling>;
  stages: StoryTypesStage[];
  cards: ChronicleTypesCard[];
}

/** One thing that happened. */
export interface ChronicleTypesEvent {
  id: number;
  card: string;
  option: string;
  /** Told minutes since the beginning. */
  minute: number;
  who: StoryTypesEntity;
  target: StoryTypesEntity | null;
  made: StoryTypesEntity | null;
  /** The CB where it happened (null: nowhere in particular). */
  body: StoryTypesEntity | null;
  /** The event that caused it, or -1. */
  cause: number;
  /** Whom it happened to, just after: plain facts only (people, astronauts, air…). */
  then: Record<string, StoryTypesFact>;
  weight: number;
  public: 0 | 1 | 2;
  secret?: boolean;
}

/** saw: was there; sky: something odd in the sky; instruments: measured from afar; own: it happened to them; record: logged; dug: worked out by their scholars from what is left. */
export type ChronicleTypesHow = 'own' | 'saw' | 'sky' | 'instruments' | 'record' | 'dug';

/** How the life of a CB works: three species of its food web, each eaten by the next, and what is left over. */
export interface ChronicleTypesCycle {
  /** Rooted, what eats it, what eats that one. `people`: the people this species became; `main`: what the next one keeps of it; `body`: units by ingredient, most first; `lost`: died out. */
  steps: { name: string; people: StoryTypesEntity | null; main: string; body: [string, number][]; lost: boolean }[];
  /** What an animal (its place in `steps`) cannot use of its food; the rooted species takes it. */
  waste: { by: 1 | 2; matter: string; gas: boolean } | null;
}

/** Someone or something that can tell a part of the history. */
export interface ChronicleTypesTeller {
  /** people, astronaut, robot, immortal; recordings: blackBox, deadRobot, paint, carving; ground: the layers of a CB, for what nobody saw; book: the chronicle of a people; archive: the recorded history of its makers that a robot built by aliens keeps. Of how life works, not of the history (`cycle`): treatise, a book; lesson, a robot. And who leads the crew on (gameClue): clue, notes by the ship; errand, what a people asks for. */
  kind: 'people' | 'astronaut' | 'robot' | 'immortal' | 'blackBox' | 'deadRobot' | 'paint' | 'carving' | 'ground' | 'book' | 'archive' | 'treatise' | 'lesson' | 'clue' | 'errand';
  /** Its row in the config's `telling`. */
  temper: string;
  who: StoryTypesEntity;
  body: StoryTypesEntity | null;
  /** 0 mythological, 1 pseudoscientific, 2 scientific. */
  tech: number;
  /** A book that its people gives, an archive that its robot reads: only after talking with them. */
  offered?: boolean;
  /** Events it knows, in the order it tells them. */
  knows: { event: number; how: ChronicleTypesHow }[];
  /** What a treatise or a lesson explains instead. */
  cycle?: ChronicleTypesCycle;
  /** What a clue tells: whose notes, the CB they point to, who lives there and materials it has that this one lacks. */
  clue?: { author: string; aim: StoryTypesEntity; people: StoryTypesEntity | null; ores: string[] };
  /** What a people asks for, and gives in return (a thing type). */
  errand?: { ore: string; gift: string };
}

export interface ChronicleTypesRun {
  seed: number;
  tone: ChronicleTypesTone;
  /** Simulated minutes, and told minutes (× scale). */
  simulated: number;
  minutes: number;
  game: StoryTypesEntity;
  entities: StoryTypesEntity[];
  events: ChronicleTypesEvent[];
  /** The events that make the story (ids, in order): the weightiest, and what caused them. */
  told: number[];
  tellers: ChronicleTypesTeller[];
  errors: string[];
}
