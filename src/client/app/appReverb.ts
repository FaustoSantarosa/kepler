// @file The echo of the radio's music where this player is: one stereo reverb for every note, none on the ground, full in space and in caves.
//
//   notes -> how much each voice echoes (sends) -> how much the place echoes (place) -> reverb -> back to the radio's volume
// `place` comes before the reverb, so an echo already in the air rings on when it goes to 0; and at exactly 0 the reverb
// gets silence and the browser stops working it out. Nothing is downloaded: the room's answer is noise that dies away.
// For players only (each browser hears its own place): it never touches the notes. Numbers: musicScore.config.json `reverb`.
import { musicEcho_room, musicEcho_send } from '../game/musicEcho';
import type { MusicStateNote } from '../game/musicState';
import { musicState_RULES } from '../game/musicState';

export interface AppReverb {
  audio: AudioContext;
  place: GainNode;
  sends: Map<string, GainNode>;
  /** Where `place` is going (0–100). */
  level: number;
}

export function appReverb_create(audio: AudioContext, out: AudioNode): AppReverb {
  const room = audio.createConvolver();
  const waves = musicEcho_room(audio.sampleRate);
  const answer = audio.createBuffer(waves.length, waves[0].length, audio.sampleRate);
  waves.forEach((wave, ear) => answer.copyToChannel(wave, ear));
  room.buffer = answer;
  const place = audio.createGain();
  place.gain.value = 0;
  place.connect(room).connect(out);
  const sends = new Map<string, GainNode>();
  for (const [name, percent] of Object.entries(musicState_RULES.reverb.sends)) {
    const send = audio.createGain();
    send.gain.value = percent / 100;
    send.connect(place);
    sends.set(name, send);
  }
  return { audio, place, sends, level: 0 };
}

/** Where a note goes besides the radio, to echo; null: this voice never does. */
export function appReverb_send(reverb: AppReverb, note: MusicStateNote): GainNode | null {
  return reverb.sends.get(musicEcho_send(note) ?? '') ?? null;
}

/** The place echoes this much from now on (0–100), reached in a straight line in this many ms. Safe to call often. */
export function appReverb_to(reverb: AppReverb, level: number, ms: number): void {
  if (level === reverb.level) return;
  reverb.level = level;
  const { gain } = reverb.place;
  const now = reverb.audio.currentTime;
  const from = gain.value;
  gain.cancelScheduledValues(now);
  gain.setValueAtTime(from, now);
  gain.linearRampToValueAtTime((level * musicState_RULES.reverb.amount) / 10000, now + Math.max(20, ms) / 1000);
}
