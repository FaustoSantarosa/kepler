// @file Plays the Moog bass (game/musicMoog): one note at a time, each made of three waves through a filter; a new note ends the last and slides from its pitch.
//
//   saw, saw (detuned), square -> lowpass -> lowpass (resonant) -> loudness over time -> level (volume, release) -> drive -> out
import { musicMoog_CONFIG, musicMoog_curve, musicMoog_note } from '../game/musicMoog';

type Voice = { start: number; pitch: number; level: GainNode; sources: OscillatorNode[] };
export interface AppMoog {
  audio: BaseAudioContext;
  drive: WaveShaperNode;
  voices: Voice[];
}

export function appMoog_create(audio: BaseAudioContext, out: AudioNode): AppMoog {
  const drive = audio.createWaveShaper();
  drive.curve = musicMoog_curve();
  drive.connect(out);
  return { audio, drive, voices: [] };
}

/** `gain`: how loud a recording would be played instead. */
export function appMoog_play(moog: AppMoog, pitch: number, gain: number, start: number): void {
  const { audio } = moog;
  const last = moog.voices.at(-1);
  for (const voice of moog.voices) appMoog_end(voice, start, musicMoog_CONFIG.loudness.releaseMs / 1000);
  const note = musicMoog_note(pitch, last ? last.pitch : null);

  const level = audio.createGain();
  level.gain.value = gain;
  level.connect(moog.drive);
  const shape = audio.createGain();
  shape.connect(level);
  shape.gain.setValueAtTime(0, start);
  shape.gain.linearRampToValueAtTime(1, start + note.topAt);
  shape.gain.setTargetAtTime(note.sustain, start + note.topAt, note.decayRate);
  shape.gain.setTargetAtTime(0, start + note.fadeAt, note.fadeRate);

  const filters = [0, note.resonanceDb].map((q) => {
    const node = audio.createBiquadFilter();
    node.type = 'lowpass';
    appMoog_coarse(node.frequency, node.detune, node.Q, node.gain);
    node.Q.value = q;
    node.frequency.setValueAtTime(note.closed, start);
    node.frequency.exponentialRampToValueAtTime(note.open, start + note.openAt);
    node.frequency.setTargetAtTime(note.closed, start + note.openAt, note.closeRate);
    return node;
  });
  filters[0].connect(filters[1]).connect(shape);

  const sources = note.waves.map(({ type, volume, cents, from, to }) => {
    const wave = audio.createOscillator();
    wave.type = type;
    appMoog_coarse(wave.frequency, wave.detune);
    wave.detune.value = cents;
    wave.frequency.setValueAtTime(from, start);
    if (note.slideEnd > 0) wave.frequency.exponentialRampToValueAtTime(to, start + note.slideEnd);
    const amount = audio.createGain();
    amount.gain.value = volume;
    wave.connect(amount).connect(filters[0]);
    wave.start(start);
    wave.stop(start + note.stopAt);
    return wave;
  });
  const voice: Voice = { start, pitch, level, sources };
  moog.voices.push(voice);
  sources[0].onended = () => {
    moog.voices = moog.voices.filter((v) => v !== voice);
    level.disconnect();
  };
}

/** What sounds fades in this many seconds; what has not begun never does. */
export function appMoog_stop(moog: AppMoog, seconds: number): void {
  const now = moog.audio.currentTime;
  for (const voice of moog.voices) {
    if (voice.start > now) voice.level.disconnect();
    appMoog_end(voice, now, voice.start > now ? 0 : seconds);
  }
  moog.voices = [];
}

function appMoog_end(voice: Voice, at: number, seconds: number): void {
  if (voice.sources.length === 0) return; // already ending
  voice.level.gain.setTargetAtTime(0, at, Math.max(0.001, seconds / 3));
  for (const source of voice.sources) source.stop(at + seconds * 2);
  voice.sources = [];
}

/** These numbers move every 128 samples (2.7 ms) instead of every one: about 15 % less to work out. */
function appMoog_coarse(...params: AudioParam[]): void {
  for (const param of params) param.automationRate = 'k-rate';
}
