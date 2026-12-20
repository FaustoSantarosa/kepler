// @file Messages between browser and lobby server over WebSocket: crew rooms, host handover and WebRTC signaling.
//
// Every message is a plain object with a `t` (type) field, sent as JSON.
// The server keeps who is in a crew and who is host. It never runs the game.
// Whenever a crew changes, every online member receives the whole crew again (`room`), so
// clients never have to piece changes together.
// To add a message: add it to the union below, then handle it in src/server/lobbyServer.ts
// (client -> server) or src/client/app/appSession.ts (server -> client).

/** waiting = in the waiting room. flying = a game is running (no new members). */
export type ProtocolPhase = 'waiting' | 'flying';

export type ProtocolEndReason = 'abort' | 'gameOver';

export interface ProtocolMember {
  /** Stays the same when the member reconnects. */
  id: string;
  /** null until the member confirms a nickname. */
  name: string | null;
  /** false while disconnected. In flight their character stays, idle. */
  online: boolean;
}

export interface ProtocolRoomState {
  roomId: string;
  phase: ProtocolPhase;
  hostId: string;
  /** In order of arrival (a loaded game: in seat order). */
  members: ProtocolMember[];
  /** Set by the host in the waiting room. */
  crewName: string;
  /** 1..9 (crash severity, relations, scarcity). */
  difficulty: number;
  /** A saved game is loaded: only its named seats can join (with their seat links). */
  loaded: boolean;
}

/**
 * WebRTC handshake pieces. The server only forwards these; it never reads them.
 * `voice: true` marks the audio-only mesh links (every pair of members); without it the signal is for the
 * host<->guest data link. The two kinds are separate peer connections (decision 0010).
 */
export type ProtocolSignalData = (
  | { kind: 'offer'; sdp: string }
  | { kind: 'answer'; sdp: string }
  | { kind: 'ice'; candidate: RTCIceCandidateInit }
) & { voice?: boolean };

/** Browser -> server. */
export type ProtocolClientMessage =
  | { t: 'createRoom'; name: string; seats?: string[]; mySeat?: number }
  | { t: 'setCrew'; crewName: string; difficulty: number }
  | { t: 'joinRoom'; roomId: string; rejoinToken: string | null }
  | { t: 'setName'; name: string }
  | { t: 'leaveRoom' }
  | { t: 'makeHost'; memberId: string }
  | { t: 'takeOff' }
  | { t: 'endFlight'; reason: ProtocolEndReason }
  | { t: 'signal'; to: string; data: ProtocolSignalData };

/** Server -> browser. */
export type ProtocolServerMessage =
  | { t: 'joined'; you: string; rejoinToken: string; room: ProtocolRoomState; seatTokens?: { memberId: string; token: string }[] }
  | { t: 'room'; room: ProtocolRoomState }
  | { t: 'joinFailed'; reason: string }
  | { t: 'flightEnded'; reason: ProtocolEndReason }
  | { t: 'signal'; from: string; data: ProtocolSignalData }
  | { t: 'error'; message: string };

export function protocol_encode(message: ProtocolClientMessage | ProtocolServerMessage): string {
  return JSON.stringify(message);
}

/** Parses JSON; returns null if it is not an object with a string `t`. Fields are NOT validated. */
export function protocol_decode<T extends { t: string }>(raw: string): T | null {
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value === 'object' && value !== null && typeof (value as { t?: unknown }).t === 'string') {
      return value as T;
    }
  } catch {
    // fall through
  }
  return null;
}
