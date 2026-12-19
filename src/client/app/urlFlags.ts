// @file Reads the page address (room link and test flags) and keeps it in sync with what the player is doing.
//
// Flags work the same locally and online, so a link can put anyone (you or a friend) straight into a test.
//
//   ?room=<id>   join that crew (the "copy link" button makes these)
//   ?solo        start a solo flight immediately (same as ?room=solo)
//
// To add a flag: add a field to UrlFlags, read it in urlFlags_read, list it here and in
// docs/TESTING.md, then use it where it matters (appSession.ts decides what each flag does).
// Flags combine: ?solo&otherFlag

export interface UrlFlags {
  /** A crew to join, or null. Never 'solo'. */
  roomId: string | null;
  solo: boolean;
}

export function urlFlags_read(): UrlFlags {
  const params = new URLSearchParams(location.search);
  const room = params.get('room');
  const solo = params.has('solo') || room === 'solo';
  return { roomId: room && room !== 'solo' ? room : null, solo };
}

/** The link a crew member shares so friends land directly in the crew. */
export function urlFlags_roomLink(roomId: string): string {
  return `${location.origin}${location.pathname}?room=${encodeURIComponent(roomId)}`;
}

/**
 * Rewrites the address bar to match where the player is, keeping any other test flags,
 * so refreshing the page returns to the same place.
 */
export function urlFlags_setPlace(place: { roomId: string } | 'solo' | 'start'): void {
  const params = new URLSearchParams(location.search);
  params.delete('room');
  params.delete('solo');
  if (place === 'solo') params.set('solo', '');
  else if (place !== 'start') params.set('room', place.roomId);
  const query = params.toString().replace(/=(&|$)/g, '$1'); // "?solo=" -> "?solo"
  history.replaceState(null, '', `${location.pathname}${query ? `?${query}` : ''}`);
}
