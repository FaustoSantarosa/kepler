// @file Messages between browser and lobby server over WebSocket: lobby actions and WebRTC signaling.
//
// Every message is a plain object with a `t` (type) field, sent as JSON.
// To add a message: add it to the union below, then handle it in src/server/lobbyServer.ts
// (client -> server) or src/client/app/appSession.ts (server -> client). TypeScript will
// point at every switch that needs a new case.

export interface ProtocolPlayerInfo {
  id: string;
  name: string;
}

export interface ProtocolRoomSummary {
  code: string;
  name: string;
  playerCount: number;
  maxPlayers: number;
}

/** WebRTC handshake pieces. The server only forwards these; it never reads them. */
export type ProtocolSignalData =
  | { kind: 'offer'; sdp: string }
  | { kind: 'answer'; sdp: string }
  | { kind: 'ice'; candidate: RTCIceCandidateInit };

/** Browser -> server. */
export type ProtocolClientMessage =
  | { t: 'hello'; name: string }
  | { t: 'createRoom'; roomName: string }
  | { t: 'joinRoom'; code: string }
  | { t: 'leaveRoom' }
  | { t: 'signal'; to: string; data: ProtocolSignalData };

/** Server -> browser. */
export type ProtocolServerMessage =
  | { t: 'welcome'; playerId: string }
  | { t: 'roomList'; rooms: ProtocolRoomSummary[] }
  | { t: 'roomJoined'; code: string; roomName: string; hostId: string; players: ProtocolPlayerInfo[] }
  | { t: 'peerJoined'; player: ProtocolPlayerInfo }
  | { t: 'peerLeft'; playerId: string }
  | { t: 'roomClosed'; reason: string }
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
