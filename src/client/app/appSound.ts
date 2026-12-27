// @file This browser's sound mixer and the player of the score's notes: Earth's radio and the sounds outside, each with its volume, both lower while someone talks.
//
//   notes -> radio volume -> limiter -> \                (and through the place's echo, back to the radio volume: appReverb)
//   sounds outside -> outside volume -> limiter -> duck (voices) -> speakers          (the crew's voices: net/voiceEffects)
// Samples: src/client/sounds (made by dev/scripts/musicSamples.py), one every 3 semitones; a note between two is the
// nearest one played a little faster or slower. The bass on the synth has none: it is made in code (appMoog). All load the first time the radio plays with some volume; with the radio
// off, only those a sound outside needs.
import type { GameDroneName, GameDroneSound } from '../game/gameDrone';
import { gameDrone_loop } from '../game/gameDrone';
import type { MusicStateNote } from '../game/musicState';
import { musicGrid_BASE_PITCH } from '../game/musicGrid';
import { musicState_RULES } from '../game/musicState';
import type { AppMoog } from './appMoog';
import { appMoog_create, appMoog_play, appMoog_stop } from './appMoog';
import type { AppReverb } from './appReverb';
import { appReverb_create, appReverb_send, appReverb_to } from './appReverb';

/** Hashed addresses of the sample files, by path. */
const FILES = import.meta.glob('../sounds/*.m4a', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
const GAP = 3;
const LOWEST = 24;
/** The highest sample of each instrument (MIDI). */
const HIGHEST = { piano: 81, strings: 81, synth: 69 } as const;
/** Seconds a cut note takes to die away. */
const RELEASE = { bass: 0.1, melody: 0.12, ostinato: 0.05, chord: 0.35, drum: 0.02, outside: 0.05 } as const;
/** The radio's gain at volume 100: how loud the score lab played it. */
const RADIO_FULL = 0.8;
const LOADERS = 4;
/** Seconds a drone takes to fade away. */
const DRONE_END = 0.8;

export type AppSoundBus = 'radio' | 'outside';
type Sample = { buffer: AudioBuffer; skip: number };
type Voice = { key: string; start: number; source: AudioBufferSourceNode; gain: GainNode };
type Drone = { source: AudioBufferSourceNode; gain: GainNode; recorded: number; pitch: number; volume: number };
type Mixer = { audio: AudioContext; duck: GainNode; buses: Record<AppSoundBus, GainNode>; reverb: AppReverb; moog: AppMoog };

let mixer: Mixer | null = null;
const volumes: Record<AppSoundBus, number> = { radio: 100, outside: 100 };
const samples = new Map<string, Sample>();
const asked = new Set<string>();
let voices: Voice[] = [];
const drones = new Map<GameDroneName, Drone>();
const loops = new Map<string, AudioBuffer>();
let loading = false;
let ducked = 1;
let talkedAt = -1e9;

/** Browsers only start audio after a click or a key: call from such an event (safe to repeat). */
export function appSound_resume(): void {
  if (!mixer && typeof AudioContext !== 'undefined') mixer = appSound_create();
  if (mixer?.audio.state === 'suspended') void mixer.audio.resume().catch(() => undefined);
}

function appSound_create(): Mixer {
  const audio = new AudioContext();
  const appSound_limiter = (): DynamicsCompressorNode => {
    const limiter = audio.createDynamicsCompressor();
    limiter.threshold.value = -8;
    limiter.ratio.value = 12;
    return limiter;
  };
  const duck = audio.createGain();
  const buses = { radio: audio.createGain(), outside: audio.createGain() };
  for (const bus of ['radio', 'outside'] as const) buses[bus].gain.value = appSound_gain(bus);
  for (const bus of ['radio', 'outside'] as const) buses[bus].connect(appSound_limiter()).connect(duck);
  duck.connect(audio.destination);
  return { audio, duck, buses, reverb: appReverb_create(audio, buses.radio), moog: appMoog_create(audio, buses.radio) };
}

/** The audio clock in seconds, or null while the browser keeps sound off. */
export function appSound_now(): number | null {
  return mixer?.audio.state === 'running' ? mixer.audio.currentTime : null;
}

/** What the player hears now, on the audio clock: a little behind it (the way to the speakers or headphones). */
export function appSound_heard(): number | null {
  const now = appSound_now();
  return now === null || !mixer ? null : now - (mixer.audio.outputLatency || mixer.audio.baseLatency || 0);
}

/** 0–100. */
export function appSound_setVolume(bus: AppSoundBus, volume: number): void {
  volumes[bus] = volume;
  if (mixer) mixer.buses[bus].gain.setTargetAtTime(appSound_gain(bus), mixer.audio.currentTime, 0.03);
}

/** How much the radio's music echoes from now on (0–100), reached in this many ms. False: there is no sound yet. */
export function appSound_echo(level: number, ms: number): boolean {
  if (mixer) appReverb_to(mixer.reverb, level, ms);
  return mixer !== null;
}

/** Squared: half way sounds about half as loud. */
function appSound_gain(bus: AppSoundBus): number {
  return (volumes[bus] / 100) ** 2 * (bus === 'radio' ? RADIO_FULL : 1);
}

/**
 * Call often with the loudest voice heard (0–100) and the volume (%) wanted for a voice: everything goes down fast,
 * waits out the pauses between words, and comes back slowly. Returns the volume it is going to (%).
 */
export function appSound_talk(voice: number, percent: (voice: number) => number): number {
  if (!mixer) return 100;
  const { voiceFrom, holdMs, downMs, upMs } = musicState_RULES.duck;
  const now = mixer.audio.currentTime;
  if (voice >= voiceFrom) talkedAt = now;
  const target = percent(now - talkedAt < holdMs / 1000 ? Math.max(voice, voiceFrom) : 0) / 100;
  if (target !== ducked) {
    mixer.duck.gain.setTargetAtTime(target, now, (target < ducked ? downMs : upMs) / 3000);
    ducked = target;
  }
  return Math.round(target * 100);
}

/** Plays a note at `when` (audio clock), on the radio or outside. Silent while its sample is still loading, or with that volume at 0. */
export function appSound_play(note: MusicStateNote, when: number): void {
  const bus: AppSoundBus = note.voice === 'outside' ? 'outside' : 'radio';
  if (!mixer || volumes[bus] === 0) return;
  if (bus === 'radio' && !loading) void appSound_load(mixer.audio);
  const loud = (note.volume / 100) ** 1.5 * 0.9;
  if (note.voice === 'bass' && note.sound === 'synth') return appMoog_play(mixer.moog, note.pitch, loud, Math.max(when, mixer.audio.currentTime));
  const { key, rate } = appSound_sample(note);
  const sample = samples.get(key);
  if (!sample) return void appSound_fetch(mixer.audio, key);
  const { audio, buses, reverb } = mixer;
  const start = Math.max(when, audio.currentTime);
  const group = `${note.voice}/${note.sound}`;
  if (note.cuts) for (const v of voices) if (v.key === group && v.start < start - 0.001) appSound_end(v, start, RELEASE[note.voice]);
  const source = audio.createBufferSource();
  source.buffer = sample.buffer;
  source.playbackRate.value = rate;
  const gain = audio.createGain();
  gain.gain.value = loud;
  source.connect(gain).connect(buses[bus]);
  const echo = bus === 'radio' ? appReverb_send(reverb, note) : null;
  if (echo) gain.connect(echo);
  source.start(start, sample.skip);
  const voice: Voice = { key: group, start, source, gain };
  source.onended = () => (voices = voices.filter((v) => v !== voice));
  voices.push(voice);
  if (note.lengthMs) appSound_end(voice, start + note.lengthMs / 1000, Math.max(RELEASE[note.voice], note.lengthMs / 2500));
}

/** Loads what these notes need, to play them soon. */
export function appSound_prepare(notes: readonly MusicStateNote[]): void {
  if (mixer) for (const note of notes) void appSound_fetch(mixer.audio, appSound_sample(note).key);
}

/** The recording a note is played from, and how much faster. */
function appSound_sample(note: MusicStateNote): { key: string; rate: number } {
  if (note.sound in HIGHEST) {
    const highest = HIGHEST[note.sound as keyof typeof HIGHEST];
    const from = Math.max(LOWEST, Math.min(highest, LOWEST + GAP * Math.round((note.pitch - LOWEST) / GAP)));
    return { key: `${note.sound}${from}`, rate: 2 ** ((note.pitch - from) / 12) };
  }
  return { key: note.sound, rate: note.voice === 'outside' ? 2 ** ((note.pitch - musicGrid_BASE_PITCH) / 12) : 1 };
}

/** A drone sounds like this from now on (call as often as it changes); null = it fades away. */
export function appSound_drone(name: GameDroneName, sound: GameDroneSound | null): void {
  const drone = drones.get(name);
  if (!mixer || !sound || volumes.outside === 0) {
    if (!drone || !mixer) return;
    drone.gain.gain.setTargetAtTime(0, mixer.audio.currentTime, DRONE_END / 4);
    drone.source.stop(mixer.audio.currentTime + DRONE_END * 2);
    drones.delete(name);
    return;
  }
  const now = drone ?? appSound_droneStart(mixer, name, sound);
  if (!now || (Math.abs(now.pitch - sound.pitch) < 0.01 && Math.abs(now.volume - sound.volume) < 0.5)) return;
  now.source.playbackRate.setTargetAtTime(2 ** ((sound.pitch - now.recorded) / 12), mixer.audio.currentTime, sound.glideMs / 3000);
  now.gain.gain.setTargetAtTime((sound.volume / 100) ** 1.5, mixer.audio.currentTime, Math.max(sound.glideMs, 100) / 3000);
  [now.pitch, now.volume] = [sound.pitch, sound.volume];
}

/** Starts a drone silent, on its recording nearest to the pitch; null while that loads. */
function appSound_droneStart({ audio, buses }: Mixer, name: GameDroneName, sound: GameDroneSound): Drone | null {
  const recorded = Object.keys(FILES).map((path) => Number(new RegExp(`/${name}(\\d+)\\.m4a$`).exec(path)?.[1] ?? NaN)).filter((midi) => !Number.isNaN(midi))
    .sort((a, b) => Math.abs(a - sound.pitch) - Math.abs(b - sound.pitch))[0];
  if (recorded === undefined) return null;
  const key = `${name}${recorded}`;
  const sample = samples.get(key);
  if (!sample) return void appSound_fetch(audio, key), null;
  if (!loops.has(key)) {
    const { buffer } = sample;
    const waves = gameDrone_loop(Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i)), buffer.sampleRate);
    const loop = audio.createBuffer(waves.length, waves[0].length, buffer.sampleRate);
    waves.forEach((wave, i) => loop.copyToChannel(wave, i));
    loops.set(key, loop);
  }
  const source = audio.createBufferSource();
  source.buffer = loops.get(key)!;
  source.loop = true;
  source.playbackRate.value = 2 ** ((sound.pitch - recorded) / 12);
  const gain = audio.createGain();
  gain.gain.value = 0;
  source.connect(gain).connect(buses.outside);
  source.start();
  const drone: Drone = { source, gain, recorded, pitch: sound.pitch, volume: 0 };
  drones.set(name, drone);
  return drone;
}

/** The flight ended: what sounds fades, what was scheduled never starts. */
export function appSound_stop(): void {
  if (!mixer) return;
  for (const name of [...drones.keys()]) appSound_drone(name, null);
  appMoog_stop(mixer.moog, 0.5);
  for (const v of voices) {
    if (v.start > mixer.audio.currentTime) v.source.stop();
    else appSound_end(v, mixer.audio.currentTime, 0.5);
  }
}

function appSound_end(voice: Voice, at: number, seconds: number): void {
  voice.key = '';
  voice.gain.gain.setTargetAtTime(0, at, seconds / 3);
  voice.source.stop(at + seconds * 2);
}

/** Every sample, a few at a time. */
async function appSound_load(audio: AudioContext): Promise<void> {
  loading = true;
  const todo = Object.keys(FILES).map((path) => path.slice(path.lastIndexOf('/') + 1, path.lastIndexOf('.')));
  await Promise.all(Array.from({ length: LOADERS }, async () => {
    for (let key = todo.pop(); key; key = todo.pop()) await appSound_fetch(audio, key);
  }));
}

/** One sample, once; a file that fails is left out (its notes are silent). */
async function appSound_fetch(audio: AudioContext, key: string): Promise<void> {
  if (asked.has(key)) return;
  asked.add(key);
  try {
    const buffer = await audio.decodeAudioData(await (await fetch(FILES[`../sounds/${key}.m4a`])).arrayBuffer());
    samples.set(key, { buffer, skip: appSound_silence(buffer) });
  } catch (error) {
    console.warn('[appSound] no sample', key, (error as Error).message);
  }
}

/** Seconds of silence a decoder may leave in front. */
function appSound_silence(buffer: AudioBuffer): number {
  const wave = buffer.getChannelData(0);
  let peak = 0;
  for (const v of wave) peak = Math.max(peak, Math.abs(v));
  let first = 0;
  while (first < wave.length && Math.abs(wave[first]) < peak * 0.01) first++;
  return Math.max(0, first / buffer.sampleRate - 0.002);
}
