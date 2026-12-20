// @file Feeds the renderer: turns the flight's state into the plain scene/frame data render expects; resets on a new world.
import { config_PLANET_RADIUS, config_Z_UNIT_SIZE } from '../../shared/config';
import type { GameState } from '../game/gameState';
import { gameView_things, gameView_world } from '../game/gameView';
import { renderWorld_draw, renderWorld_setScene } from '../render/renderWorld';
import { appFlight_myId, appFlight_state } from './appFlight';

/** The world currently shown (seed), so the scene is rebuilt only when the planet changes. */
let shownWorld = '';

export function appView_frame(dt: number): void {
  const state = appFlight_state();
  if (!state) {
    renderWorld_draw({ things: [], followId: 0, sky: null }, dt);
    return;
  }
  const worldKey = `${state.header.seed}`;
  if (worldKey !== shownWorld) {
    shownWorld = worldKey;
    appView_setScene(state);
  }
  const me = state.players.get(appFlight_myId());
  renderWorld_draw({ things: gameView_things(state), followId: me?.thingId ?? 0, sky: null }, dt);
}

function appView_setScene(state: GameState): void {
  const world = gameView_world(state);
  renderWorld_setScene({
    ...world,
    radius: config_PLANET_RADIUS,
    zUnitSize: config_Z_UNIT_SIZE,
    palette: [0x4f9a5a, 0xb59b6a, 0x8a8378, 0xe8e8f0, 0x3a7a8a, 0x9a5a3a],
    seaLevel: null,
    cloudLevel: null,
    skyColor: 0x6fa8dc,
    looks: new Map(),
  });
}
