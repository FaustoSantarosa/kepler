// @file Audio-only WebRTC mesh: one peer connection per pair of crew members, carrying each one's microphone.
//
// Separate from peerLink's data links (host<->guest), so voice never disturbs the game traffic (decision 0009).
// Of each pair, the member with the smaller id sends the offer, so both never offer at once.
// Every link has one audio transceiver set to send and receive; the microphone track is swapped in with
// replaceTrack, so a microphone granted late (or never) needs no new handshake. Signals carry `voice: true`.
import { config_ICE_SERVERS } from '../../shared/config';
import type { ProtocolSignalData } from '../../shared/protocol';
import { lobbySocket_send } from './lobbySocket';

export interface VoiceLinkEvents {
  /** A remote member's audio arrived (called again if it is replaced). */
  onStream: (peerId: string, stream: MediaStream) => void;
  onClose: (peerId: string) => void;
}

interface VoiceLinkPeer {
  connection: RTCPeerConnection;
  /** Signals for one peer are handled one at a time, in arrival order. */
  queue: Promise<void>;
}

const peersById = new Map<string, VoiceLinkPeer>();
let events: VoiceLinkEvents | null = null;
let micTrack: MediaStreamTrack | null = null;

export function voiceLink_setEvents(handlers: VoiceLinkEvents): void {
  events = handlers;
}

/** The microphone to send to everyone (null = send silence). Applies to open links at once. */
export function voiceLink_setMic(track: MediaStreamTrack | null): void {
  micTrack = track;
  for (const peer of peersById.values()) voiceLink_attachMic(peer.connection);
}

/** Keeps one link to each id in `peerIds`: closes the others, offers to new ones where it is our turn. */
export function voiceLink_sync(myId: string, peerIds: string[]): void {
  const wanted = new Set(peerIds);
  for (const peerId of [...peersById.keys()]) if (!wanted.has(peerId)) voiceLink_close(peerId);
  for (const peerId of wanted) {
    if (!peersById.has(peerId) && myId < peerId) void voiceLink_offer(peerId);
  }
}

/** Feed every server `signal` with `voice: true` here. */
export function voiceLink_handleSignal(from: string, data: ProtocolSignalData): void {
  const old = peersById.get(from);
  // A fresh offer on a link that already finished its handshake: the other side restarted (reload), start over.
  if (old && data.kind === 'offer' && old.connection.remoteDescription) voiceLink_close(from);
  const peer = peersById.get(from) ?? (data.kind === 'offer' ? voiceLink_createPeer(from) : null);
  if (!peer) return;
  peer.queue = peer.queue
    .then(() => voiceLink_applySignal(from, peer, data))
    .catch((error) => console.warn('[voiceLink] signal failed', error));
}

export function voiceLink_close(peerId: string): void {
  const peer = peersById.get(peerId);
  if (!peer) return;
  peersById.delete(peerId);
  peer.connection.close();
  events?.onClose(peerId);
}

export function voiceLink_closeAll(): void {
  for (const peerId of [...peersById.keys()]) voiceLink_close(peerId);
}

export function voiceLink_peerIds(): string[] {
  return [...peersById.keys()];
}

async function voiceLink_offer(peerId: string): Promise<void> {
  const peer = voiceLink_createPeer(peerId);
  peer.connection.addTransceiver('audio', { direction: 'sendrecv' });
  voiceLink_attachMic(peer.connection);
  const offer = await peer.connection.createOffer();
  await peer.connection.setLocalDescription(offer);
  voiceLink_signal(peerId, { kind: 'offer', sdp: offer.sdp ?? '' });
}

async function voiceLink_applySignal(from: string, peer: VoiceLinkPeer, data: ProtocolSignalData): Promise<void> {
  if (data.kind === 'offer') {
    await peer.connection.setRemoteDescription({ type: 'offer', sdp: data.sdp });
    // The offer created a receive-only transceiver: make it send too, with our microphone.
    for (const transceiver of peer.connection.getTransceivers()) transceiver.direction = 'sendrecv';
    voiceLink_attachMic(peer.connection);
    const answer = await peer.connection.createAnswer();
    await peer.connection.setLocalDescription(answer);
    voiceLink_signal(from, { kind: 'answer', sdp: answer.sdp ?? '' });
  } else if (data.kind === 'answer') {
    await peer.connection.setRemoteDescription({ type: 'answer', sdp: data.sdp });
  } else {
    await peer.connection.addIceCandidate(data.candidate);
  }
}

function voiceLink_createPeer(peerId: string): VoiceLinkPeer {
  const connection = new RTCPeerConnection({ iceServers: config_ICE_SERVERS });
  const peer: VoiceLinkPeer = { connection, queue: Promise.resolve() };
  connection.onicecandidate = (event) => {
    if (event.candidate) voiceLink_signal(peerId, { kind: 'ice', candidate: event.candidate.toJSON() });
  };
  connection.ontrack = (event) => {
    const stream = event.streams[0] ?? new MediaStream([event.track]);
    events?.onStream(peerId, stream);
  };
  connection.onconnectionstatechange = () => {
    if (connection.connectionState === 'failed') voiceLink_close(peerId);
  };
  peersById.set(peerId, peer);
  return peer;
}

function voiceLink_attachMic(connection: RTCPeerConnection): void {
  for (const transceiver of connection.getTransceivers()) {
    if (transceiver.sender.track !== micTrack && transceiver.direction !== 'stopped') {
      transceiver.sender.replaceTrack(micTrack).catch((error) => console.warn('[voiceLink] mic swap failed', error));
    }
  }
}

function voiceLink_signal(to: string, data: ProtocolSignalData): void {
  lobbySocket_send({ t: 'signal', to, data: { ...data, voice: true } });
}
