// @file The weather for the renderer: the entered planet's clouds, lightning strikes and the wind where the viewer stands, as plain data.
//
// The weather is a pure function of the seed and the tick (worldWeather, worldWeatherClouds), so every crew member
// sees the same sky with nothing sent over the network. Params are made once per planet (a new object restarts the run).
import type { GameState } from '../game/gameState';
import type { WorldWeatherParams } from '../game/worldWeather';
import { worldWeather_CONFIG, worldWeather_wind } from '../game/worldWeather';
import { gameWeather_fall, gameWeather_params } from '../game/gameWeather';
import { worldWeatherStorm_between } from '../game/worldWeatherStorm';
import { worldWeatherClouds_view } from '../game/worldWeatherClouds';
import { gameTrig_ONE } from '../game/gameTrig';
import { worldBodyGame_of } from '../game/worldBodyGame';
import type { RenderCloudsLook } from '../render/renderClouds';
import { renderClouds_DEFAULT_LOOK } from '../render/renderClouds';
import type { RenderWeatherFrame } from '../render/renderWeather';

/** The entered planet's cloud look: its cloud band (worldBody_clouds, always inside the atmosphere); null without air. */
export function appWeather_look(state: GameState): RenderCloudsLook | null {
  if (state.planet.air === 'none') return null;
  const band = worldBodyGame_of(state.system, state.planet.bodyIndex)?.clouds;
  if (!band) return renderClouds_DEFAULT_LOOK;
  return { altitude: band.altitude / 10, spread: band.spread / 10, color: renderClouds_DEFAULT_LOOK.color, maxSize: worldWeather_CONFIG.size[1] / 100 };
}

/** A planet's weather params (made once per seed and planet, in client/game: the game's lightning reads the same). */
export function appWeather_params(state: GameState): WorldWeatherParams {
  return gameWeather_params(state);
}

/** The wind on a cell of the entered planet (1 = 100 %). */
export function appWeather_wind(state: GameState, tick: number, cell: number): [number, number, number] {
  const g = state.grid.positions;
  const w = worldWeather_wind(appWeather_params(state), tick, [g[cell * 3], g[cell * 3 + 1], g[cell * 3 + 2]]);
  return [w[0] / gameTrig_ONE, w[1] / gameTrig_ONE, w[2] / gameTrig_ONE];
}

/** The cells lightning struck on the entered planet in these sky ticks (both included). */
export function appWeather_struck(state: GameState, from: number, to: number): number[] {
  const params = appWeather_params(state);
  return state.planet.air === 'none' || params.evaporation <= 0 ? [] : worldWeatherStorm_between(params, state.grid, from, to).flatMap((strike) => strike.cells);
}

/** The weather to draw at a sky tick; `viewerCell` = where the wind for the grass is read (-1: none). */
export function appWeather_frame(state: GameState, tick: number, viewerCell: number): RenderWeatherFrame | null {
  const params = appWeather_params(state);
  if (params.strength <= 0 && params.evaporation <= 0) return null;
  const g = state.grid.positions;
  const wind = viewerCell >= 0 ? appWeather_wind(state, tick, viewerCell) : null;
  // Strikes from the last second (drawing shows each for a blink after its tick) and those still to come this step;
  // only where someone stands on the planet (from space, or for other bodies, none).
  const st = params.settings.stepTicks;
  const strikes = viewerCell < 0 ? [] : worldWeatherStorm_between(params, state.grid, tick - 20, (Math.floor(tick / st) + 1) * st - 1).map((strike) => ({
    id: strike.id, cloud: strike.cloud, tick: strike.tick, puff: strike.puff / 1000,
    ends: strike.cells.map((cell) => ({ cell, dir: [g[cell * 3], g[cell * 3 + 1], g[cell * 3 + 2]] as [number, number, number] })),
  }));
  const viewer: [number, number, number] | null = viewerCell >= 0 ? [g[viewerCell * 3], g[viewerCell * 3 + 1], g[viewerCell * 3 + 2]] : null;
  return { ...worldWeatherClouds_view(params, tick), wind, strikes, viewer, fall: gameWeather_fall(state) };
}
