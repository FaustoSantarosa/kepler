// @file The world the game generated, as the first entities of the story graph and of the history: every sun, planet and moon with its facts, before anything happened to it.
import { config_TICK_RATE_HZ } from '../../shared/config';
import type { StoryTypesWorld, StoryTypesWorldEntity } from '../story/storyTypes';
import { worldBodyGame_first } from './worldBodyGame';
import type { WorldSystem } from './worldSystem';

const TICKS_PER_MINUTE = config_TICK_RATE_HZ * 60;

/** The world as the story's first entities: every sun, planet and moon in system order, with the facts the graph's `world` cards list. */
export function gameStoryWorld_make(system: WorldSystem): StoryTypesWorld {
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
    const world = worldBodyGame_first(system, body.index);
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
