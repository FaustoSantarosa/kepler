// @file Time machine glue: downloads a save file, the end-of-game mail, and the saved game waiting to take off.
//
// Save: anyone, any time in flight (pause menu), from this browser's own copy of the state.
// Load (start screen): one seat -> solo at once; more seats -> a crew room with those named seats (appSession).
import { config_DEVELOPER_EMAIL } from '../../shared/config';
import type { GameSaveFile } from '../game/gameSave';
import { gameSave_minutes, gameSave_write } from '../game/gameSave';
import type { GameState } from '../game/gameState';

export interface AppSaveLoaded {
  file: GameSaveFile;
  state: GameState;
}

/** The loaded game this browser will host at take-off, or null. */
let pending: AppSaveLoaded | null = null;
/** Seat links of the crew this browser created from a save: memberId -> token. */
let seatTokens = new Map<string, string>();

export function appSave_setPending(loaded: AppSaveLoaded | null): void {
  pending = loaded;
  if (!loaded) seatTokens = new Map();
}

/** Takes the pending loaded game (once). */
export function appSave_takePending(): AppSaveLoaded | null {
  const loaded = pending;
  pending = null;
  return loaded;
}

export function appSave_hasPending(): boolean {
  return pending !== null;
}

export function appSave_pendingFile(): GameSaveFile | null {
  return pending?.file ?? null;
}

export function appSave_setSeatTokens(list: { memberId: string; token: string }[]): void {
  seatTokens = new Map(list.map((s) => [s.memberId, s.token]));
}

export function appSave_seatToken(memberId: string): string | null {
  return seatTokens.get(memberId) ?? null;
}

/** The seat to take when loading: the one with my nickname, else the first. */
export function appSave_mySeat(file: GameSaveFile, nickname: string): number {
  const index = file.seats.findIndex((name) => name.toLowerCase() === nickname.toLowerCase());
  return Math.max(0, index);
}

/** Downloads the state as a save file. */
export function appSave_download(state: GameState): void {
  const file = gameSave_write(state);
  const crew = (state.crewName || 'crew').replace(/[^\w-]+/g, '_');
  const blob = new Blob([JSON.stringify(file)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `kepler-${crew}-${file.minutes}min${file.gameOver ? '-final' : ''}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** End of the game: downloads the final save and opens a mail with the score, to attach it and send. */
export function appSave_mail(state: GameState): void {
  appSave_download(state);
  const minutes = gameSave_minutes(state);
  const crew = state.crewName || 'Unnamed crew';
  const players = [...state.players.values()].map((p) => p.name).join(', ');
  const subject = `Kepler: ${crew} - ${minutes}`;
  const body = [
    `Crew: ${crew}`,
    `Minutes: ${minutes}`,
    `Difficulty: ${state.header.difficulty}`,
    `Players: ${players}`,
    '',
    'The final save file was just downloaded: please attach it.',
  ].join('\n');
  location.href = `mailto:${config_DEVELOPER_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
