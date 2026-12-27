// @file Save files (time machine): the whole state as a binary keyframe in base64 inside a small JSON wrapper.
//
// Any crew member can save from their own copy (a guest's copy is complete, see gameSync).
// Loading rebuilds the world from the seed and puts players back in their seats (gameSave_assignSeats).
import { config_TICK_RATE_HZ } from '../../shared/config';
import type { PeerProtocolKeyframe } from '../../shared/peerProtocol';
import { peerProtocol_decode, peerProtocol_encode } from '../../shared/peerProtocol';
import { gameRules_removeThing } from './gameRules';
import type { GameState } from './gameState';
import { gameSync_fromKeyframe, gameSync_keyframe } from './gameSync';

/** 6: histories with more cards, clues and errands (decision 0125). 5: ecosystems with their packs and opinions (decision 0089). 4: seas that freeze and melt, on other ground (decision 0088). 2: a past and ecosystems (decision 0086). Older files are of worlds with other species: not opened. */
export const gameSave_FORMAT = 6;

export interface GameSaveFile {
  kepler: number;
  crewName: string;
  /** Missing in older saves. */
  robotName?: string;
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
    robotName: state.robotName,
    difficulty: state.header.difficulty,
    minutes: gameSave_minutes(state),
    gameOver: state.header.gameOver !== 0,
    seats: [...state.players.values()].map((p) => p.name),
    data: btoa(binary),
  };
}

/** Parses a save file's text without building its world. Returns null if it is not a Kepler save. */
export function gameSave_open(text: string): { file: GameSaveFile; keyframe: PeerProtocolKeyframe } | null {
  try {
    const file = JSON.parse(text) as GameSaveFile;
    if (typeof file !== 'object' || file === null || typeof file.data !== 'string' || !Array.isArray(file.seats) || file.kepler !== gameSave_FORMAT) return null;
    const binary = atob(file.data);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const message = peerProtocol_decode(bytes);
    if (!message || message.t !== 'keyframe') return null;
    return { file, keyframe: message };
  } catch {
    return null;
  }
}

/** The same with its world built: a new state every time. */
export function gameSave_read(text: string): { file: GameSaveFile; state: GameState } | null {
  const opened = gameSave_open(text);
  try {
    return opened && { file: opened.file, state: gameSync_fromKeyframe(opened.keyframe) };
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
