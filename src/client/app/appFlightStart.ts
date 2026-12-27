// @file The first state of a flight, from its options: a loaded game at once, a new world once its past is made (app/appPast).
import type { GameSetupPlayer } from '../game/gameSetup';
import { gameIntro_begin } from '../game/gameIntro';
import { gameSetup_begin, gameSetup_new } from '../game/gameSetup';
import type { GameState } from '../game/gameState';
import type { AppFlightOptions } from './appFlight';
import { appPast_make } from './appPast';

/** Gives the state to `done`, before returning when there is nothing to wait for. */
export function appFlightStart_make(seed: number, options: AppFlightOptions, players: GameSetupPlayer[], done: (state: GameState) => void): void {
  const loaded = options.loaded?.();
  if (loaded) return done(appFlightStart_flags(loaded, options));
  const appFlightStart_new = (before?: Parameters<typeof gameSetup_new>[6]): void => {
    const state = gameSetup_new(seed, options.difficulty, players, options.crewName, options.body ?? -1, options.npc ?? 0, before);
    gameSetup_begin(state, options);
    if (options.intro) gameIntro_begin(state);
    done(appFlightStart_flags(state, options));
  };
  if (!options.past) return appFlightStart_new();
  appPast_make(seed, options.past).then(appFlightStart_new, (error) => {
    console.warn('[appPast] flying without a past:', error);
    appFlightStart_new();
  });
}

function appFlightStart_flags(state: GameState, options: AppFlightOptions): GameState {
  if (options.robotName) state.robotName = options.robotName;
  if (options.immortal) state.header.immortal = 1;
  if (options.infinite) state.header.infinite = 1;
  return state;
}
