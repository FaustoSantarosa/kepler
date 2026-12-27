// @file WebRTC links between crew members: a fast (unreliable) and a reliable data channel each, binary; send, receive, close.
//
// The host calls peerLink_connectTo() for each guest. Guests just wait: the host's offer
// arrives through peerLink_handleSignal(). After the channel opens, the server is no longer involved.
import { config_ICE_SERVERS } from '../../shared/config';
import type { ProtocolSignalData } from '../../shared/protocol';
import { lobbySocket_send } from './lobbySocket';

export interface PeerLinkEvents {
  onOpen: (peerId: string) => void;
  onMessage: (peerId: string, data: Uint8Array) => void;
  onClose: (peerId: string) => void;
}

interface PeerLinkPeer {
  connection: RTCPeerConnection;
  /** Unordered, no retries: a fresh state beats a late old one (motion, input). */
  fast: RTCDataChannel | null;
  /** Ordered and retried: keyframes and events must arrive. */
  reliable: RTCDataChannel | null;
  /** Signals for one peer are handled one at a time, in arrival order. */
  queue: Promise<void>;
}

/** A reliable message travels in pieces of at most this many bytes, each after a byte that says if it is the last (1): browsers refuse messages over 256 KB, and a whole keyframe comes near. */
const PIECE = 60_000;

const peersById = new Map<string, PeerLinkPeer>();
let events: PeerLinkEvents | null = null;

export function peerLink_setEvents(handlers: PeerLinkEvents): void {
  events = handlers;
}

/** Host side: starts a connection to a guest by sending it an offer. */
export async function peerLink_connectTo(peerId: string): Promise<void> {
  const peer = peerLink_createPeer(peerId);
  peerLink_attachChannel(peerId, peer, peer.connection.createDataChannel('fast', { ordered: false, maxRetransmits: 0 }));
  peerLink_attachChannel(peerId, peer, peer.connection.createDataChannel('reliable', { ordered: true }));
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

export function peerLink_send(peerId: string, data: Uint8Array, reliable: boolean): void {
  const peer = peersById.get(peerId);
  const channel = reliable ? peer?.reliable : peer?.fast;
  if (channel?.readyState !== 'open') return;
  if (!reliable) return channel.send(data as Uint8Array<ArrayBuffer>);
  for (let at = 0; at === 0 || at < data.length; at += PIECE) {
    const piece = new Uint8Array(Math.min(PIECE, data.length - at) + 1);
    piece[0] = at + PIECE >= data.length ? 1 : 0;
    piece.set(data.subarray(at, at + PIECE), 1);
    channel.send(piece);
  }
}

export function peerLink_broadcast(data: Uint8Array, reliable: boolean): void {
  for (const peerId of peersById.keys()) peerLink_send(peerId, data, reliable);
}

/** True when both channels to this peer are open. */
export function peerLink_isOpen(peerId: string): boolean {
  const peer = peersById.get(peerId);
  return peer?.fast?.readyState === 'open' && peer.reliable?.readyState === 'open';
}

export function peerLink_close(peerId: string): void {
  const peer = peersById.get(peerId);
  if (!peer) return;
  peersById.delete(peerId); // delete first: closing below fires onclose, which calls us again
  peer.fast?.close();
  peer.reliable?.close();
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
  const peer: PeerLinkPeer = { connection, fast: null, reliable: null, queue: Promise.resolve() };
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
  channel.binaryType = 'arraybuffer';
  if (channel.label === 'fast') peer.fast = channel;
  else peer.reliable = channel;
  let pieces: Uint8Array[] = [];
  channel.onopen = () => {
    if (peerLink_isOpen(peerId)) events?.onOpen(peerId);
  };
  channel.onmessage = (event) => {
    if (!(event.data instanceof ArrayBuffer)) return;
    const data = new Uint8Array(event.data);
    if (channel !== peer.reliable) return events?.onMessage(peerId, data);
    pieces.push(data.subarray(1));
    if (!data[0]) return;
    const whole = pieces.length === 1 ? pieces[0].slice() : new Uint8Array(pieces.reduce((n, p) => n + p.length, 0));
    if (pieces.length > 1) pieces.reduce((at, p) => (whole.set(p, at), at + p.length), 0);
    pieces = [];
    events?.onMessage(peerId, whole);
  };
  channel.onclose = () => peerLink_close(peerId);
}
