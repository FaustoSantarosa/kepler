// @file Feeds the renderer: turns the flight's state into the plain scene/frame data render expects; resets on a new world.
import { config_Z_UNIT_SIZE } from '../../shared/config';
import type { GameState } from '../game/gameState';
import { gameState_SLOT, gameState_skyTick } from '../game/gameState';
import type { GameViewThing } from '../game/gameView';
import { gameView_things, gameView_world } from '../game/gameView';
import type { GameViewSkyOrbits } from '../game/gameViewSky';
import { gameViewSky_orbits } from '../game/gameViewSky';
import { worldTide_at, worldTide_height } from '../game/worldTide';
import { renderSky_cloudCount, renderSky_color, renderSky_middleColor, renderSky_palette } from '../render/renderSky';
import { renderWorld_draw, renderWorld_setScene } from '../render/renderWorld';
import { appFlight_myId, appFlight_state } from './appFlight';
import { appActions_take } from './appActions';
import { appBubbles_list } from './appBubbles';
import { appLooks_forState } from './appLooks';

/** The world currently shown (seed + planet), so the scene is rebuilt only when the planet changes. */
let shownWorld = '';
/** Space view: the tick the frame was frozen at (take-off as this browser saw it); null when not flying aboard. */
let spaceFrameTick: number | null = null;
/**
 * The things and orbits last handed to the renderer, and the state and tick they came from. Things are listed again
 * only when the tick changes: the renderer works out new targets only for a new list (between ticks nothing moves).
 */
let shown: { state: GameState | null; tick: number; things: GameViewThing[]; orbits: GameViewSkyOrbits | null; destroyed: number } = { state: null, tick: -1, things: [], orbits: null, destroyed: -1 };

export function appView_frame(dt: number): void {
  const state = appFlight_state();
  if (!state) {
    renderWorld_draw({ things: [], followId: 0 }, dt);
    return;
  }
  const worldKey = `${state.header.seed}/${state.planet.bodyIndex}`;
  if (worldKey !== shownWorld) {
    shownWorld = worldKey;
    appView_setScene(state);
  }
  const me = state.players.get(appFlight_myId());
  const mine = me ? state.things.get(me.thingId) : undefined;
  const aboard = !!mine && mine.holder !== 0 && mine.slot === gameState_SLOT.aboard;
  const followId = aboard && mine ? mine.holder : (me?.thingId ?? 0); // aboard: follow the ship
  // Flying aboard: space view in a frame that stops turning with the planet left behind (view only, per browser).
  const space = aboard && state.header.shipMode === 1;
  const skyTick = gameState_skyTick(state); // stands still during part of a warp
  if (!space) spaceFrameTick = null;
  else if (spaceFrameTick === null) spaceFrameTick = skyTick;
  const tick = state.header.tick;
  if (shown.state !== state || shown.tick !== tick) shown = { ...shown, state, tick, things: gameView_things(state) };
  if (shown.orbits?.here !== state.planet.bodyIndex || shown.destroyed !== state.header.destroyed) {
    shown = { ...shown, orbits: gameViewSky_orbits(state), destroyed: state.header.destroyed };
  }
  renderWorld_draw({
    things: shown.things, followId, tick: skyTick, orbits: shown.orbits, space, frameTick: spaceFrameTick ?? undefined,
    warp: space ? state.header.shipWarp : 0, tide: appView_tide(state, skyTick), bubbles: appBubbles_list(), actions: appActions_take(),
  }, dt);
}

/** The scene for a state's planet (also used by labs through the same functions). */
export function appView_setScene(state: GameState): void {
  const planet = state.planet;
  renderWorld_setScene({
    ...gameView_world(state),
    radius: state.grid.subdivision / 2,
    zUnitSize: config_Z_UNIT_SIZE,
    palette: renderSky_palette(planet.hue, planet.air),
    seaLevel: planet.hasSea ? planet.seaLevel : null,
    liquid: planet.air === 'methane' ? 'methane' : 'water',
    tideReach: worldTide_height(state.system, planet.bodyIndex) * config_Z_UNIT_SIZE,
    cloudLevel: planet.layers >= 3 && planet.air !== 'none' ? 520 : null,
    skyColor: renderSky_color(planet.air),
    skyMiddleColor: renderSky_middleColor(planet.air),
    looks: appLooks_forState(state),
    wind: planet.air === 'none' ? 0 : 1,
    haze: planet.air === 'none' ? 0 : 1,
    starSeed: state.header.seed,
    clouds: { count: renderSky_cloudCount(planet.air), seed: state.header.seed + planet.bodyIndex * 7919, altitude: 4.5, color: 0xffffff },
  });
}

/** The sea's tide for the renderer (world units); null with no sea or no tide-locked moon. */
function appView_tide(state: GameState, skyTick: number): { dir: [number, number, number]; height: number } | null {
  if (!state.planet.hasSea) return null;
  const now = worldTide_at(state.system, state.planet.bodyIndex, skyTick);
  return now ? { dir: now.dir, height: now.height * config_Z_UNIT_SIZE } : null;
}
