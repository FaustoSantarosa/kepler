// @file The entered planet's weather params (made once per seed and planet, shared with drawing through appWeather; with
// the freezing test that turns rain into snow), lightning hits (an event per end cell naming the highest thing standing
// there, no damage yet) and the radio jammed while a storm or blizzard is near a crew member.
//
// The weather is a pure function of the seed and the sky tick (worldWeather, worldWeatherClouds, worldWeatherStorm):
// nothing here is stored in the state; only the hit events are sent (by the host, as every event).
import { gameCave_LAYER } from './gameCave';
import { gameEvents_KIND } from './gameEvents';
import { gameIce_frozen } from './gameIce';
import type { GameState } from './gameState';
import { gameState_event, gameState_skyTick } from './gameState';
import type { WorldWeatherParams } from './worldWeather';
import { worldWeather_params } from './worldWeather';
import { worldBodyGame_of } from './worldBodyGame';
import { worldWeatherStorm_between } from './worldWeatherStorm';
import { worldWeatherClouds_at, worldWeatherClouds_SCALE, worldWeatherClouds_storm } from './worldWeatherClouds';
import type { WorldWeatherGround, WorldWeatherVec } from './worldWeather';
import { worldWeather_cellUnder, worldWeather_ground } from './worldWeather';
import { worldBodyMap_SURFACE } from './worldBodyMap';
import { gameCrew_list } from './gameCrew';
import type { WorldBodyGameFall } from './worldBodyGame';
import { worldBody_CONFIG } from './worldBody';
import { worldBodyClimate_delta, worldBodyClimate_sky } from './worldBodyClimate';

const P = worldWeatherClouds_SCALE;

/** Cloud shell height (world units) when the body has no cloud band of its own (renderClouds' default look). */
export const gameWeather_DEFAULT_ALTITUDE = 4.5;

/** Weather params per seed and planet (a new object would restart the clouds' run). */
const made = new Map<string, WorldWeatherParams>();
/** Last sky tick checked for strikes, per body (the sky tick stands still during part of a warp). */
const checked = new Map<number, number>();

/** The entered planet's weather params. */
export function gameWeather_params(state: GameState): WorldWeatherParams {
  const planet = state.planet;
  const key = `${state.header.seed}/${planet.bodyIndex}/${planet.air}`; // life can change the air
  let params = made.get(key);
  if (!params) {
    const band = planet.air === 'none' ? null : worldBodyGame_of(state.system, planet.bodyIndex)?.clouds;
    const altitude = band ? band.altitude / 10 : gameWeather_DEFAULT_ALTITUDE;
    const shell = Math.round((state.grid.subdivision / 2 + altitude) * 100);
    params = { ...worldWeather_params(state.system, planet.bodyIndex, planet.air !== 'none', shell), cold: gameWeather_coldTest(state), ground: gameWeather_ground(state) };
    made.set(key, params);
  }
  return params;
}

/**
 * Each tick on the entered planet: strikes landing now register what they hit (event `lightning`: a = cell, b = thing
 * or 0); once a weather step, a storm or blizzard near a crew member keeps the radio jammed (`header.storm`, counted
 * down by gameStory, which says when it ends).
 */
export function gameWeather_tick(state: GameState): void {
  if (state.planet.air === 'none') return;
  const tick = gameState_skyTick(state);
  const last = checked.get(state.here);
  checked.set(state.here, tick);
  if (last === undefined || tick <= last || tick - last > 20) return; // only ticks really lived through
  const params = gameWeather_params(state);
  if (params.evaporation <= 0) return;
  const st = params.settings.stepTicks;
  if (Math.floor(tick / st) !== Math.floor(last / st) && gameWeather_stormOverCrew(state, params, tick)) {
    if (state.header.storm === 0) gameState_event(state, gameEvents_KIND.storm, 1);
    state.header.storm = Math.max(state.header.storm, st * 3);
  }
  for (const strike of worldWeatherStorm_between(params, state.grid, last + 1, tick)) {
    for (const cell of strike.cells) {
      let hit = 0;
      let top = -Infinity;
      for (const thing of state.things.values()) {
        if (thing.cell !== cell || thing.holder !== 0 || thing.body !== state.here || thing.layer === gameCave_LAYER || thing.z <= top) continue;
        top = thing.z;
        hit = thing.id;
      }
      gameState_event(state, gameEvents_KIND.lightning, cell, hit);
    }
  }
}

/** Whether a storm or blizzard cloud is within `interferenceReach` of a crew astronaut on this planet (on the cloud shell). */
function gameWeather_stormOverCrew(state: GameState, params: WorldWeatherParams, tick: number): boolean {
  const storms = worldWeatherClouds_at(params, tick).now.filter((cloud) => worldWeatherClouds_storm(params, cloud));
  if (storms.length === 0) return false;
  const g = state.grid.positions;
  for (const astro of gameCrew_list(state)) {
    if (astro.body !== state.here || astro.health <= 0) continue;
    let carrier = astro;
    while (carrier.holder !== 0 && state.things.has(carrier.holder)) carrier = state.things.get(carrier.holder)!;
    const c = carrier.cell;
    const length = Math.max(1, Math.floor(Math.sqrt(g[c * 3] * g[c * 3] + g[c * 3 + 1] * g[c * 3 + 1] + g[c * 3 + 2] * g[c * 3 + 2])));
    const at = [0, 1, 2].map((k) => Math.trunc((g[c * 3 + k] * P) / length));
    for (const cloud of storms) {
      const d = [0, 1, 2].map((k) => cloud.at[k] - at[k]);
      // Chord on the shell in world units × 100 (as worldWeatherClouds measures density).
      const distance = Math.floor((Math.floor(Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2])) * params.radius) / P);
      if (distance < params.settings.interferenceReach) return true;
    }
  }
  return false;
}

/** What the entered planet's rain and snow are made of (worldBodyGame_fall; water when the body is not generated). */
export function gameWeather_fall(state: GameState): WorldBodyGameFall {
  return worldBodyGame_of(state.system, state.planet.bodyIndex)?.fall ?? 'water';
}

/** The entered planet's ground for cloud birth: sea open at that moment (not ice, not lava) or not, and the temperature right now. */
function gameWeather_ground(state: GameState): (at: WorldWeatherVec, tick: number) => WorldWeatherGround {
  const planet = state.planet;
  const game = worldBodyGame_of(state.system, planet.bodyIndex);
  const open = planet.hasSea && planet.liquid !== 'lava';
  const temperature = gameWeather_temperature(state);
  return worldWeather_ground(state.grid, (cell, tick) => open && game?.map.surface[cell] === worldBodyMap_SURFACE.sea && !gameIce_frozen(state, cell, tick), temperature);
}

/** A cell's temperature at a tick: middle + day and season swing (worldBodyClimate). */
function gameWeather_temperature(state: GameState): (cell: number, tick: number) => number {
  const { system } = state;
  const planet = state.planet;
  const index = planet.bodyIndex;
  const temperatures = planet.temperatures;
  const middle = planet.temperature;
  const game = worldBodyGame_of(system, index);
  const size = system.bodies[index]?.size ?? 0;
  return (cell, tick) => {
    const sky = game ? worldBodyClimate_sky(system, index, tick) : null;
    return (temperatures[cell] ?? middle) + (game && sky ? worldBodyClimate_delta(game.climate, size, cell, sky) : 0);
  };
}

/**
 * The body's freezing test for precipitation: the ground cell under a point (found by walking from the last one asked),
 * its temperature right now (middle + day and season swing, worldBodyClimate), at or under the freezing point of the
 * body's precipitation liquid (worldBodyGame_fall: sea, else cave liquid, else carbon).
 */
function gameWeather_coldTest(state: GameState): (at: WorldWeatherVec, tick: number) => boolean {
  const { grid } = state;
  const temperatureAt = gameWeather_temperature(state);
  const freezing = worldBody_CONFIG.freezing[gameWeather_fall(state)];
  let cell = 0;
  return (at, tick) => {
    cell = worldWeather_cellUnder(grid, at, cell);
    return temperatureAt(cell, tick) <= freezing;
  };
}
