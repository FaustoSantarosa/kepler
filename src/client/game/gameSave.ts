// @file Save files (time machine): the whole state as a binary keyframe in base64 inside a small JSON wrapper.
//
// Any crew member can save from their own copy (a guest's copy is complete, see gameSync).
// Loading rebuilds the world from the seed and puts players back in their seats (gameSave_assignSeats).
import { config_TICK_RATE_HZ } from '../../shared/config';
import { peerProtocol_decode, peerProtocol_encode } from '../../shared/peerProtocol';
import { gameRules_removeThing } from './gameRules';
import type { GameState } from './gameState';
import { gameSync_fromKeyframe, gameSync_keyframe } from './gameSync';

export const gameSave_FORMAT = 1;

export interface GameSaveFile {
  kepler: number;
  crewName: string;
  difficulty: number;
  minutes: number;
  gameOver: boolean;
  /** Player names in seat order. */
  seats: string[];
  /** Base64 of the binary keyframe. */
  data: string;
}

export function gameSave_minutes(state: GameState): number {
  return Math.floor(state.header.activeTicks / (config_TICK_RATE_HZ * 60));
}

export function gameSave_write(state: GameState): GameSaveFile {
  const bytes = peerProtocol_encode(gameSync_keyframe(state));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return {
    kepler: gameSave_FORMAT,
    crewName: state.crewName,
    difficulty: state.header.difficulty,
    minutes: gameSave_minutes(state),
    gameOver: state.header.gameOver !== 0,
    seats: [...state.players.values()].map((p) => p.name),
    data: btoa(binary),
  };
}

/** Parses a save file's text. Returns null if it is not a Kepler save. */
export function gameSave_read(text: string): { file: GameSaveFile; state: GameState } | null {
  try {
    const file = JSON.parse(text) as GameSaveFile;
    if (typeof file !== 'object' || file === null || typeof file.data !== 'string' || !Array.isArray(file.seats)) return null;
    const binary = atob(file.data);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const message = peerProtocol_decode(bytes);
    if (!message || message.t !== 'keyframe') return null;
    return { file, state: gameSync_fromKeyframe(message) };
  } catch {
    return null;
  }
}

/**
 * Gives seat i (players in saved order) to member seatIds[i]. A null seat is a member who did not come back:
 * their astronaut and everything it carries are removed. The game starts paused so everyone can get ready.
 */
export function gameSave_assignSeats(state: GameState, seatIds: (string | null)[]): void {
  const old = [...state.players.values()];
  state.players.clear();
  old.forEach((player, i) => {
    const id = seatIds[i];
    if (id) {
      state.players.set(id, { ...player, id, keys: 0, prevKeys: 0, ready: 0 });
    } else {
      gameRules_removeThing(state, player.thingId);
    }
  });
  state.events = [];
  state.header.paused = 1;
}
