// @file A player's hand and jump keys turned into actions: gestures (tap, throw, drop), grab, use, punch, unpack/pack, helmet.
import { peerProtocol_KEY } from '../../shared/peerProtocol';
import type { GameState, GameStatePlayer, GameStateThing } from './gameState';
import { gameMove_jump } from './gameMove';

export function gameControls_apply(state: GameState, player: GameStatePlayer, thing: GameStateThing, canAct: boolean): void {
  const pressed = player.keys & ~player.prevKeys;
  if (canAct && pressed & peerProtocol_KEY.jump) gameMove_jump(state, thing);
}
