// @file Messages between room host and guests over WebRTC data channels. The host is the source of truth.
//
// Guests send only their intent (input). The host runs the game and sends back the full state.
// To add a message: add it to the unions below, then handle it in src/client/app/appSession.ts.

/** [x, y, z] */
export type PeerProtocolVec3 = [number, number, number];

export interface PeerProtocolPlayerState {
  id: string;
  name: string;
  /** Unit vector from the planet center to the player's feet. */
  position: PeerProtocolVec3;
  /** Unit vector along the surface, the way the player faces. */
  forward: PeerProtocolVec3;
}

/** Guest -> host. `move` and `turn` are each in [-1, 1]. */
export type PeerProtocolGuestMessage = { t: 'input'; move: number; turn: number };

/**
 * Host -> guests. Must contain the WHOLE game state: if the host drops, a guest rebuilds the game
 * from the last one it received (gameState_fromSnapshot) and carries on as the new host.
 */
export type PeerProtocolHostMessage = { t: 'state'; tick: number; players: PeerProtocolPlayerState[] };

export function peerProtocol_encode(message: PeerProtocolGuestMessage | PeerProtocolHostMessage): string {
  return JSON.stringify(message);
}

/** Parses JSON; returns null if it is not an object with a string `t`. Fields are NOT validated. */
export function peerProtocol_decode<T extends { t: string }>(raw: string): T | null {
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
