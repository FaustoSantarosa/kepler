// @file What this browser remembers between visits (localStorage/sessionStorage): nickname, crew rejoin tokens, key bindings, invert pitch.
//
// Storage can be blocked (private mode, settings); every function then quietly does nothing.

const NICKNAME_KEY = 'kepler.nickname';
const REJOIN_PREFIX = 'kepler.rejoin.';

export function localMemory_getNickname(): string {
  return localMemory_read(NICKNAME_KEY) ?? '';
}

export function localMemory_setNickname(name: string): void {
  localMemory_write(NICKNAME_KEY, name);
}

/**
 * The secret that lets this browser take back its seat in a crew after a disconnect.
 * The tab's own copy (sessionStorage) wins, so two tabs of one browser testing together each keep their seat
 * on refresh; the browser-wide copy (localStorage) covers reopening the link after closing the tab.
 */
export function localMemory_getRejoinToken(roomId: string): string | null {
  return localMemory_read(REJOIN_PREFIX + roomId, 'tab') ?? localMemory_read(REJOIN_PREFIX + roomId);
}

export function localMemory_setRejoinToken(roomId: string, token: string): void {
  localMemory_write(REJOIN_PREFIX + roomId, token, 'tab');
  localMemory_write(REJOIN_PREFIX + roomId, token);
}

const BINDINGS_KEY = 'kepler.bindings';

/** This player's key bindings (JSON), or null for the defaults. */
export function localMemory_getBindings(): Record<string, string[]> | null {
  try {
    const raw = localMemory_read(BINDINGS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string[]>) : null;
  } catch {
    return null;
  }
}

export function localMemory_setBindings(bindings: Record<string, string[]> | null): void {
  localMemory_write(BINDINGS_KEY, bindings ? JSON.stringify(bindings) : '');
}

const INVERT_PITCH_KEY = 'kepler.invertPitch';

/** Flying the ship with the pitch keys swapped (W nose up). */
export function localMemory_getInvertPitch(): boolean {
  return localMemory_read(INVERT_PITCH_KEY) === '1';
}

export function localMemory_setInvertPitch(on: boolean): void {
  localMemory_write(INVERT_PITCH_KEY, on ? '1' : '');
}

function localMemory_read(key: string, scope: 'tab' | 'browser' = 'browser'): string | null {
  try {
    return (scope === 'tab' ? sessionStorage : localStorage).getItem(key);
  } catch {
    return null;
  }
}

function localMemory_write(key: string, value: string, scope: 'tab' | 'browser' = 'browser'): void {
  try {
    (scope === 'tab' ? sessionStorage : localStorage).setItem(key, value);
  } catch {
    // storage unavailable: the game still works, it just won't remember
  }
}
