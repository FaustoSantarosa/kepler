// @file Sounds that hold (the wind, the warp): one long looping note each, in the score's key. Numbers in gameDrone.config.json (score lab).
//
// The wind's loudness and pitch follow its strength where the player stands (`from`–100, silent below). The warp's pitch is a curve in time, as
// long as its animation; its loudness goes in straight lines between the warp's four points (press, jump, trails end, end).
// Files: src/client/sounds/<name><MIDI>.m4a (dev/scripts/droneSamples.py), one or more per drone.
import file from './gameDrone.config.json';
import { gameShipFlight_TUNING } from './gameShipFlight';
import { musicGrid_pitch } from './musicGrid';
import type { MusicState } from './musicState';

export type GameDroneName = 'wind' | 'warp';
type Drone = {
  /** Its note: a place in the melody's scale (0 = the key's home note near middle C, -5 = an octave lower). */
  place: number;
  /** Semitones above its note, at amount 0 (the wind: at `from`) and at 100. */
  semitones: [number, number];
  /** How long it takes to follow a change. */
  glideMs: number;
};
export type GameDroneConfig = {
  /** Silent up to strength `from`; loudness (and pitch) at `from` and at 100. */
  wind: Drone & { from: number; volume: [number, number] };
  /** Loudness (100 = as recorded, more is louder) when J is pressed, when the jump begins, when the star trails end, and at the warp's end, its offset included. */
  warp: Drone & { volumes: { press: number; jump: number; trailsEnd: number; end: number } };
};
export const gameDrone_CONFIG = file as unknown as GameDroneConfig;

/** How a drone sounds now. The pitch is a MIDI number, not a whole one while it slides. */
export interface GameDroneSound {
  pitch: number;
  volume: number;
  glideMs: number;
}

export function gameDrone_wind(score: MusicState, strength: number): GameDroneSound {
  const { from } = gameDrone_CONFIG.wind;
  const share = Math.max(0, Math.min(1, (strength - from) / Math.max(1, 100 - from)));
  return { pitch: gameDrone_pitch(score, 'wind', share), volume: gameDrone_between(gameDrone_CONFIG.wind.volume, share), glideMs: gameDrone_CONFIG.wind.glideMs };
}

/** At a tick of the warp (header.shipWarp: 1 = just pressed), whose jump begins after `load` ticks and ends after `end`: the pitch goes up while the view narrows (loading), down while it opens (the jump). */
export function gameDrone_warp(score: MusicState, tick: number, load: number, end: number): GameDroneSound {
  const gone = Math.max(0, tick - 1);
  const share = gone < load ? 1 - (1 - gone / load) ** 3 : Math.max(0, 1 - (gone - load) / Math.max(1, end - load)) ** 2;
  return { pitch: gameDrone_pitch(score, 'warp', share), volume: gameDrone_warpVolume(gone, load, end), glideMs: gameDrone_CONFIG.warp.glideMs };
}

function gameDrone_warpVolume(gone: number, load: number, end: number): number {
  const { press, jump, trailsEnd, end: last } = gameDrone_CONFIG.warp.volumes;
  const trails = Math.max(load, end - gameShipFlight_TUNING.trailsEndEarly);
  const gameDrone_leg = (from: number, to: number, volumes: [number, number]): number => gameDrone_between(volumes, Math.min(1, (gone - from) / Math.max(1, to - from)));
  if (gone < load) return gameDrone_leg(0, load, [press, jump]);
  return gone < trails ? gameDrone_leg(load, trails, [jump, trailsEnd]) : gameDrone_leg(trails, end, [trailsEnd, last]);
}

function gameDrone_pitch(score: MusicState, name: GameDroneName, share: number): number {
  const { place, semitones } = gameDrone_CONFIG[name];
  return musicGrid_pitch(score, place) + gameDrone_between(semitones, share);
}

function gameDrone_between([from, to]: [number, number], share: number): number {
  return from + (to - from) * share;
}

/** Makes a held note loop without a click: leaves out its attack and end, and melts its last part into its first. One array per channel. */
export function gameDrone_loop(channels: Float32Array[], rate: number): Float32Array<ArrayBuffer>[] {
  const wave = channels[0];
  let peak = 0;
  for (const v of wave) peak = Math.max(peak, Math.abs(v));
  let first = 0;
  let last = wave.length - 1;
  while (first < last && Math.abs(wave[first]) < peak * 0.25) first++;
  while (last > first && Math.abs(wave[last]) < peak * 0.25) last--;
  const fade = Math.floor(Math.min(rate, (last - first) / 3));
  const length = last - first - fade;
  return channels.map((channel) => {
    const out = new Float32Array(Math.max(1, length));
    for (let i = 0; i < length; i++) {
      const turn = i < fade ? ((i / fade) * Math.PI) / 2 : 0;
      out[i] = i < fade ? channel[first + i] * Math.sin(turn) + channel[first + length + i] * Math.cos(turn) : channel[first + i];
    }
    return out;
  });
}
