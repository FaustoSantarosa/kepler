// @file Feeds the renderer: turns the flight's state into the plain scene/frame data render expects; resets on a new world.
import { config_Z_UNIT_SIZE } from '../../shared/config';
import type { GameState } from '../game/gameState';
import { gameState_SLOT, gameState_skyTick } from '../game/gameState';
import type { GameViewThing } from '../game/gameView';
import { gameView_things } from '../game/gameView';
import type { GameViewSkyOrbits } from '../game/gameViewSky';
import { gameViewSky_orbits } from '../game/gameViewSky';
import { gameShipFlight_TUNING, gameShipFlight_trails, gameShipFlight_puller, gameShipFlight_warpBody, gameShipFlight_warpCharged, gameShipFlight_warpLoading, gameShipFlight_warpTarget } from '../game/gameShipFlight';
import { gameShip_find } from '../game/gameShip';
import { gameShipDevices_works } from '../game/gameShipDevices';
import { gameCast_designs } from '../game/gameCast';
import { gameSwarms_at } from '../game/gameSwarms';
import { gameCaveSteam_vents } from '../game/gameCaveSteam';
import { worldTide_at } from '../game/worldTide';
import { renderSky_color, renderSky_middleColor } from '../render/renderSky';
import { renderWorld_draw, renderWorld_setScene } from '../render/renderWorld';
import { appFlight_myId, appFlight_state } from './appFlight';
import { appActions_take } from './appActions';
import { appBubbles_list } from './appBubbles';
import { appLooks_forState } from './appLooks';
import { appWeather_frame, appWeather_look } from './appWeather';
import { thingTypes_get, thingTypes_id } from '../game/thingTypes';
import { appBodies_frame, appBodies_surface } from './appBodies';

/** The world currently shown (seed + planet), so the scene is rebuilt only when the planet changes. */
let shownWorld = '';
/** Space view: the tick the frame was frozen at (take-off as this browser saw it); null when not flying aboard. */
let spaceFrameTick: number | null = null;
/**
 * The things and orbits last handed to the renderer, and the state and tick they came from. Things are listed again
 * only when the tick changes: the renderer works out new targets only for a new list (between ticks nothing moves).
 */
let shown: { state: GameState | null; tick: number; things: (GameViewThing & { biota?: boolean })[]; orbits: GameViewSkyOrbits | null; destroyed: number } = { state: null, tick: -1, things: [], orbits: null, destroyed: -1 };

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
  if (shown.state !== state || shown.tick !== tick) shown = { ...shown, state, tick, things: appView_things(state) };
  if (shown.orbits?.here !== state.planet.bodyIndex || shown.destroyed !== state.header.destroyed) {
    shown = { ...shown, orbits: gameViewSky_orbits(state), destroyed: state.header.destroyed };
  }
  renderWorld_draw({
    things: shown.things, followId, tick: skyTick, orbits: shown.orbits, space, frameTick: spaceFrameTick ?? undefined,
    warp: space ? state.header.shipWarp : 0, pullBody: space ? gameShipFlight_puller(state) : -1, starTrails: space && gameShipFlight_trails(state.header), aim: space ? appView_aim(state) : null,
    swarms: space ? [] : gameSwarms_at(state, tick).map(({ kind, center }) => ({ ...kind, center })),
    tide: appView_tide(state, skyTick), bubbles: appBubbles_list(), actions: appActions_take(),
    weather: appWeather_frame(state, skyTick, space ? -1 : ((aboard ? state.things.get(mine.holder) : mine)?.cell ?? -1)),
    bodyWeather: appBodies_frame(state, space, skyTick),
  }, dt);
}

/** The scene for a state's planet (also used by labs through the same functions). */
export function appView_setScene(state: GameState): void {
  const planet = state.planet;
  renderWorld_setScene({
    ...appBodies_surface(state),
    skyColor: renderSky_color(planet.air),
    skyMiddleColor: renderSky_middleColor(planet.air),
    looks: appLooks_forState(state),
    wind: planet.air === 'none' ? 0 : 1,
    haze: planet.air === 'none' ? 0 : 1,
    starSeed: state.header.seed,
    cast: gameCast_designs(state),
    clouds: appWeather_look(state),
    caveSteam: gameCaveSteam_vents(state),
  });
}

/**
 * The things to draw, each marked biota or not: large structures (ships, the colony's dome: types with a footprint)
 * and what they hold are not; grass, rocks, life forms, robots and loose things are (hidden from space, renderWorld).
 */
function appView_things(state: GameState): (GameViewThing & { biota?: boolean })[] {
  const all = gameView_things(state);
  const large = new Set(all.filter((thing) => thingTypes_get(thingTypes_id(thing.typeKey)).footprint > 0).map((thing) => thing.id));
  return all.map((thing) => (large.has(thing.id) || large.has(thing.holder) ? thing : { ...thing, biota: true }));
}

/** The tide's pullers for the renderer (world units, at a full response; each liquid scales them); none without a sea or caves (their own seas). */
function appView_tide(state: GameState, skyTick: number): { dir: [number, number, number]; height: number }[] {
  if (!state.planet.hasSea && !state.cave) return [];
  return worldTide_at(state.system, state.planet.bodyIndex, skyTick).map((pull) => ({ dir: pull.dir, height: pull.height * config_Z_UNIT_SIZE }));
}

/**
 * Space view: the warp's aim disc (tangent of its angle), the body the nose targets and whether J would warp there.
 * While a warp loads, its body stays targeted; from the jump on (star trails) no contours.
 */
function appView_aim(state: GameState): { tan: number; target: number; ready: boolean } | null {
  const tan = gameShipFlight_TUNING.aimNum / gameShipFlight_TUNING.aimDen;
  if (gameShipFlight_warpLoading(state.header)) return { tan, target: gameShipFlight_warpBody(state), ready: true };
  if (state.header.shipWarp > 0) return null;
  const target = gameShipFlight_warpTarget(state);
  const ship = gameShip_find(state);
  const ready = !!target && !!ship && gameShipFlight_warpCharged(state.header) && gameShipDevices_works(ship, 'warp');
  return { tan, target: target?.body ?? -1, ready };
}
