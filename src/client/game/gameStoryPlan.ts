// @file The story graph rolled for this game (client/story, decision 0027): the world the game generated goes in, the run's facts come out; species, other humans, the missions' timeline and the run's models read them.
//
// Peoples, their visits and the other human missions are the history's (gamePastPlan, decision 0086): the graph's own dice
// for them are thrown and replaced. Order (user 2026-12-22): the world first, by the game's own generators (worldSystem, worldBody: suns, bodies,
// climate, seas); then the graph's dice in list order: cycles, biota, travel, arrival, humans, the run, assets. So a
// story line can only happen when the life before it allows it. Never stored: the same seed and difficulty give the
// same run in every browser (cached per system).
import storyConfig from '../story/story.config.json';
import { storyEngine_run } from '../story/storyEngine';
import type { StoryEngineForce } from '../story/storyEngine';
import type { StoryTypesConfig, StoryTypesEntity, StoryTypesFact, StoryTypesRun } from '../story/storyTypes';
import type { GamePast } from './gamePast';
import type { GameState } from './gameState';
import { gamePast_chronicle } from './gamePast';
import { gamePastPlan_apply } from './gamePastPlan';
import { gameStoryWorld_make } from './gameStoryWorld';
import type { WorldSystem } from './worldSystem';

/** The graph the game plays (src/client/story/story.config.json, edited in the story lab). */
export const gameStoryPlan_CONFIG = storyConfig as unknown as StoryTypesConfig;

let cache: { system: WorldSystem | null; difficulty: number; past: GamePast | null; run: StoryTypesRun | null } = { system: null, difficulty: 0, past: null, run: null };

/** This game's story (rolled once per system and difficulty). */
export function gameStoryPlan_of(state: GameState): StoryTypesRun {
  const { system, past } = state;
  const { difficulty } = state.header;
  if (cache.system !== system || cache.difficulty !== difficulty || cache.past !== past || !cache.run) {
    cache = { system, difficulty, past, run: gamePastPlan_apply(gameStoryPlan_roll(system, difficulty), gamePast_chronicle(system, past), system) };
  }
  return cache.run!;
}

/** Plays a given run for a system (the story lab: its edited graph and forced options) instead of the graph's own roll. */
export function gameStoryPlan_use(system: WorldSystem, difficulty: number, run: StoryTypesRun): void {
  cache = { system, difficulty, past: null, run };
}

/** Rolls a story for a generated world (labs pass their own graph and forced options). */
export function gameStoryPlan_roll(system: WorldSystem, difficulty: number, config = gameStoryPlan_CONFIG, force: StoryEngineForce = {}): StoryTypesRun {
  return storyEngine_run(config, gameStoryWorld_make(system), system.seed, difficulty, force);
}

/** A number fact (booleans 1/0; unset 0). */
export function gameStoryPlan_num(entity: StoryTypesEntity | null | undefined, fact: string): number {
  const value: StoryTypesFact | undefined = entity?.facts[fact];
  return typeof value === 'number' ? value : value ? 1 : 0;
}

/** A text fact ('' when unset). */
export function gameStoryPlan_text(entity: StoryTypesEntity | null | undefined, fact: string): string {
  const value = entity?.facts[fact];
  return typeof value === 'string' ? value : '';
}

/** The game's body index of a body entity held in a fact (-1 when none). */
export function gameStoryPlan_body(entity: StoryTypesEntity | null | undefined, fact: string): number {
  const value = entity?.facts[fact];
  return value && typeof value === 'object' ? gameStoryPlan_num(value, 'bodyIndex') : -1;
}

/** Every entity of a type, in roll order. */
export function gameStoryPlan_all(run: StoryTypesRun, type: string): StoryTypesEntity[] {
  return run.entities.filter((e) => e.type === type);
}
