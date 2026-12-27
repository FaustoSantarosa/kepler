// @file The boss of a people (user 2026-12-27, decision 0126): at most one a game (the history's `giant`), twice the size of its kind and of another color, stronger, and the only one of them that speaks.
//
// thing.species = gameBoss_SPECIES marks it. The first of them to appear is it; when it dies the next one born grows in its place.
// Drawn under a type key of its own (gameBoss_key), so the run has one extra model and no more.
import type { StoryTypesFact } from '../story/storyTypes';
import { gamePast_chronicle } from './gamePast';
import type { GameState, GameStateThing } from './gameState';
import type { LifeSpeciesDef } from './lifeSpecies';
import { thingTypes_get } from './thingTypes';

/** thing.species of a boss (0 = one of a people at home, 1 = in a suit). */
export const gameBoss_SPECIES = 2;

export const gameBoss_TUNING = {
  /** Times the size, and degrees round the color wheel, of its kind. */
  size: 2,
  hue: 150,
  /** Times the health of its kind, and what its blows hurt more. */
  health: 4,
  bite: 1,
} as const;

/** What it feels for the crew at first (0–14, 7 neutral), by what became of it. */
const RELATION: Record<string, number> = { ruler: 7, prophet: 10, guardian: 8, hungry: 2 };

/** What the history says of the people of this species that has a boss; undefined = it has none. */
export function gameBoss_facts(state: GameState, species: LifeSpeciesDef | undefined): Record<string, StoryTypesFact> | undefined {
  if (!species?.societies?.length) return undefined;
  return gamePast_chronicle(state.system, state.past).entities.find((e) => e.type === 'people' && e.facts.giant && !e.facts.gone && species.societies!.includes(e.id))?.facts;
}

export function gameBoss_is(thing: GameStateThing): boolean {
  return thing.species === gameBoss_SPECIES && thingTypes_get(thing.type).key.startsWith('sp:');
}

/** The boss of this one's kind, alive; undefined = none. */
export function gameBoss_of(state: GameState, thing: GameStateThing): GameStateThing | undefined {
  if (!thingTypes_get(thing.type).key.startsWith('sp:')) return undefined;
  for (const other of state.things.values()) if (other.type === thing.type && other.species === gameBoss_SPECIES && other.health > 0) return other;
  return undefined;
}

/** A new one of a people: its boss, when it has to have one and there is none. */
export function gameBoss_crown(state: GameState, species: LifeSpeciesDef, thing: GameStateThing): void {
  const facts = gameBoss_facts(state, species);
  if (!facts || gameBoss_of(state, thing)) return;
  thing.species = gameBoss_SPECIES;
  thing.health = thingTypes_get(thing.type).maxHealth * gameBoss_TUNING.health;
  thing.relation = RELATION[String(facts.giantAs)] ?? thing.relation;
}

/** Whether its boss speaks for it: it says nothing itself. */
export function gameBoss_silences(state: GameState, thing: GameStateThing): boolean {
  const boss = gameBoss_of(state, thing);
  return !!boss && boss.id !== thing.id && boss.body === thing.body;
}

/** What it is drawn as: its kind's type key, or the boss's own. */
export function gameBoss_key(thing: GameStateThing): string {
  const { key } = thingTypes_get(thing.type);
  return gameBoss_is(thing) ? `${key}!` : key;
}
