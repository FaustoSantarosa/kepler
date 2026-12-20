// @file Feeds the renderer: turns the flight's state into the plain scene/frame data render expects; resets on a new world.
import { config_Z_UNIT_SIZE } from '../../shared/config';
import type { GameState } from '../game/gameState';
import { gameState_SLOT } from '../game/gameState';
import { gameView_sky, gameView_things, gameView_world } from '../game/gameView';
import { renderSky_cloudCount, renderSky_color, renderSky_fromIntegers, renderSky_grassColor, renderSky_palette } from '../render/renderSky';
import { renderWorld_draw, renderWorld_setScene } from '../render/renderWorld';
import { appFlight_myId, appFlight_state } from './appFlight';
import { appActions_take } from './appActions';
import { appBubbles_list } from './appBubbles';
import { appLooks_forState } from './appLooks';

/** The world currently shown (seed + planet), so the scene is rebuilt only when the planet changes. */
let shownWorld = '';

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
  const followId = mine && mine.holder !== 0 && mine.slot === gameState_SLOT.aboard ? mine.holder : (me?.thingId ?? 0); // aboard: follow the ship
  renderWorld_draw({ things: gameView_things(state), followId, sky: renderSky_fromIntegers(gameView_sky(state)), bubbles: appBubbles_list(), actions: appActions_take() }, dt);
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
    grassColor: renderSky_grassColor(planet.hue),
    wind: planet.air === 'none' ? 0 : 1,
    clouds: { count: renderSky_cloudCount(planet.air), seed: state.header.seed + planet.bodyIndex * 7919, altitude: 4.5, color: 0xffffff },
  });
}
