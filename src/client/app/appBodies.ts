// @file Space view: the other planets and moons for the renderer as they really are (surface, sea, air, clouds; no biota).
//
// Each body's surface is built from the seed exactly as a landing would build it (gamePlanets_enter on a throwaway
// state), one body per frame so taking off never stalls, and kept for the game. Its clouds come from the same weather
// as on its ground (appWeather), so landing shows the sky seen from space. Drawing data only: the game state is untouched.
import { config_Z_UNIT_SIZE } from '../../shared/config';
import type { GameState } from '../game/gameState';
import { gameState_create } from '../game/gameState';
import { gamePlanets_enter } from '../game/gamePlanets';
import { gameView_world } from '../game/gameView';
import { worldBodyGame_of } from '../game/worldBodyGame';
import { worldTide_height, worldTide_response, worldTide_seaLiquid } from '../game/worldTide';
import { renderSky_color, renderSky_palette } from '../render/renderSky';
import type { RenderWorldBodyScene, RenderWorldScene } from '../render/renderWorld';
import { renderWorld_setBodies } from '../render/renderWorld';
import type { RenderWeatherFrame } from '../render/renderWeather';
import { appWeather_frame, appWeather_look } from './appWeather';

/** The game the bodies were built for (seed), their throwaway states and drawing scenes by system index. */
let made: { seed: number; states: Map<number, GameState>; scenes: Map<number, RenderWorldBodyScene> } = { seed: -1, states: new Map(), scenes: new Map() };

/** A planet's surface as the renderer draws it (ground, sea, caves, cloud shell, grass field): shared with the entered planet's scene. */
export function appBodies_surface(state: GameState): Omit<RenderWorldScene, 'skyColor' | 'looks'> {
  const planet = state.planet;
  return {
    ...gameView_world(state),
    radius: state.grid.subdivision / 2,
    zUnitSize: config_Z_UNIT_SIZE,
    palette: renderSky_palette(planet.hue, planet.air),
    seaLevel: planet.hasSea ? planet.seaLevel : null,
    liquid: planet.liquidPreset,
    tideReach: ((worldTide_height(state.system, planet.bodyIndex) * worldTide_response(worldTide_seaLiquid(state))) / 100) * config_Z_UNIT_SIZE,
    tideResponse: worldTide_response(worldTide_seaLiquid(state)) / 100,
    cloudLevel: planet.cloudShell ? 520 : null,
    air: appBodies_air(state),
  };
}

/** A planet's atmosphere sphere: its shell height (worldBody airHeight, tenths of a world unit) and sky color; null without air. */
function appBodies_air(state: GameState): { height: number; color: number } | null {
  if (state.planet.air === 'none') return null;
  const values = worldBodyGame_of(state.system, state.planet.bodyIndex)?.values;
  if (!values || values.airHeight <= 0) return null;
  return { height: values.airHeight / 10, color: renderSky_color(state.planet.air) };
}

/**
 * Each frame in the space view: builds at most one more body, hands the built ones to the renderer and returns their
 * clouds now (by system index). Out of the space view nothing is built and nothing returned.
 */
export function appBodies_frame(state: GameState, space: boolean, tick: number): Map<number, RenderWeatherFrame | null> | undefined {
  if (!space) return undefined;
  if (made.seed !== state.header.seed) {
    made = { seed: state.header.seed, states: new Map(), scenes: new Map() };
    renderWorld_setBodies([]);
  }
  const next = state.system.bodies.find((b) => b.kind !== 'star' && b.index !== state.planet.bodyIndex && !made.states.has(b.index));
  if (next) {
    const body = gameState_create(state.header.seed, state.header.difficulty, next.size);
    body.system = state.system;
    body.species = state.species; // its grass tints the ground as on landing (the grass itself is not drawn)
    gamePlanets_enter(body, next.index + 1);
    made.states.set(next.index, body);
    const surface = appBodies_surface(body);
    made.scenes.set(next.index, { ...surface, index: next.index, air: surface.air ?? null, clouds: appWeather_look(body) });
    renderWorld_setBodies([...made.scenes.values()]);
  }
  const weather = new Map<number, RenderWeatherFrame | null>();
  for (const [index, body] of made.states) {
    if (index === state.planet.bodyIndex || state.header.destroyed & (1 << index)) continue;
    weather.set(index, appWeather_frame(body, tick, -1));
  }
  return weather;
}
