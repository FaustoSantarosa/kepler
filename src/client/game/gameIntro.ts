// @file The robot's introduction before the game begins: page by page, each once every player has pressed J; then the black lifts and the game starts.
//
// Host only, like every rule. header.intro = the page (1…), then minus the ticks the black still takes to lift; 0 = the
// game runs. header.introReady = a bit per player, by seat, done with this page. Meanwhile the game stands still, as in a
// pause. Everything is in the header, so guests see each press at once and a new host carries on. The words: gameIntroText.
import { peerProtocol_KEY } from '../../shared/peerProtocol';
import { gameCrashRobot_arrive } from './gameCrashRobot';
import { gameIntroFacts_robot, gameIntroFacts_pages } from './gameIntroFacts';
import type { GameState, GameStatePlayer } from './gameState';

/** Ticks from the last page to the game: the black lifts meanwhile (app/appIntro). */
export const gameIntro_LIFT_TICKS = 36;

export function gameIntro_begin(state: GameState): void {
  state.header.intro = 1;
}

/** Whether a player (by seat) is done with this page. */
export function gameIntro_isDone(state: GameState, seat: number): boolean {
  return ((state.header.introReady >> seat) & 1) === 1;
}

/** This player is done with the page. */
export function gameIntro_done(state: GameState, player: GameStatePlayer): void {
  if (state.header.intro > 0) state.header.introReady |= 1 << [...state.players.keys()].indexOf(player.id);
}

/** Returns true while it lasts (the tick does nothing else). */
export function gameIntro_tick(state: GameState): boolean {
  const { header } = state;
  if (header.intro === 0) return false;
  const robot = gameIntroFacts_robot(state);
  if (robot) gameCrashRobot_arrive(state, robot); // what it lost in the crash, which it is about to tell
  if (header.intro < 0) header.intro++;
  else gameIntro_page(state);
  for (const player of state.players.values()) player.prevKeys = player.keys;
  return true;
}

function gameIntro_page(state: GameState): void {
  const { header } = state;
  for (const player of state.players.values()) {
    if (player.keys & peerProtocol_KEY.leftHand && !(player.prevKeys & peerProtocol_KEY.leftHand)) gameIntro_done(state, player);
  }
  if (![...state.players.keys()].every((_, seat) => gameIntro_isDone(state, seat))) return;
  header.introReady = 0;
  header.intro = header.intro < gameIntroFacts_pages(state).length ? header.intro + 1 : -gameIntro_LIFT_TICKS;
}
