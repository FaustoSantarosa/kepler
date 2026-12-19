// @file Keeps WebRTC links matching the crew: the host links to every online member, a guest only to the host.
//
// Called on every crew update. Links are opened already in the waiting room, so take off is instant
// and a friend who cannot connect is noticed before the flight.
import type { ProtocolRoomState } from '../../shared/protocol';
import { peerLink_close, peerLink_connectTo, peerLink_peerIds } from '../net/peerLink';

export function appPeers_sync(room: ProtocolRoomState, myId: string): void {
  const wanted = appPeers_wanted(room, myId);
  for (const peerId of peerLink_peerIds()) {
    if (!wanted.has(peerId)) peerLink_close(peerId);
  }
  if (room.hostId !== myId) return; // guests wait for the host's offer
  const existing = new Set(peerLink_peerIds());
  for (const peerId of wanted) {
    if (!existing.has(peerId)) void peerLink_connectTo(peerId);
  }
}

/** Only accept WebRTC handshakes from members we should be linked to. */
export function appPeers_acceptsSignal(room: ProtocolRoomState, myId: string, from: string): boolean {
  return appPeers_wanted(room, myId).has(from);
}

function appPeers_wanted(room: ProtocolRoomState, myId: string): Set<string> {
  const online = room.members.filter((m) => m.online && m.id !== myId).map((m) => m.id);
  if (room.hostId === myId) return new Set(online);
  return new Set(online.includes(room.hostId) ? [room.hostId] : []);
}
