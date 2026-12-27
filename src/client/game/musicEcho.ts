// @file The echo of the music, worked out: what a room answers (stereo noise that dies away) and how much each note echoes. Played by app/appReverb.
//
// For players only: floats are fine here, no note depends on it. Numbers: musicScore.config.json `reverb`.
import type { MusicStateNote } from './musicState';
import { musicState_RULES } from './musicState';

/** Seconds before the first echo. */
const BEFORE = 0.012;

/** Which send a note echoes through (a name of `reverb.sends`), or null: it never echoes. */
export function musicEcho_send(note: MusicStateNote): string | null {
  const name = note.sound === 'kick' ? 'kick' : note.voice;
  const sends: Record<string, number> = musicState_RULES.reverb.sends;
  return (sends[name] ?? 0) > 0 ? name : null;
}

/** What a room answers to a click, for the left and right ear: 60 dB softer at the end and duller as it goes. The same in every browser. */
export function musicEcho_room(rate: number): Float32Array<ArrayBuffer>[] {
  const seconds = Math.max(1, musicState_RULES.reverb.lengthMs) / 1000;
  let dice = 1;
  return [0, 1].map(() => {
    const wave = new Float32Array(Math.round((BEFORE + seconds) * rate));
    let last = 0;
    for (let i = Math.round(BEFORE * rate); i < wave.length; i++) {
      const u = (i / rate - BEFORE) / seconds;
      dice = (Math.imul(dice, 1664525) + 1013904223) >>> 0;
      const open = 0.6 * (1 - u) ** 2 + 0.08; // how much of the high notes is left
      last += open * (dice / 2 ** 31 - 1 - last);
      wave[i] = last * 10 ** (-3 * u);
    }
    return wave;
  });
}
