// @file The flight's game state and the rules that change it. Only the host calls gameState_step.
//
// Players are never removed during a flight: someone who leaves or disconnects stays as an idle character.
import { config_PLANET_RADIUS, config_TURN_SPEED, config_WALK_SPEED } from '../../shared/config';
import type { PeerProtocolHostMessage } from '../../shared/peerProtocol';
import type { PlanetMathVec3 } from './planetMath';
import {
  planetMath_cross,
  planetMath_flatten,
  planetMath_normalize,
  planetMath_randomDirection,
  planetMath_rotate,
} from './planetMath';

export interface GameStatePlayer {
  id: string;
  name: string;
  /** Unit vector from the planet center to the player's feet. */
  position: PlanetMathVec3;
  /** Unit vector along the surface, the way the player faces. */
  forward: PlanetMathVec3;
  /** Latest intent from the player, each in [-1, 1]. Positive turn = left. */
  move: number;
  turn: number;
}

export interface GameState {
  tick: number;
  players: Map<string, GameStatePlayer>;
}

export function gameState_create(): GameState {
  return { tick: 0, players: new Map() };
}

export function gameState_addPlayer(state: GameState, id: string, name: string): void {
  const position = planetMath_randomDirection();
  const forward = planetMath_flatten(planetMath_randomDirection(), position);
  state.players.set(id, { id, name, position, forward, move: 0, turn: 0 });
}

/**
 * Rebuilds the full state from the last snapshot a guest received. Used when this guest becomes host
 * in mid-flight. Anything not in the snapshot is lost, so the snapshot must carry the whole truth.
 */
export function gameState_fromSnapshot(snapshot: PeerProtocolHostMessage): GameState {
  const players = new Map<string, GameStatePlayer>();
  for (const p of snapshot.players) {
    players.set(p.id, { id: p.id, name: p.name, position: p.position, forward: p.forward, move: 0, turn: 0 });
  }
  return { tick: snapshot.tick, players };
}

export function gameState_setInput(state: GameState, id: string, move: number, turn: number): void {
  const player = state.players.get(id);
  if (!player) return;
  player.move = gameState_clamp(move);
  player.turn = gameState_clamp(turn);
}

/** Advances the world by dt seconds. */
export function gameState_step(state: GameState, dt: number): void {
  state.tick++;
  for (const player of state.players.values()) {
    if (player.turn !== 0) {
      player.forward = planetMath_rotate(player.forward, player.position, player.turn * config_TURN_SPEED * dt);
    }
    if (player.move !== 0) {
      // Walking = rotating both vectors around the axis perpendicular to them, through the planet center.
      const axis = planetMath_normalize(planetMath_cross(player.position, player.forward));
      const angle = (player.move * config_WALK_SPEED * dt) / config_PLANET_RADIUS;
      player.position = planetMath_normalize(planetMath_rotate(player.position, axis, angle));
      player.forward = planetMath_rotate(player.forward, axis, angle);
    }
    player.forward = planetMath_flatten(player.forward, player.position); // undo rounding drift
  }
}

/** What the host sends to guests (and draws itself). */
export function gameState_toSnapshot(state: GameState): PeerProtocolHostMessage {
  const players = [...state.players.values()].map((p) => ({ id: p.id, name: p.name, position: p.position, forward: p.forward }));
  return { t: 'state', tick: state.tick, players };
}

function gameState_clamp(value: number): number {
  return Number.isFinite(value) ? Math.max(-1, Math.min(1, value)) : 0;
}
