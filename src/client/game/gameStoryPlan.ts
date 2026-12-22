// @file The story graph rolled for this game (client/story, decision 0027): the world the game generated goes in, the run's facts come out; species, other humans, the missions' timeline and the run's models read them.
//
// Order (user 2026-12-22): the world first, by the game's own generators (worldSystem, worldBody: suns, bodies,
// climate, seas); then the graph's dice in list order: cycles, biota, travel, arrival, humans, the run, assets. So a
// story line can only happen when the life before it allows it. Never stored: the same seed and difficulty give the
// same run in every browser (cached per system).
import { config_TICK_RATE_HZ } from '../../shared/config';
import storyConfig from '../story/story.config.json';
import { storyEngine_run } from '../story/storyEngine';
import type { StoryEngineForce } from '../story/storyEngine';
import type { StoryTypesConfig, StoryTypesEntity, StoryTypesFact, StoryTypesRun, StoryTypesWorld, StoryTypesWorldEntity } from '../story/storyTypes';
import type { GameState } from './gameState';
import { worldBodyGame_of } from './worldBodyGame';
import type { WorldSystem } from './worldSystem';

/** The graph the game plays (src/client/story/story.config.json, edited in the story lab). */
export const gameStoryPlan_CONFIG = storyConfig as unknown as StoryTypesConfig;

const TICKS_PER_MINUTE = config_TICK_RATE_HZ * 60;

let cache: { system: WorldSystem | null; difficulty: number; run: StoryTypesRun | null } = { system: null, difficulty: 0, run: null };

/** This game's story (rolled once per system and difficulty). */
export function gameStoryPlan_of(state: GameState): StoryTypesRun {
  if (cache.system !== state.system || cache.difficulty !== state.header.difficulty || !cache.run) {
    cache = { system: state.system, difficulty: state.header.difficulty, run: gameStoryPlan_roll(state.system, state.header.difficulty) };
  }
  return cache.run!;
}

/** Plays a given run for a system (the story lab: its edited graph and forced options) instead of the graph's own roll. */
export function gameStoryPlan_use(system: WorldSystem, difficulty: number, run: StoryTypesRun): void {
  cache = { system, difficulty, run };
}

/** Rolls a story for a generated world (labs pass their own graph and forced options). */
export function gameStoryPlan_roll(system: WorldSystem, difficulty: number, config = gameStoryPlan_CONFIG, force: StoryEngineForce = {}): StoryTypesRun {
  return storyEngine_run(config, gameStoryPlan_world(system), system.seed, difficulty, force);
}

/** The world as the story's first entities: every sun, planet and moon in system order, with the facts the graph's `world` cards list. */
export function gameStoryPlan_world(system: WorldSystem): StoryTypesWorld {
  const planets = system.bodies.filter((b) => b.kind === 'planet').sort((a, b) => a.orbitRadius - b.orbitRadius);
  const entities = system.bodies.map((body): StoryTypesWorldEntity => {
    const facts: Record<string, number | string> = { bodyIndex: body.index, size: body.size, hue: body.hue, temperature: body.temperature };
    if (body.kind === 'star') return { type: 'star', parent: -1, facts: { ...facts, name: `sun ${body.index}` } };
    const planet = body.kind === 'moon' ? system.bodies[body.parent] : body;
    Object.assign(facts, {
      name: `● ${body.index}`,
      order: planets.indexOf(planet),
      orbitRadius: body.orbitRadius,
      yearMinutes: Math.round(body.orbitTicks / TICKS_PER_MINUTE),
      dayMinutes: Math.round(body.dayTicks / TICKS_PER_MINUTE),
      moons: system.bodies.filter((b) => b.kind === 'moon' && b.parent === body.index).length,
      tideLocked: body.tideLocked ? 1 : 0,
      interference: body.interference,
      radiation: body.radiation,
    });
    const world = worldBodyGame_of(system, body.index);
    if (world) {
      const liquid = world.liquid ?? 'none';
      Object.assign(facts, {
        layers: 1 + (world.values.coreRadius > 0 ? 1 : 0) + (world.clouds ? 1 : 0),
        caves: world.values.caves ? 1 : 0,
        gravity: world.gravity,
        gravityEvery: world.gravityEvery,
        air: world.air,
        habitable: world.habitable.habitable ? 1 : 0,
        breathable: world.breathable ? 1 : 0,
        temperature: world.temperature,
        seaPercent: world.seaPercent,
        liquid,
        lifeSea: liquid === 'lava' ? 0 : world.seaPercent,
        icePercent: world.icePercent,
      });
    }
    return { type: body.kind, parent: body.parent, facts };
  });
  return { entities, game: { landing: { entity: system.landing } } };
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
