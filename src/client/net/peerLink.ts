// @file WebRTC links between players in a room: open data channels (via server signaling), send, receive, close.
//
// The host calls peerLink_connectTo() for each guest. Guests just wait: the host's offer
// arrives through peerLink_handleSignal(). After the channel opens, the server is no longer involved.
import { config_ICE_SERVERS } from '../../shared/config';
import type { ProtocolSignalData } from '../../shared/protocol';
import { lobbySocket_send } from './lobbySocket';

export interface PeerLinkEvents {
  onOpen: (peerId: string) => void;
  onMessage: (peerId: string, text: string) => void;
  onClose: (peerId: string) => void;
}

interface PeerLinkPeer {
  connection: RTCPeerConnection;
  channel: RTCDataChannel | null;
  /** Signals for one peer are handled one at a time, in arrival order. */
  queue: Promise<void>;
}

const peersById = new Map<string, PeerLinkPeer>();
let events: PeerLinkEvents | null = null;

export function peerLink_setEvents(handlers: PeerLinkEvents): void {
  events = handlers;
}

/** Host side: starts a connection to a guest by sending it an offer. */
export async function peerLink_connectTo(peerId: string): Promise<void> {
  const peer = peerLink_createPeer(peerId);
  // Unordered and no retries: a fresh state beats a late old one.
  const channel = peer.connection.createDataChannel('game', { ordered: false, maxRetransmits: 0 });
  peerLink_attachChannel(peerId, peer, channel);
  const offer = await peer.connection.createOffer();
  await peer.connection.setLocalDescription(offer);
  lobbySocket_send({ t: 'signal', to: peerId, data: { kind: 'offer', sdp: offer.sdp ?? '' } });
}

/** Both sides: feed every `signal` message from the server here. */
export function peerLink_handleSignal(from: string, data: ProtocolSignalData): void {
  const peer = peersById.get(from) ?? (data.kind === 'offer' ? peerLink_createPeer(from) : null);
  if (!peer) return;
  peer.queue = peer.queue
    .then(() => peerLink_applySignal(from, peer, data))
    .catch((error) => console.warn('[peerLink] signal failed', error));
}

export function peerLink_send(peerId: string, text: string): void {
  const channel = peersById.get(peerId)?.channel;
  if (channel?.readyState === 'open') channel.send(text);
}

export function peerLink_broadcast(text: string): void {
  for (const peerId of peersById.keys()) peerLink_send(peerId, text);
}

export function peerLink_close(peerId: string): void {
  const peer = peersById.get(peerId);
  if (!peer) return;
  peersById.delete(peerId); // delete first: closing below fires onclose, which calls us again
  peer.channel?.close();
  peer.connection.close();
  events?.onClose(peerId);
}

/** Ids of every peer with a link (open or still connecting). */
export function peerLink_peerIds(): string[] {
  return [...peersById.keys()];
}

export function peerLink_closeAll(): void {
  for (const peerId of [...peersById.keys()]) peerLink_close(peerId);
}

async function peerLink_applySignal(from: string, peer: PeerLinkPeer, data: ProtocolSignalData): Promise<void> {
  if (data.kind === 'offer') {
    await peer.connection.setRemoteDescription({ type: 'offer', sdp: data.sdp });
    const answer = await peer.connection.createAnswer();
    await peer.connection.setLocalDescription(answer);
    lobbySocket_send({ t: 'signal', to: from, data: { kind: 'answer', sdp: answer.sdp ?? '' } });
  } else if (data.kind === 'answer') {
    await peer.connection.setRemoteDescription({ type: 'answer', sdp: data.sdp });
  } else {
    await peer.connection.addIceCandidate(data.candidate);
  }
}

function peerLink_createPeer(peerId: string): PeerLinkPeer {
  const connection = new RTCPeerConnection({ iceServers: config_ICE_SERVERS });
  const peer: PeerLinkPeer = { connection, channel: null, queue: Promise.resolve() };
  connection.onicecandidate = (event) => {
    if (event.candidate) lobbySocket_send({ t: 'signal', to: peerId, data: { kind: 'ice', candidate: event.candidate.toJSON() } });
  };
  connection.ondatachannel = (event) => peerLink_attachChannel(peerId, peer, event.channel);
  connection.onconnectionstatechange = () => {
    if (connection.connectionState === 'failed') peerLink_close(peerId);
  };
  peersById.set(peerId, peer);
  return peer;
}

function peerLink_attachChannel(peerId: string, peer: PeerLinkPeer, channel: RTCDataChannel): void {
  peer.channel = channel;
  channel.onopen = () => events?.onOpen(peerId);
  channel.onmessage = (event) => events?.onMessage(peerId, String(event.data));
  channel.onclose = () => peerLink_close(peerId);
}
