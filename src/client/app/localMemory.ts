// @file What this browser remembers between visits (localStorage/sessionStorage): nickname, crew rejoin tokens, the crew's loaded game, key bindings, invert pitch, graphics quality, volumes.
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

const SAVE_PREFIX = 'kepler.save.';

/** The loaded game of the crew this tab is in (only this tab, until it closes): it survives a refresh. */
export function localMemory_getSave(roomId: string): string | null {
  return localMemory_read(SAVE_PREFIX + roomId, 'tab');
}

/** One crew at a time: older ones are dropped, saves are big. */
export function localMemory_setSave(roomId: string, text: string): void {
  try {
    for (const key of Object.keys(sessionStorage)) if (key.startsWith(SAVE_PREFIX) && key !== SAVE_PREFIX + roomId) sessionStorage.removeItem(key);
  } catch {
    // storage unavailable
  }
  localMemory_write(SAVE_PREFIX + roomId, text, 'tab');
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

const QUALITY_KEY = 'kepler.quality';
const ROUGH_KEY = 'kepler.qualityRough';

/** Graphics quality chosen in the waiting room or the pause menu ('' = never). */
export function localMemory_getQuality(): string {
  return localMemory_read(QUALITY_KEY) ?? '';
}

export function localMemory_setQuality(quality: string): void {
  localMemory_write(QUALITY_KEY, quality);
}

/** Auto quality: may the canvas be antialiased here? (No once this computer was slow with everything else off.) */
export function localMemory_getSmooth(): boolean {
  return localMemory_read(ROUGH_KEY) !== '1';
}

export function localMemory_setSmooth(smooth: boolean): void {
  localMemory_write(ROUGH_KEY, smooth ? '' : '1');
}

const VOLUMES_KEY = 'kepler.volumes';

/** The volumes chosen in the pause menu (0–100 by name), or {} when never. */
export function localMemory_getVolumes(): Record<string, number> {
  try {
    const read = JSON.parse(localMemory_read(VOLUMES_KEY) || '{}') as Record<string, unknown>;
    return Object.fromEntries(Object.entries(read).filter((e): e is [string, number] => typeof e[1] === 'number' && e[1] >= 0 && e[1] <= 100));
  } catch {
    return {};
  }
}

export function localMemory_setVolumes(volumes: Record<string, number>): void {
  localMemory_write(VOLUMES_KEY, JSON.stringify(volumes));
}

const LOG_KEY = 'kepler.log';

/** The ?log flights not downloaded yet (JSON), or null. */
export function localMemory_getLog(): string | null {
  return localMemory_read(LOG_KEY);
}

/** False when it does not fit ('' = forget). */
export function localMemory_setLog(text: string): boolean {
  try {
    if (text) localStorage.setItem(LOG_KEY, text);
    else localStorage.removeItem(LOG_KEY);
    return true;
  } catch {
    return false;
  }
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
