// @file Plays each remote member's voice through its own Web Audio chain: distortion, lowpass, jitter, volume.
//
// Chain per speaker:  remote stream -> WaveShaper (damage) -> lowpass (damage) -> jitter gain -> volume -> master (this player's choice) -> speakers.
// The app decides the numbers (from the game state) and calls voiceEffects_set; this file only turns them into sound.
// Jitter is a square, very irregular tremolo: the gain jumps between on and off at random 20–200 ms intervals.

export interface VoiceEffectsParams {
  /** 0 = silent, 1 = full. */
  volume: number;
  /** 0 = clean, 1 = as broken as still audible. */
  damage: number;
  /** 0 = none, 1 = strongest jitter. */
  interference: number;
}

interface VoiceEffectsChain {
  /** Chrome only plays a WebRTC stream through Web Audio while a media element also holds it (muted). */
  element: HTMLAudioElement;
  source: MediaStreamAudioSourceNode;
  shaper: WaveShaperNode;
  lowpass: BiquadFilterNode;
  jitter: GainNode;
  volume: GainNode;
  /** Reads the voice as it arrives (the HUD's comm wave). */
  analyser: AnalyserNode;
  params: VoiceEffectsParams;
  /** Damage step the shaper curve was built for (-1 = none yet). */
  curveStep: number;
  jitterTimer: number;
}

const DAMAGE_STEPS = 16;
const JITTER_MIN_MS = 20;
const JITTER_MAX_MS = 200;
const CLEAN_LOWPASS_HZ = 20000;
const BROKEN_LOWPASS_HZ = 900;

const chains = new Map<string, VoiceEffectsChain>();
let context: AudioContext | null = null;
/** Every voice passes through it. */
let master: GainNode | null = null;
let masterVolume = 1;

/** Browsers start audio suspended until the user clicks or presses a key: call from such an event (safe to repeat). */
export function voiceEffects_resume(): void {
  const audio = voiceEffects_context();
  if (audio?.state === 'suspended') void audio.resume().catch(() => undefined);
}

/** Starts (or replaces) the chain for a speaker. */
export function voiceEffects_attach(peerId: string, stream: MediaStream): void {
  const audio = voiceEffects_context();
  if (!audio) return;
  const previous = chains.get(peerId);
  voiceEffects_detach(peerId);
  const element = new Audio();
  element.muted = true;
  element.srcObject = stream;
  void element.play().catch(() => undefined);
  const chain: VoiceEffectsChain = {
    element,
    source: audio.createMediaStreamSource(stream),
    shaper: audio.createWaveShaper(),
    lowpass: audio.createBiquadFilter(),
    jitter: audio.createGain(),
    volume: audio.createGain(),
    analyser: audio.createAnalyser(),
    params: previous?.params ?? { volume: 1, damage: 0, interference: 0 },
    curveStep: -1,
    jitterTimer: 0,
  };
  chain.shaper.oversample = '2x';
  chain.analyser.fftSize = 512;
  chain.source.connect(chain.analyser);
  chain.lowpass.type = 'lowpass';
  chain.source.connect(chain.shaper).connect(chain.lowpass).connect(chain.jitter).connect(chain.volume).connect(voiceEffects_master(audio));
  chains.set(peerId, chain);
  voiceEffects_apply(peerId, chain, true);
}

/** New numbers for a speaker. Cheap when nothing changed. */
export function voiceEffects_set(peerId: string, params: VoiceEffectsParams): void {
  const chain = chains.get(peerId);
  if (!chain) return;
  const before = chain.params;
  chain.params = params;
  if (before.volume !== params.volume || before.damage !== params.damage || before.interference !== params.interference) {
    voiceEffects_apply(peerId, chain, false);
  }
}

export function voiceEffects_detach(peerId: string): void {
  const chain = chains.get(peerId);
  if (!chain) return;
  chains.delete(peerId);
  window.clearTimeout(chain.jitterTimer);
  chain.source.disconnect();
  chain.volume.disconnect();
  chain.element.srcObject = null;
}

export function voiceEffects_detachAll(): void {
  for (const peerId of [...chains.keys()]) voiceEffects_detach(peerId);
}

/** Ids with a chain (for the app's update loop). */
export function voiceEffects_peerIds(): string[] {
  return [...chains.keys()];
}

/** How loud a speaker is right now, 0..1 (as sent, before the helmet's effects): the HUD's comm wave. */
export function voiceEffects_level(peerId: string): number {
  const chain = chains.get(peerId);
  return chain ? voiceEffects_rms(chain.analyser) : 0;
}

/** The loudest voice this player really hears right now, 0..1 (out of range, broken or turned off = 0). */
export function voiceEffects_heard(): number {
  if (masterVolume === 0) return 0;
  let loudest = 0;
  for (const chain of chains.values()) if (chain.params.volume > 0) loudest = Math.max(loudest, voiceEffects_rms(chain.analyser) * Math.min(1, chain.params.volume));
  return loudest;
}

/** How loud this player wants every voice, 0..1. */
export function voiceEffects_setVolume(volume: number): void {
  masterVolume = volume;
  if (master) master.gain.setTargetAtTime(volume, master.context.currentTime, 0.03);
}

function voiceEffects_master(audio: AudioContext): GainNode {
  if (!master) {
    master = audio.createGain();
    master.gain.value = masterVolume;
    master.connect(audio.destination);
  }
  return master;
}

let mic: { track: MediaStreamTrack; analyser: AnalyserNode } | null = null;

/** How loud this browser's own microphone is, 0..1 (0 when muted or absent). */
export function voiceEffects_micLevel(track: MediaStreamTrack | null): number {
  const audio = voiceEffects_context();
  if (!track || !audio || !track.enabled) return 0;
  if (mic?.track !== track) {
    const analyser = audio.createAnalyser();
    analyser.fftSize = 512;
    audio.createMediaStreamSource(new MediaStream([track])).connect(analyser);
    mic = { track, analyser };
  }
  return voiceEffects_rms(mic.analyser);
}

const samples = new Float32Array(512);

function voiceEffects_rms(analyser: AnalyserNode): number {
  analyser.getFloatTimeDomainData(samples);
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return Math.min(1, Math.sqrt(sum / samples.length) * 6);
}

function voiceEffects_context(): AudioContext | null {
  if (!context && typeof AudioContext !== 'undefined') context = new AudioContext();
  return context;
}

function voiceEffects_apply(peerId: string, chain: VoiceEffectsChain, fresh: boolean): void {
  const now = chain.volume.context.currentTime;
  const { volume, damage, interference } = chain.params;
  // Short glide so walking away fades instead of clicking.
  chain.volume.gain.setTargetAtTime(Math.max(0, Math.min(1, volume)), now, fresh ? 0.001 : 0.05);

  const step = Math.round(Math.max(0, Math.min(1, damage)) * (DAMAGE_STEPS - 1));
  if (step !== chain.curveStep) {
    chain.curveStep = step;
    chain.shaper.curve = step === 0 ? null : voiceEffects_curve(step / (DAMAGE_STEPS - 1));
    const hz = CLEAN_LOWPASS_HZ * Math.pow(BROKEN_LOWPASS_HZ / CLEAN_LOWPASS_HZ, step / (DAMAGE_STEPS - 1));
    chain.lowpass.frequency.setValueAtTime(hz, now);
  }

  if (interference > 0 && chain.jitterTimer === 0) voiceEffects_jitterStep(peerId, chain, true);
  if (interference <= 0 && chain.jitterTimer !== 0) {
    window.clearTimeout(chain.jitterTimer);
    chain.jitterTimer = 0;
    chain.jitter.gain.setValueAtTime(1, now);
  }
}

/** Soft clipping that hardens with damage; also a little gain so a broken voice crackles instead of fading. */
function voiceEffects_curve(amount: number): Float32Array<ArrayBuffer> {
  const k = amount * 80;
  const samples = 1024;
  const curve = new Float32Array(samples);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    curve[i] = ((1 + k) * x) / (1 + k * Math.abs(x));
  }
  return curve;
}

/** One edge of the square tremolo, then schedules the next one at a random time. */
function voiceEffects_jitterStep(peerId: string, chain: VoiceEffectsChain, on: boolean): void {
  if (chains.get(peerId) !== chain) return;
  const level = Math.max(0, Math.min(1, chain.params.interference));
  if (level <= 0) {
    chain.jitterTimer = 0;
    return;
  }
  // Stronger interference: deeper gaps, and gaps more often than not.
  const low = 1 - level;
  chain.jitter.gain.setValueAtTime(on ? 1 : low, chain.jitter.context.currentTime);
  const nextOn = on ? Math.random() > 0.35 + level * 0.4 : true;
  const wait = JITTER_MIN_MS + Math.random() * (JITTER_MAX_MS - JITTER_MIN_MS);
  chain.jitterTimer = window.setTimeout(() => voiceEffects_jitterStep(peerId, chain, nextOn), wait);
}
