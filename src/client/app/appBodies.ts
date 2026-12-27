// @file The other planets and moons for the renderer as they really are (surface, sea, air, clouds; no biota), in the
// space view and in the sky seen from the ground; and each one's biota built ahead for when the crew lands there.
//
// Each body's surface is built from the seed exactly as a landing would build it (gamePlanets_enter on a throwaway
// state), all behind the loading screen (appLoading), and kept for the game. Its biota are built then too (renderStock)
// but show only once landed on; its caves are built when the ship comes near (appBodies_approach). Its clouds come from the same weather as on its
// ground (appWeather, the same params object), so every body's weather runs all along in the background and landing
// shows the sky seen from afar with nothing to catch up. One body per frame gets its next weather step worked out early
// (worldWeatherClouds_prepare), so the bodies' steps fall on different frames. Drawing data only: the game state is untouched.
import { config_Z_UNIT_SIZE } from '../../shared/config';
import type { GameState } from '../game/gameState';
import { gameState_create, gameState_skyTick } from '../game/gameState';
import { gameIce_view } from '../game/gameIce';
import { gameTrig_ONE } from '../game/gameTrig';
import { worldBodyClimate_sky } from '../game/worldBodyClimate';
import { gamePlanets_enter } from '../game/gamePlanets';
import { gameShipFlight_reach } from '../game/gameShipFlight';
import { gameNature_copy } from '../game/gameNature';
import { gameTravel_populate } from '../game/gameTravel';
import { gameView_things, gameView_world } from '../game/gameView';
import { worldBodyGame_of } from '../game/worldBodyGame';
import { worldTide_height, worldTide_response, worldTide_seaLiquid } from '../game/worldTide';
import { renderBodiesAirColor_seed } from '../render/renderBodiesAirColor';
import { renderSky_palette } from '../render/renderSky';
import { renderPlanet_approach } from '../render/renderPlanet';
import { renderStock_biota } from '../render/renderStock';
import type { RenderWorldBodyScene, RenderWorldScene } from '../render/renderWorld';
import { renderWorld_setBodies } from '../render/renderWorld';
import type { RenderWeatherFrame } from '../render/renderWeather';
import { worldWeatherClouds_prepare } from '../game/worldWeatherClouds';
import { appLooks_forState } from './appLooks';
import { appWeather_frame, appWeather_look, appWeather_params } from './appWeather';

/** The game the bodies were built for (appBodies_run), their throwaway states and drawing scenes by system index. */
let made: { run: string; states: Map<number, GameState>; scenes: Map<number, RenderWorldBodyScene> } = { run: '', states: new Map(), scenes: new Map() };
/** Turn of the next body (entered planet included) to get its weather step worked out early. */
let prepareTurn = 0;
/** The body the ship is coming near to and how much of it is built ahead (renderPlanet_approach steps). */
let near = { body: -1, step: 0 };

/** Names a run's worlds: everything built for them is the same as long as this is. */
export function appBodies_run(state: GameState): string {
  return `${state.header.seed}.${state.header.difficulty}`;
}

/** The season each body's ice follows, by system index: one object for all that is drawn of it. */
const seasons = new Map<number, { value: number }>();

/** A body's moving ice for the renderer; undefined without any. */
function appBodies_ice(state: GameState): RenderWorldScene['ice'] {
  const index = state.planet.bodyIndex;
  const ice = gameIce_view(state);
  if (!ice) return undefined;
  const season = seasons.get(index) ?? { value: 0 };
  seasons.set(index, season);
  season.value = worldBodyClimate_sky(state.system, index, gameState_skyTick(state)).season / gameTrig_ONE;
  return { ...ice, season };
}

/** A planet's surface as the renderer draws it (ground, sea, caves, cloud shell, grass field): shared with the entered planet's scene. */
export function appBodies_surface(state: GameState): Omit<RenderWorldScene, 'skyColor' | 'looks'> {
  const planet = state.planet;
  return {
    ...gameView_world(state),
    key: `${appBodies_run(state)}/${planet.bodyIndex}`,
    radius: state.grid.subdivision / 2,
    zUnitSize: config_Z_UNIT_SIZE,
    palette: renderSky_palette(planet.hue, planet.air),
    seaLevel: planet.hasSea ? planet.seaLevel : null,
    liquid: planet.liquidPreset,
    tideReach: ((worldTide_height(state.system, planet.bodyIndex) * worldTide_response(worldTide_seaLiquid(state))) / 100) * config_Z_UNIT_SIZE,
    tideResponse: worldTide_response(worldTide_seaLiquid(state)) / 100,
    ice: appBodies_ice(state),
    cloudLevel: planet.cloudShell ? 520 : null,
    air: appBodies_air(state),
  };
}

/** A planet's atmosphere sphere: its shell height (worldBody airHeight, tenths of a world unit), sky color, swirls and where its gravity starts; null without air. */
function appBodies_air(state: GameState): RenderWorldBodyScene['air'] {
  if (state.planet.air === 'none') return null;
  const values = worldBodyGame_of(state.system, state.planet.bodyIndex)?.values;
  if (!values || values.airHeight <= 0) return null;
  return { height: values.airHeight / 10, kind: state.planet.air, morph: values.airMorph / 100, seed: renderBodiesAirColor_seed(state.header.seed, state.planet.bodyIndex), reach: gameShipFlight_reach('planet', state.grid.subdivision) * config_Z_UNIT_SIZE };
}

/** How many planets and moons appBodies_buildNext has to build for a run. */
export function appBodies_count(state: GameState): number {
  return state.system.bodies.filter((b) => b.kind !== 'star').length;
}

/** Builds one more body with its biota (the entered planet too: it is a far body once the crew leaves). */
export function appBodies_buildNext(state: GameState): void {
  if (made.run !== appBodies_run(state)) {
    made = { run: appBodies_run(state), states: new Map(), scenes: new Map() };
    near = { body: -1, step: 0 };
    renderWorld_setBodies([]);
  }
  const next = state.system.bodies.find((b) => b.kind !== 'star' && !made.states.has(b.index));
  if (!next) return;
  const body = gameState_create(state.header.seed, state.header.difficulty, next.size);
  body.header.planetBody = next.index + 1;
  body.system = state.system;
  body.species = state.species; // its grass tints the ground as on landing
  body.past = state.past;
  body.nature = state.nature && gameNature_copy(state.nature);
  gamePlanets_enter(body, next.index + 1);
  made.states.set(next.index, body);
  const surface = appBodies_surface(body);
  made.scenes.set(next.index, { ...surface, index: next.index, air: surface.air ?? null, clouds: appWeather_look(body) });
  renderWorld_setBodies([...made.scenes.values()]);
  if (next.index === state.planet.bodyIndex) return; // its biota are drawn already, and go to the stock when it is left
  gameTravel_populate(body); // as a first landing would fill it
  renderStock_biota({ ...surface, skyColor: 0, looks: appLooks_forState(state) }, gameView_things(body));
}

/** The crew waiting in the ship at the start, and what they wear: not seen yet, so made ready ahead like the biota. */
export function appBodies_crewAboard(state: GameState): void {
  const seen = new Set(gameView_things(state).map((thing) => thing.id));
  const crew = gameView_things(state, true).filter((thing) => !seen.has(thing.id));
  if (crew.length > 0) renderStock_biota({ ...appBodies_surface(state), grass: undefined, kinds: undefined, skyColor: 0, looks: appLooks_forState(state) }, crew);
}

/** A CB of the run with caves, one with a liquid in them if there is any; null = no caves in this run. */
export function appBodies_caveScene(state: GameState): RenderWorldScene | null {
  const caves = [...made.states.values()].map(appBodies_surface).filter((surface) => surface.cave);
  const best = caves.find((surface) => surface.cave?.seas.some((sea) => sea)) ?? caves[0];
  return best ? { ...best, skyColor: 0, looks: appLooks_forState(state) } : null;
}

/** Each frame in space: the body the ship comes near to (-1: none) gets its caves and its ground built ahead, a piece a frame. */
export function appBodies_approach(state: GameState, body: number): void {
  if (body !== near.body) near = { body, step: 0 };
  const there = made.states.get(body);
  if (!there || body === state.planet.bodyIndex || near.step > 1) return;
  renderPlanet_approach(body, { ...appBodies_surface(there), skyColor: 0, looks: appLooks_forState(state) }, near.step++);
}

/** Each frame, on the ground and in space: works out one body's next weather step early and returns the others' clouds now (by system index); every body's ice follows its season. */
export function appBodies_frame(state: GameState, tick: number): Map<number, RenderWeatherFrame | null> {
  const weather = new Map<number, RenderWeatherFrame | null>();
  for (const [index, season] of seasons) if (state.system.bodies[index]) season.value = worldBodyClimate_sky(state.system, index, tick).season / gameTrig_ONE;
  for (const [index, body] of made.states) {
    if (index === state.planet.bodyIndex || state.header.destroyed & (1 << index)) continue;
    weather.set(index, appWeather_frame(body, tick, -1));
  }
  appBodies_prepare(state, tick);
  return weather;
}

/** Works out the next weather step early for one body with air (round the built ones and the entered planet, one per frame). */
function appBodies_prepare(state: GameState, tick: number): void {
  const bodies: GameState[] = [state];
  for (const [index, body] of made.states) if (index !== state.planet.bodyIndex && body.planet.air !== 'none') bodies.push(body);
  for (let k = 0; k < bodies.length; k++) {
    const body = bodies[(prepareTurn + k) % bodies.length];
    if (body.planet.air === 'none') continue;
    if (worldWeatherClouds_prepare(appWeather_params(body), tick)) {
      prepareTurn = (prepareTurn + k + 1) % bodies.length;
      return;
    }
  }
}
