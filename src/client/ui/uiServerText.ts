// @file The game server's fixed English messages in the player's language (the server does not know it).
import type { UiTextId } from './uiText';
import { uiText_t } from './uiText';

const KEYS: Record<string, UiTextId> = {
  'This crew no longer exists.': 'crewGone',
  'This crew already took off.': 'crewFlying',
  'This crew is a saved game: use your own seat link.': 'crewSaved',
  'This crew is full.': 'crewFull',
  'A nickname is needed to wait for a crew.': 'nicknameNeeded',
  'Cannot reach the game server.': 'noServer',
  'Lost connection to the game server.': 'lostServer',
};

/** A message from the server or the connection, translated when known. */
export function uiServerText_of(message: string): string {
  const key = KEYS[message];
  return key ? uiText_t(key) : message;
}
