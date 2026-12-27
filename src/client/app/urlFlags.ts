// @file Reads the page address (room link and test flags) and keeps it in sync with what the player is doing.
//
// Flags work the same locally and online, so a link can put anyone (you or a friend) straight into a test.
//
//   ?room=<id>   join that crew (the "copy link" button makes these)
//   ?solo        start a solo flight immediately (same as ?room=solo)
//   &seed=<n>    the world seed of a new flight (solo or as host), to revisit a planet: ?solo&seed=3
//   &random      a new flight always gets a new random seed, also when the page is refreshed; &seed is then ignored
//   &seat=<token> with ?room: take that named seat of a saved game (the time machine's seat links)
//   &inmortal    crew astronauts cannot die (also &immortal); the host's flag counts for the whole crew
//   &infinite    every half second, everything that can be full refills: crew health, food, battery,
//                oxygen tank, jetpack, and the crew ship's systems, fuel and warp battery; the host's flag counts for the crew
//   &nobounce    no ground bounce light from chest lamps (renderActorBounce): to compare looks and cost
//   &quality=<q> graphics quality high, low, auto or toaster for this page, over the player's saved choice (appQuality)
//   &fps         show frames per second, the slowest frame and the render scale under the score and version
//   &info        show the current planet or moon's facts under them: caves, tide lock, habitable (and why)
//   &intro       the robot's introduction also with &out, &aboard or &cave, which skip it: every other new flight has it
//                (with &info, the creatures of the CB of arrival are listed beside it)
//   &aboard      a new flight starts with the crew in the ship, ready to fly: tap L to take off (without it L jumps out)
//   &out         a new flight starts with the crew standing outside the ship
//   &cave        a new flight starts with the crew on the rim of a hole of the planet's first cave system (walk in
//                to fall into the cave); with &body to pick a planet with caves (&info tells): ?solo&seed=18&body=1&cave
//   &body=<n>    a new flight starts on that planet or moon (solar system index, as the labs number them) instead
//                of the landing planet: ?solo&seed=12&body=3 (a sun is ignored)
//   &npc=<n>     a new flight has n NPC astronauts in the crew besides the players (up to 8): ?solo&npc=2
//   &speed=<x>   time runs x times faster (0.1 … 64; 1 = normal; host and solo): game ticks per real tick, for tests
//   &past=100   simulates only this many minutes of history and ecosystems before the flight (0 = none; 1000 without it)
//   &log         records how the game runs while you play (appLog): F9 marks a moment that felt wrong, F8 downloads the
//                log as one file with every flight since the last download: ?log, ?solo&seed=3&log
//   &bench       adds window.kepler_bench(): draws frames back to back and returns their cost (dev/docs/PERFORMANCE.md)
//
// Two kinds. Start parameters (seed, random, body, npc, aboard, out, cave, inmortal, infinite, speed, past, intro: urlFlags_START_KEYS) say how a
// flight starts; the host's count for the whole crew and changing them later does nothing (appStart). The others are
// about this page only (fps, info, quality, nobounce, log, bench) and each player has their own.
// While a flight runs the address shows its start parameters, always with the seed, in every browser of the crew;
// in a waiting room, the ones the crew will take off with.
//
// To add a flag: add a field to UrlFlags, read it in urlFlags_read (a start parameter: UrlFlagsStart, urlFlags_START_KEYS and urlFlags_start), list it here and in
// dev/docs/TESTING.md, then use it where it matters (appSession.ts decides what each flag does).
// Flags combine: ?solo&otherFlag

import { gamePast_MINUTES } from '../game/gamePast';

/** How a flight starts. */
export interface UrlFlagsStart {
  /** World seed, or null for a random one (always null with &random). */
  seed: number | null;
  /** Crew astronauts cannot die. */
  immortal: boolean;
  /** Crew meters and the crew ship stay full. */
  infinite: boolean;
  /** Game ticks per real tick (1 = normal time). */
  speed: number;
  /** The crew starts aboard the ship. */
  aboard: boolean;
  /** The robot's introduction comes first: always, but for the flags that put the crew straight into a test. */
  intro: boolean;
  /** The crew starts outside the ship. */
  out: boolean;
  /** The crew starts on the rim of a cave's hole. */
  cave: boolean;
  /** NPC crew mates. */
  npc: number;
  /** The planet or moon (system index) to start on, or null for the landing planet. */
  body: number | null;
  /** Simulated minutes of history and ecosystems before the flight; 0 = none. */
  past: number;
}

const urlFlags_START_KEYS = ['seed', 'random', 'body', 'npc', 'aboard', 'out', 'cave', 'inmortal', 'immortal', 'infinite', 'speed', 'past', 'intro'];

export interface UrlFlags {
  /** A crew to join, or null. Never 'solo'. */
  roomId: string | null;
  solo: boolean;
  /** A saved game's seat token, or null. */
  seat: string | null;
  /** Graphics quality for this page, or null for the player's own choice. */
  quality: 'high' | 'low' | 'auto' | 'toaster' | null;
  /** Show the frame-rate meter. */
  fps: boolean;
  /** Show the current body's info (caves, locked, habitable). */
  info: boolean;
  /** Turn off the chest lamps' ground bounce light. */
  noBounce: boolean;
  /** Record the session's performance to download (appLog). */
  log: boolean;
  /** Expose window.kepler_bench() to measure the frame cost. */
  bench: boolean;
}

export function urlFlags_read(): UrlFlags {
  const params = new URLSearchParams(location.search);
  const room = params.get('room');
  const solo = params.has('solo') || room === 'solo';
  const quality = params.get('quality');
  return { quality: quality === 'high' || quality === 'low' || quality === 'auto' || quality === 'toaster' ? quality : null, roomId: room && room !== 'solo' ? room : null, solo, seat: params.get('seat'), fps: params.has('fps'), info: params.has('info'), noBounce: params.has('nobounce'), log: params.has('log'), bench: params.has('bench') };
}

/** The start parameters in a query string, read. */
export function urlFlags_start(query: string): UrlFlagsStart {
  const params = new URLSearchParams(query);
  return {
    seed: params.get('seed') && !params.has('random') ? Number(params.get('seed')) >>> 0 : null,
    immortal: params.has('inmortal') || params.has('immortal'),
    infinite: params.has('infinite'),
    speed: Math.min(64, Math.max(0.1, Number(params.get('speed')) || 1)),
    aboard: params.has('aboard'),
    intro: params.has('intro') || !['out', 'aboard', 'cave'].some((key) => params.has(key)),
    out: params.has('out'),
    cave: params.has('cave'),
    npc: Math.max(0, Math.trunc(Number(params.get('npc')) || 0)),
    body: params.has('body') ? Math.max(0, Math.trunc(Number(params.get('body')) || 0)) : null,
    past: params.has('past') ? Math.max(0, Math.min(gamePast_MINUTES, Math.trunc(Number(params.get('past')) || 0))) : gamePast_MINUTES,
  };
}

/**
 * Only the start parameters of a query string, as text. `seed` (the one a flight got) replaces theirs and settles
 * &random, which is dropped; without it, &random drops their seed.
 */
export function urlFlags_startQuery(query: string, seed: number | null = null): string {
  const from = new URLSearchParams(query);
  const params = new URLSearchParams();
  for (const key of urlFlags_START_KEYS) {
    if (key === 'seed' && seed !== null) params.set(key, String(seed));
    else if (key === 'seed' && from.has('random')) continue;
    else if (key === 'random' && seed !== null) continue;
    else if (from.has(key)) params.set(key, from.get(key) ?? '');
  }
  return urlFlags_text(params);
}

/**
 * The start parameters the player asked for in this page's link. The address shows the running flight's own instead
 * (setPlace), so the asked ones are kept beside it in the history entry, which survives a page refresh.
 */
export function urlFlags_asked(): string {
  const kept = (history.state as { asked?: unknown } | null)?.asked;
  return urlFlags_startQuery(typeof kept === 'string' ? kept : location.search);
}

/** Start parameters without the ones that say which world (the host chose another one). */
export function urlFlags_withoutSeed(query: string): string {
  const params = new URLSearchParams(query);
  for (const key of ['seed', 'random']) params.delete(key);
  return urlFlags_text(params);
}

/** The world the link asked for no longer counts, the rest of what it asked does: a refresh keeps the chosen one. */
export function urlFlags_dropAskedSeed(): void {
  history.replaceState({ asked: urlFlags_withoutSeed(urlFlags_asked()) }, '');
}

/** Forgets the asked start parameters (a guest's: the crew has the host's). */
export function urlFlags_dropAsked(): void {
  history.replaceState({ asked: '' }, '');
}

/** This page's flags for the log: never the crew's link or its seat. */
export function urlFlags_logQuery(): string {
  const params = new URLSearchParams(location.search);
  for (const key of ['room', 'seat']) params.delete(key);
  return urlFlags_text(params);
}

/** "solo=&seed=3" -> "solo&seed=3" */
function urlFlags_text(params: URLSearchParams): string {
  return params.toString().replace(/=(&|$)/g, '$1');
}

/** The link a crew member shares so friends land directly in the crew. */
export function urlFlags_roomLink(roomId: string): string {
  return `${location.origin}${location.pathname}?room=${encodeURIComponent(roomId)}`;
}

/** A link that starts a solo flight on this seed, keeping the test flags in use (never the crew or its seat token). */
export function urlFlags_replayLink(seed: number): string {
  const params = new URLSearchParams(location.search);
  for (const key of ['room', 'seat', 'solo', 'seed', 'random']) params.delete(key);
  const flags = urlFlags_text(params);
  return `${location.origin}${location.pathname}?solo&seed=${seed}${flags ? `&${flags}` : ''}`;
}

/** A saved game's seat link: opens the crew and takes that seat. */
export function urlFlags_seatLink(roomId: string, token: string): string {
  return `${urlFlags_roomLink(roomId)}&seat=${encodeURIComponent(token)}`;
}

/**
 * Rewrites the address bar to match where the player is, keeping this page's own flags, so refreshing the page returns
 * to the same place. `start`: the start parameters to show (the running
 * flight's, or in a waiting room the crew's); null = the asked ones.
 */
export function urlFlags_setPlace(place: { roomId: string } | 'solo' | 'start', start: string | null = null): void {
  const asked = urlFlags_asked();
  const own = new URLSearchParams(location.search);
  for (const key of ['room', 'solo', 'seat', ...urlFlags_START_KEYS]) own.delete(key); // used once; the token is remembered in localMemory
  const params = new URLSearchParams();
  if (place === 'solo') params.set('solo', '');
  else if (place !== 'start') params.set('room', place.roomId);
  const shown = new URLSearchParams(urlFlags_startQuery(start ?? asked));
  if (new URLSearchParams(asked).has('random')) shown.set('random', ''); // a running flight's start has only its seed: a refresh must draw another
  const query = [urlFlags_text(params), urlFlags_text(shown), urlFlags_text(own)].filter(Boolean).join('&');
  history.replaceState({ asked }, '', `${location.pathname}${query ? `?${query}` : ''}`);
}
