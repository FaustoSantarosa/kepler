// @file Reads the page address (room link and test flags) and keeps it in sync with what the player is doing.
//
// Flags work the same locally and online, so a link can put anyone (you or a friend) straight into a test.
//
//   ?room=<id>   join that crew (the "copy link" button makes these)
//   ?solo        start a solo flight immediately (same as ?room=solo)
//   &seed=<n>    the world seed of a new flight (solo or as host), to revisit a planet: ?solo&seed=3
//   &seat=<token> with ?room: take that named seat of a saved game (the time machine's seat links)
//   &inmortal    crew astronauts cannot die (also &immortal); the host's flag counts for the whole crew
//   &infinite    every half second, everything that can be full refills: crew health, suit (repaired), food, battery,
//                oxygen tank, jetpack, and the crew ship's hull, devices, fuel and warp battery; the host's flag counts for the crew
//   &nobounce    no ground bounce light from chest lamps (renderActorBounce): to compare looks and cost
//   &fps         show frames per second, the slowest frame and the render scale under the score and version
//   &info        show the current planet or moon's facts under them: caves, tide lock, habitable (and why)
//   &aboard      a new flight starts with the crew already in the ship (to try flying: tap L to take off)
//   &cave        a new flight starts with the crew on the rim of a hole of the planet's first cave system (walk in
//                to fall into the cave); with &body to pick a planet with caves (&info tells): ?solo&seed=18&body=1&cave
//   &body=<n>    a new flight starts on that planet or moon (solar system index, as the labs number them) instead
//                of the landing planet: ?solo&seed=12&body=3 (a sun is ignored)
//   &npc=<n>     a new flight has n NPC astronauts in the crew besides the players (up to 8): ?solo&npc=2
//   &bench       adds window.kepler_bench(): draws frames back to back and returns their cost (dev/docs/PERFORMANCE.md)
//
// To add a flag: add a field to UrlFlags, read it in urlFlags_read, list it here and in
// dev/docs/TESTING.md, then use it where it matters (appSession.ts decides what each flag does).
// Flags combine: ?solo&otherFlag

export interface UrlFlags {
  /** A crew to join, or null. Never 'solo'. */
  roomId: string | null;
  solo: boolean;
  /** A saved game's seat token, or null. */
  seat: string | null;
  /** World seed for new flights, or null for a random one. */
  seed: number | null;
  /** Crew astronauts cannot die (new flights started here as host). */
  immortal: boolean;
  /** Crew meters and the crew ship stay full (new flights started here as host). */
  infinite: boolean;
  /** Show the frame-rate meter. */
  fps: boolean;
  /** Show the current body's info (caves, locked, habitable). */
  info: boolean;
  /** Turn off the chest lamps' ground bounce light. */
  noBounce: boolean;
  /** Expose window.kepler_bench() to measure the frame cost. */
  bench: boolean;
  /** New flights start with the crew aboard the ship. */
  aboard: boolean;
  /** New flights start with the crew on the rim of a cave's hole. */
  cave: boolean;
  /** NPC crew mates in new flights. */
  npc: number;
  /** The planet or moon (system index) new flights start on, or null for the landing planet. */
  body: number | null;
}

export function urlFlags_read(): UrlFlags {
  const params = new URLSearchParams(location.search);
  const room = params.get('room');
  const solo = params.has('solo') || room === 'solo';
  return { roomId: room && room !== 'solo' ? room : null, solo, seat: params.get('seat'), seed: params.has('seed') ? Number(params.get('seed')) >>> 0 : null, immortal: params.has('inmortal') || params.has('immortal'), infinite: params.has('infinite'), fps: params.has('fps'), info: params.has('info'), noBounce: params.has('nobounce'), bench: params.has('bench'), aboard: params.has('aboard'), cave: params.has('cave'), npc: Math.max(0, Math.trunc(Number(params.get('npc')) || 0)), body: params.has('body') ? Math.max(0, Math.trunc(Number(params.get('body')) || 0)) : null };
}

/** The link a crew member shares so friends land directly in the crew. */
export function urlFlags_roomLink(roomId: string): string {
  return `${location.origin}${location.pathname}?room=${encodeURIComponent(roomId)}`;
}

/** A saved game's seat link: opens the crew and takes that seat. */
export function urlFlags_seatLink(roomId: string, token: string): string {
  return `${urlFlags_roomLink(roomId)}&seat=${encodeURIComponent(token)}`;
}

/**
 * Rewrites the address bar to match where the player is, keeping any other test flags,
 * so refreshing the page returns to the same place.
 */
export function urlFlags_setPlace(place: { roomId: string } | 'solo' | 'start'): void {
  const params = new URLSearchParams(location.search);
  params.delete('room');
  params.delete('solo');
  params.delete('seat'); // used once; the token is remembered in localMemory
  if (place === 'solo') params.set('solo', '');
  else if (place !== 'start') params.set('room', place.roomId);
  const query = params.toString().replace(/=(&|$)/g, '$1'); // "?solo=" -> "?solo"
  history.replaceState(null, '', `${location.pathname}${query ? `?${query}` : ''}`);
}
