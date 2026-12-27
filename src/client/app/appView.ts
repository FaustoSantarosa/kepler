// @file Feeds the renderer: turns the flight's state into the plain scene/frame data render expects; resets on a new world.
import { config_Z_UNIT_SIZE } from '../../shared/config';
import type { GameState } from '../game/gameState';
import { gameState_SLOT, gameState_skyTick } from '../game/gameState';
import type { GameViewThing } from '../game/gameView';
import { gameView_things } from '../game/gameView';
import type { GameViewSkyOrbits } from '../game/gameViewSky';
import { gameViewSky_orbits } from '../game/gameViewSky';
import { gameShipFlight_TUNING, gameShipFlight_puller } from '../game/gameShipFlight';
import { gameShipWarp_arrivalTick, gameShipWarp_body, gameShipWarp_charged, gameShipWarp_loading, gameShipWarp_target, gameShipWarp_trails } from '../game/gameShipWarp';
import { gameShip_find, gameShip_isAboard } from '../game/gameShip';
import { gameViewKeys_marked } from '../game/gameViewKeys';
import { gameViewDoor_isEntering, gameViewDoor_lit } from '../game/gameViewDoor';
import { gameShipDevices_works } from '../game/gameShipDevices';
import { gameCast_designs } from '../game/gameCast';
import { gameConversation_partner } from '../game/gameConversation';
import { gameFlare_list } from '../game/gameFlare';
import { gameNatureGround_list } from '../game/gameNatureGround';
import { gameSwarms_at } from '../game/gameSwarms';
import { gameCaveSteam_vents } from '../game/gameCaveSteam';
import { worldTide_at } from '../game/worldTide';
import { renderAssets_set } from '../render/renderAssets';
import { renderBodiesAirColor_seed } from '../render/renderBodiesAirColor';
import { renderSky_color, renderSky_middleColor } from '../render/renderSky';
import { renderWorld_draw, renderWorld_setScene } from '../render/renderWorld';
import { renderRobotGame_SHAPE, renderRobotGame_kits } from '../render/renderRobotGame';
import { gameRobotKit_set } from '../game/gameRobotKit';
import { gameShipLights_set } from '../game/gameShipLights';
import { renderShipGame_lights } from '../render/renderShipGame';
import { appFlight_myId, appFlight_state } from './appFlight';
import { appActions_take } from './appActions';
import { appBubbles_list } from './appBubbles';
import { appLooks_forState } from './appLooks';
import { appBeat_frame } from './appBeat';
import { appSnap_frame } from './appSnap';
import { appWeather_frame, appWeather_look } from './appWeather';
import { thingTypes_get, thingTypes_id } from '../game/thingTypes';
import { appBodies_approach, appBodies_frame, appBodies_surface } from './appBodies';

/** The world currently shown (seed + planet), so the scene is rebuilt only when the planet changes. */
let shownWorld = '';
/** Space view: the tick the frame was frozen at (take-off as this browser saw it); null when not flying aboard. */
let spaceFrameTick: number | null = null;
/**
 * The things and orbits last handed to the renderer, and the state and tick they came from. Things are listed again
 * only when the tick changes: the renderer works out new targets only for a new list (between ticks nothing moves).
 */
let shown: { state: GameState | null; tick: number; things: (GameViewThing & { biota?: boolean })[]; marked: number[]; orbits: GameViewSkyOrbits | null; destroyed: number } = { state: null, tick: -1, things: [], marked: [], orbits: null, destroyed: -1 };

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
  const boarding = aboard && gameViewDoor_isEntering(state, mine.id);
  const followId = aboard && !boarding ? mine.holder : (me?.thingId ?? 0); // aboard: follow the ship
  // Flying aboard: space view in a frame that stops turning with the planet left behind (view only, per browser).
  const space = aboard && state.header.shipMode === 1 && gameShip_isAboard(state, mine);
  const skyTick = gameState_skyTick(state); // stands still during part of a warp
  if (!space) spaceFrameTick = null;
  else if (spaceFrameTick === null) spaceFrameTick = skyTick;
  const tick = state.header.tick;
  if (shown.state !== state || shown.tick !== tick) shown = { ...shown, state, tick, things: appView_things(state), marked: me ? gameViewKeys_marked(state, me) : [] };
  if (shown.orbits?.here !== state.planet.bodyIndex || shown.destroyed !== state.header.destroyed) {
    shown = { ...shown, orbits: gameViewSky_orbits(state), destroyed: state.header.destroyed };
  }
  const pullBody = space ? gameShipFlight_puller(state) : -1;
  if (space) appBodies_approach(state, pullBody >= 0 ? pullBody : gameShipWarp_body(state));
  const talkId = (mine && gameConversation_partner(state, mine.id)?.id) ?? 0;
  appSnap_frame(dt);
  appBeat_frame(dt);
  renderWorld_draw({
    things: shown.things, marked: space ? [] : shown.marked, litter: gameNatureGround_list(state), followId, talkId, boarding, shipId: gameViewDoor_lit(state, mine), start: !!mine && state.suits.get(mine.id)?.start === 1, tick: skyTick, gameTick: tick, orbits: shown.orbits, space, frameTick: spaceFrameTick ?? undefined,
    warp: space ? appView_warp(state) : null, pullBody, starTrails: space && gameShipWarp_trails(state.header), aim: space ? appView_aim(state) : null,
    swarms: space ? null : gameSwarms_at(state, tick), flares: space ? null : gameFlare_list(state),
    tide: appView_tide(state, skyTick), bubbles: appBubbles_list(state, talkId, me, space ? [] : shown.marked), actions: appActions_take(),
    weather: appWeather_frame(state, skyTick, space ? -1 : ((aboard ? state.things.get(mine.holder) : mine)?.cell ?? -1)),
    bodyWeather: appBodies_frame(state, skyTick),
  }, dt);
}

/** The run's generated models (the slowest part of the first scene; the same for every landing). */
export function appView_designs(state: GameState): void {
  renderAssets_set(gameCast_designs(state));
  appView_robotKits();
}

/** The scene for a state's planet (also used by labs through the same functions). */
export function appView_setScene(state: GameState): void {
  const planet = state.planet;
  const airSeed = renderBodiesAirColor_seed(state.header.seed, planet.bodyIndex);
  renderWorld_setScene({
    ...appBodies_surface(state),
    skyColor: renderSky_color(planet.air, airSeed),
    skyMiddleColor: renderSky_middleColor(planet.air, airSeed),
    looks: appLooks_forState(state),
    wind: planet.air === 'none' ? 0 : 1,
    haze: planet.air === 'none' ? 0 : 1,
    starSeed: state.header.seed,
    cast: gameCast_designs(state),
    clouds: appWeather_look(state),
    caveSteam: gameCaveSteam_vents(state),
  });
  appView_robotKits();
}

/** What parts each group's generated robot is made of, and how many lights the crew's ship has, for the game's rules (decision 0047): the designs are the renderer's, set with the cast above. */
function appView_robotKits(): void {
  gameRobotKit_set(renderRobotGame_kits(), renderRobotGame_SHAPE);
  gameShipLights_set(renderShipGame_lights());
}

/**
 * The things to draw, each marked biota or not: large structures (ships, the colony's dome: types with a footprint)
 * and what they hold are not; grass, rocks, life forms, robots and loose things are (hidden from space, renderWorld).
 */
function appView_things(state: GameState): (GameViewThing & { biota?: boolean })[] {
  const all: (GameViewThing & { biota?: boolean })[] = gameView_things(state);
  const large = new Set<number>();
  for (const thing of all) if (thingTypes_get(thingTypes_id(thing.typeKey)).footprint > 0) large.add(thing.id);
  for (const thing of all) if (!large.has(thing.id) && !large.has(thing.holder)) thing.biota = true; // the list was just made: ours to mark
  return all;
}

/** The tide's pullers for the renderer (world units, at a full response; each liquid scales them); none without a sea or caves (their own seas). */
function appView_tide(state: GameState, skyTick: number): { dir: [number, number, number]; height: number }[] {
  if (!state.planet.hasSea && !state.cave) return [];
  return worldTide_at(state.system, state.planet.bodyIndex, skyTick).map((pull) => ({ dir: pull.dir, height: pull.height * config_Z_UNIT_SIZE }));
}

/** The warp under way for the camera: its body, stop point and the sky tick it ends at; null when not warping. */
function appView_warp(state: GameState): { tick: number; load: number; body: number; stop: [number, number, number]; arrivalTick: number } | null {
  const h = state.header;
  const body = gameShipWarp_body(state);
  if (body < 0) return null;
  return { tick: h.shipWarp, load: h.shipWarpLoad, body, stop: [h.shipWarpX, h.shipWarpY, h.shipWarpZ], arrivalTick: gameShipWarp_arrivalTick(state) };
}

/**
 * Space view: the warp's aim disc (tangent of its angle), the body the nose targets and whether J would warp there.
 * While a warp loads, its body stays targeted; from the jump on (star trails) no contours.
 */
function appView_aim(state: GameState): { tan: number; target: number; ready: boolean } | null {
  const tan = gameShipFlight_TUNING.aimNum / gameShipFlight_TUNING.aimDen;
  if (gameShipWarp_loading(state.header)) return { tan, target: gameShipWarp_body(state), ready: true };
  if (state.header.shipWarp > 0) return null;
  const target = gameShipWarp_target(state);
  const ship = gameShip_find(state);
  const ready = !!target && !!ship && gameShipWarp_charged(state.header) && gameShipDevices_works(ship, 'negativeEnergy');
  return { tan, target: target?.body ?? -1, ready };
}
