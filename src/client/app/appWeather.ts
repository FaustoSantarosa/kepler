// @file The weather for the renderer: the entered planet's clouds and the wind where the viewer stands, as plain data.
//
// The weather is a pure function of the seed and the tick (worldWeather, worldWeatherClouds), so every crew member
// sees the same sky with nothing sent over the network. Params are made once per planet (a new object restarts the run).
import type { GameState } from '../game/gameState';
import type { WorldWeatherParams } from '../game/worldWeather';
import { worldWeather_params, worldWeather_wind } from '../game/worldWeather';
import { worldWeatherClouds_view } from '../game/worldWeatherClouds';
import { gameTrig_ONE } from '../game/gameTrig';
import { worldBodyGame_of } from '../game/worldBodyGame';
import type { RenderCloudsLook } from '../render/renderClouds';
import { renderClouds_DEFAULT_LOOK } from '../render/renderClouds';
import type { RenderWeatherFrame } from '../render/renderWeather';

/** Weather params per seed and planet (the entered one, and other bodies' in the space view: appBodies). */
const made = new Map<string, WorldWeatherParams>();

/** The entered planet's cloud look: its cloud band (worldBody_clouds, always inside the atmosphere); null without air. */
export function appWeather_look(state: GameState): RenderCloudsLook | null {
  if (state.planet.air === 'none') return null;
  const band = worldBodyGame_of(state.system, state.planet.bodyIndex)?.clouds;
  if (!band) return renderClouds_DEFAULT_LOOK;
  return { altitude: band.altitude / 10, spread: band.spread / 10, color: renderClouds_DEFAULT_LOOK.color };
}

/** A planet's weather params (made once per seed and planet). */
export function appWeather_params(state: GameState): WorldWeatherParams {
  const planet = state.planet;
  const key = `${state.header.seed}/${planet.bodyIndex}`;
  let params = made.get(key);
  if (!params) {
    const shell = Math.round((state.grid.subdivision / 2 + (appWeather_look(state)?.altitude ?? renderClouds_DEFAULT_LOOK.altitude)) * 100);
    params = worldWeather_params(state.system, planet.bodyIndex, planet.air !== 'none', planet.hasSea && planet.liquid !== 'lava', shell);
    made.set(key, params);
  }
  return params;
}

/** The weather to draw at a sky tick; `viewerCell` = where the wind for the grass is read (-1: none). */
export function appWeather_frame(state: GameState, tick: number, viewerCell: number): RenderWeatherFrame | null {
  const params = appWeather_params(state);
  if (params.strength <= 0 && params.evaporation <= 0) return null;
  let wind: [number, number, number] | null = null;
  if (viewerCell >= 0) {
    const g = state.grid.positions;
    const w = worldWeather_wind(params, tick, [g[viewerCell * 3], g[viewerCell * 3 + 1], g[viewerCell * 3 + 2]]);
    wind = [w[0] / gameTrig_ONE, w[1] / gameTrig_ONE, w[2] / gameTrig_ONE];
  }
  return { ...worldWeatherClouds_view(params, tick), wind };
}
