// @file The sounds each creature makes, rolled from the seed for each species and kind of NPC within the ranges of lifeSound.config.json: the same creature always sounds the same. And a hit, whoever gives it: a random note on the instrument the music is on. And the player's own wound: one deep dramatic note.
//
// They are played on the score's grid and scale (musicGrid), by each browser for what happens near its player.
// To add a sound: its ranges in the config file, and the event that causes it in lifeSound_heard.
import type { PeerProtocolEvent } from '../../shared/peerProtocol';
import { gameCrew_isPlayer } from './gameCrew';
import { gameEvents_KIND } from './gameEvents';
import { gameMaterials_isRock } from './gameMaterials';
import { gameRandom_PURPOSE, gameRandom_below, gameRandom_range } from './gameRandom';
import type { GameState, GameStateThing } from './gameState';
import file from './lifeSound.config.json';
import { lifeRelations_species } from './lifeRelations';
import type { LifeSpeciesDef } from './lifeSpecies';
import { lifeSpecies_LOOK } from './lifeSpecies';
import type { MusicGridSound } from './musicGrid';
import { musicGrid_BASE_PITCH, musicGrid_highestHome, musicGrid_instrument, musicGrid_lowestHome } from './musicGrid';
import type { MusicState } from './musicState';
import { thingTypes_get } from './thingTypes';

export const lifeSound_CONFIG = file as unknown as LifeSoundConfig;
/** What a creature sounds for. */
export type LifeSoundCause = 'bumped';
export type LifeSoundFlare = 'launch' | 'pulse';
type Range = [number, number];
/** One sound's ranges. A place is a note of the melody's scale, counted from the key's home note (5 = an octave). */
export interface LifeSoundRanges {
  /** Weight of each base sound; each layer draws one. */
  bases: Record<MusicGridSound['layers'][number]['base'], number>;
  layers: Range;
  notes: Range;
  /** Chance (%) of a silence between two notes. */
  silence: number;
  /** Most places from one note to the next. */
  leap: number;
  /** The biggest creatures' first note and the smallest ones', and how far a species may be from that. */
  place: Range;
  placeAnyway: number;
  volume: Range;
  lengthMs: number;
}
export type LifeSoundConfig = Record<LifeSoundCause, LifeSoundRanges> & {
  grid: { eighthAboveBpm: number; lateMs: number; mostPerHit: number };
  hearing: { nearCells: number; farCells: number };
  /** A hit's note: from which place to which, any of them. `breakVolume`: the key's highest home note over it when the hit breaks a rock. */
  hit: { place: Range; volume: number; breakVolume: number; lengthMs: number };
  /**
   * The player's own wound: the key's home note, on every octave from the first to the last (0 = the lowest there is),
   * on piano and strings at once (their volumes), over a drum, and a cymbal from `crashPoints` lost on.
   * A wound of 1 point sounds `softer` (%) than that; each other point gives `point` back.
   */
  hurt: { octaves: Range; piano: number; strings: number; kick: number; crash: number; crashPoints: number; softer: number; point: number; lengthMs: number };
  /** An emergency flare: how far it is heard, ticks between pulses, and its launch and pulse. */
  flare: { nearCells: number; farCells: number; pulseTicks: number } & Record<LifeSoundFlare, { /** First and last note. */ place: Range; notes: number; volume: number; lengthMs: number }>;
  /** A thump of the player's own heartbeat; `pitch` in semitones from the recording. */
  heart: { volume: number; pitch: number; lengthMs: number };
};

const CAUSES: readonly LifeSoundCause[] = ['bumped'];
/** NPCs without a species: their dice, and their size (1/100 world units, as species' looks). */
const NPCS: Record<string, { index: number; size: number }> = { astronaut: { index: 1001, size: 80 }, robot: { index: 1002, size: 80 }, otherRobot: { index: 1003, size: 80 } };

/** Who makes a sound: a species, or a kind of NPC by its thing type key. */
export type LifeSoundMaker = LifeSpeciesDef | string;

/** The creature an event makes sound and why, or null: players and things without life are silent. */
export function lifeSound_heard(state: GameState, event: PeerProtocolEvent): { thing: GameStateThing; maker: LifeSoundMaker; cause: LifeSoundCause } | null {
  // It walked into something, or something pushed it.
  if (event.kind !== gameEvents_KIND.bump && event.kind !== gameEvents_KIND.pushed) return null;
  const thing = state.things.get(event.a);
  if (!thing || thing.health <= 0 || gameCrew_isPlayer(state, thing.id)) return null;
  const { key } = thingTypes_get(thing.type);
  const maker = NPCS[key] ? key : key.startsWith('sp:') ? lifeRelations_species(state, thing) : undefined;
  return !maker || (typeof maker !== 'string' && maker.tied) ? null : { thing, maker, cause: 'bumped' };
}

/** Where a hit is heard (what was hit, or who hit it once that is gone), who gave it, and its random number; null for other events. Players' hits sound too. */
export function lifeSound_struck(state: GameState, event: PeerProtocolEvent): { thing: GameStateThing; by: number; random: number } | null {
  if (event.kind !== gameEvents_KIND.hit) return null;
  const thing = state.things.get(event.a) ?? state.things.get(event.b);
  return thing ? { thing, by: event.b, random: event.c } : null;
}

/** Whether a hit broke a rock into smaller ones: its end is among the events of the same moment. */
export function lifeSound_broke(hit: PeerProtocolEvent, events: readonly PeerProtocolEvent[]): boolean {
  return events.some((e) => e.kind === gameEvents_KIND.death && e.a === hit.a && gameMaterials_isRock(thingTypes_get(e.b).key));
}

/** A hit's sound: any note of the melody's scale in the range, on the instrument the music is on now; when it breaks a rock, with the key's highest home note over it. */
export function lifeSound_hit(score: MusicState, random: number, broke = false): MusicGridSound {
  const { place: [low, high], volume, breakVolume, lengthMs } = lifeSound_CONFIG.hit;
  const base = musicGrid_instrument(score);
  const layers: MusicGridSound['layers'] = [{ base, volume }];
  if (broke) layers.push({ base, volume: breakVolume, pitch: musicGrid_highestHome(score) });
  return { places: [low + (random % (high - low + 1))], layers, lengthMs };
}

/** The player's own wound, this many points: one deep note, the key's home, so it fits whatever is being played. */
export function lifeSound_hurt(score: MusicState, points: number): MusicGridSound {
  const { octaves: [low, high], piano, strings, kick, crash, crashPoints, softer, point, lengthMs } = lifeSound_CONFIG.hurt;
  const loud = Math.max(0, Math.min(100, 100 - softer + point * (points - 1)));
  const layers: MusicGridSound['layers'] = [{ base: 'kick', volume: kick, pitch: musicGrid_BASE_PITCH }];
  if (points >= crashPoints) layers.push({ base: 'crash', volume: crash, pitch: musicGrid_BASE_PITCH });
  for (let octave = low; octave <= high; octave++) {
    const pitch = musicGrid_lowestHome(score) + 12 * octave;
    layers.push({ base: 'piano', volume: piano, pitch }, { base: 'strings', volume: strings, pitch });
  }
  return { places: [0], layers: layers.map((layer) => ({ ...layer, volume: Math.round((layer.volume * loud) / 100) })), lengthMs };
}

/** A flare's sound: notes climbing the melody's scale from the first place to the last; the launch with a hiss. */
export function lifeSound_flare(which: LifeSoundFlare): MusicGridSound {
  const { place: [from, to], notes, volume, lengthMs } = lifeSound_CONFIG.flare[which];
  const places = Array.from({ length: Math.max(1, notes) }, (_, i) => from + Math.round(((to - from) * i) / Math.max(1, notes - 1)));
  const layers: MusicGridSound['layers'] = [{ base: 'synth', volume }];
  if (which === 'launch') layers.push({ base: 'hat', volume: Math.round(volume / 2), pitch: 60 });
  return { places, layers, lengthMs };
}

export function lifeSound_of(seed: number, maker: LifeSoundMaker, cause: LifeSoundCause): MusicGridSound {
  const ranges = lifeSound_CONFIG[cause];
  const { index, size } = typeof maker === 'string' ? NPCS[maker] : { index: maker.index, size: maker.look.size };
  let die = CAUSES.indexOf(cause) * 1000;
  const lifeSound_roll = ([min, max]: Range): number => gameRandom_range(min, max, seed, index, ++die, gameRandom_PURPOSE.sound);
  const layers = Array.from({ length: lifeSound_roll(ranges.layers) }, () => {
    let rest = gameRandom_below(Object.values(ranges.bases).reduce((sum, w) => sum + w, 0), seed, index, ++die, gameRandom_PURPOSE.sound);
    const base = Object.entries(ranges.bases).find(([, weight]) => (rest -= weight) < 0)?.[0] ?? 'hat';
    return { base: base as keyof typeof ranges.bases, volume: lifeSound_roll(ranges.volume) };
  });
  const [low, high] = ranges.place;
  let place = low + Math.round(((high - low) * lifeSound_smallness(size)) / 100) + lifeSound_roll([-ranges.placeAnyway, ranges.placeAnyway]);
  const places: (number | null)[] = [place];
  for (let left = lifeSound_roll(ranges.notes) - 1; left > 0; left--) {
    if (lifeSound_roll([1, 100]) <= ranges.silence) places.push(null);
    places.push((place += lifeSound_roll([-ranges.leap, ranges.leap])));
  }
  return { places, layers, lengthMs: ranges.lengthMs };
}

/** 0 = as big as life gets, 100 = the smallest. */
function lifeSound_smallness(size: number): number {
  const sizes = [lifeSpecies_LOOK.level1, lifeSpecies_LOOK.level2, lifeSpecies_LOOK.level3].flatMap((level) => level.size);
  const [min, max] = [Math.min(...sizes), Math.max(...sizes)];
  return Math.max(0, Math.min(100, Math.round(((max - size) * 100) / Math.max(1, max - min))));
}
