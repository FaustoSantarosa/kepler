// @file This browser's microphone: asked for once, mutable; a missing or refused microphone is a quiet null.
//
// Without a microphone the player still hears everyone; their links just send silence.

let request: Promise<MediaStreamTrack | null> | null = null;
let track: MediaStreamTrack | null = null;
let muted = false;

/** Asks once (later calls return the same answer). Resolves null if there is no microphone or it was refused. */
export function voiceMic_get(): Promise<MediaStreamTrack | null> {
  if (!request) request = voiceMic_ask();
  return request;
}

export function voiceMic_setMuted(next: boolean): void {
  muted = next;
  if (track) track.enabled = !muted;
}

export function voiceMic_isMuted(): boolean {
  return muted;
}

/** The microphone in use (null before asking, when refused or absent). */
export function voiceMic_track(): MediaStreamTrack | null {
  return track;
}

/** True once a microphone is in use (false before asking, when refused or absent). */
export function voiceMic_available(): boolean {
  return track !== null && track.readyState === 'live';
}

async function voiceMic_ask(): Promise<MediaStreamTrack | null> {
  try {
    if (!navigator.mediaDevices?.getUserMedia) return null;
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    track = stream.getAudioTracks()[0] ?? null;
    if (track) track.enabled = !muted;
    return track;
  } catch (error) {
    console.info('[voiceMic] no microphone:', (error as Error).message);
    return null;
  }
}
