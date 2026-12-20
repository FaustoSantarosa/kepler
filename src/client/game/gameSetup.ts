// @file Starts a flight's state: the world base from the seed (ground, generated types) and, for a new flight, its things and crew.
import type { PeerProtocolHeader } from '../../shared/peerProtocol';
import type { GameState } from './gameState';
import { gameState_create } from './gameState';
import { gameWorld_addAstronaut, gameWorld_populate } from './gameWorld';

export interface GameSetupPlayer {
  id: string;
  name: string;
}

/** Everything that follows from the seed alone (never sent): the grid, the ground heights. No things. */
export function gameSetup_base(header: Pick<PeerProtocolHeader, 'seed' | 'difficulty'>): GameState {
  return gameState_create(header.seed, header.difficulty);
}

/** A brand-new flight: base + things + one astronaut per player (in seat order). */
export function gameSetup_new(seed: number, difficulty: number, players: GameSetupPlayer[], crewName: string): GameState {
  const state = gameSetup_base({ seed, difficulty });
  state.crewName = crewName;
  gameWorld_populate(state);
  for (const player of players) gameWorld_addAstronaut(state, player.id, player.name);
  return state;
}
