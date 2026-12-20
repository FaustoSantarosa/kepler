// @file Feeds the renderer: turns the flight's state into the plain scene/frame data render expects; resets on a new world.
import { config_Z_UNIT_SIZE } from '../../shared/config';
import type { GameState } from '../game/gameState';
import { gameState_SLOT } from '../game/gameState';
import { gameView_frameTurn, gameView_sky, gameView_things, gameView_world } from '../game/gameView';
import { gameTrig_STEPS } from '../game/gameTrig';
import { renderSky_cloudCount, renderSky_color, renderSky_fromIntegers, renderSky_palette, renderSky_trueScale } from '../render/renderSky';
import { renderWorld_draw, renderWorld_setScene } from '../render/renderWorld';
import { appFlight_myId, appFlight_state } from './appFlight';
import { appActions_take } from './appActions';
import { appBubbles_list } from './appBubbles';
import { appLooks_forState } from './appLooks';

/** The world currently shown (seed + planet), so the scene is rebuilt only when the planet changes. */
let shownWorld = '';
/** Space view: the tick the frame was frozen at (take-off as this browser saw it); null when not flying aboard. */
let spaceFrameTick: number | null = null;

export function appView_frame(dt: number): void {
  const state = appFlight_state();
  if (!state) {
    renderWorld_draw({ things: [], followId: 0, sky: null }, dt);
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
  if (!space) spaceFrameTick = null;
  else if (spaceFrameTick === null) spaceFrameTick = state.header.tick;
  const sky = spaceFrameTick === null ? renderSky_fromIntegers(gameView_sky(state)) : renderSky_trueScale(gameView_sky(state, spaceFrameTick));
  const turn = spaceFrameTick === null ? 0 : (gameView_frameTurn(state, spaceFrameTick) * Math.PI * 2) / gameTrig_STEPS;
  renderWorld_draw({ things: gameView_things(state), followId, sky, space, turn, bubbles: appBubbles_list(), actions: appActions_take() }, dt);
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
    cloudLevel: planet.layers >= 3 && planet.air !== 'none' ? 520 : null,
    skyColor: renderSky_color(planet.air),
    looks: appLooks_forState(state),
    wind: planet.air === 'none' ? 0 : 1,
    clouds: { count: renderSky_cloudCount(planet.air), seed: state.header.seed + planet.bodyIndex * 7919, altitude: 4.5, color: 0xffffff },
  });
}
