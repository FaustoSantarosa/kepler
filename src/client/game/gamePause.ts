// @file Pause and ready: anyone pauses (P); every online player marks ready; all ready -> the game continues.
import type { GameState } from './gameState';

/** Returns true while paused (the tick does nothing else). */
export function gamePause_tick(state: GameState): boolean {
  return state.header.paused === 1;
}
