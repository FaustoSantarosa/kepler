// @file Pause and ready: anyone pauses (P); then each player presses P (or clicks Ready) to mark ready; all ready -> go on.
//
// Paused time does not count toward the score (header.activeTicks stops). Players who are offline count as ready
// (the app marks them), so they never block the others. A disconnect pauses the game (the app calls gamePause_pause).
import { peerProtocol_KEY } from '../../shared/peerProtocol';
import type { GameState } from './gameState';
import { gameState_event } from './gameState';
import { gameEvents_KIND } from './gameEvents';

/** Returns true while paused (the tick does nothing else). */
export function gamePause_tick(state: GameState): boolean {
  const pressedBy: string[] = [];
  for (const player of state.players.values()) {
    if (player.keys & peerProtocol_KEY.pause && !(player.prevKeys & peerProtocol_KEY.pause)) pressedBy.push(player.id);
  }
  if (!state.header.paused) {
    if (pressedBy.length === 0) return false;
    gamePause_pause(state);
    gamePause_rememberKeys(state);
    return true;
  }
  for (const id of pressedBy) {
    const player = state.players.get(id);
    if (player) player.ready = player.ready ? 0 : 1;
  }
  gamePause_rememberKeys(state);
  if ([...state.players.values()].every((p) => p.ready)) {
    state.header.paused = 0;
    gameState_event(state, gameEvents_KIND.resume);
  }
  return true;
}

export function gamePause_pause(state: GameState): void {
  if (state.header.paused || state.header.gameOver) return;
  state.header.paused = 1;
  for (const player of state.players.values()) player.ready = 0;
  gameState_event(state, gameEvents_KIND.pause);
}

function gamePause_rememberKeys(state: GameState): void {
  for (const player of state.players.values()) player.prevKeys = player.keys;
}
