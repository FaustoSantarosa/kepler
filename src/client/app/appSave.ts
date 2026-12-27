// @file Time machine glue: downloads a save file, the end-of-game mail, and the crew's loaded game, which every member's browser keeps.
//
// Save: anyone, any time in flight (pause menu), from this browser's own copy of the state.
// Load (start screen): one seat -> solo at once; more seats -> a crew room with those named seats (appSession).
// The loaded save is sent to every member as soon as they are linked (either way: whoever has it), and each tab
// remembers it across a refresh. So whoever is host can take off with it. It is kept after take-off: the crew's next
// take-off, or a host that lost the flight, starts from the same save.
import { config_DEVELOPER_EMAIL } from '../../shared/config';
import { peerProtocol_encode, peerProtocol_savePiece } from '../../shared/peerProtocol';
import type { ProtocolRoomState, ProtocolSeatToken } from '../../shared/protocol';
import type { GameSaveFile } from '../game/gameSave';
import { gameSave_assignSeats, gameSave_minutes, gameSave_open, gameSave_read, gameSave_write } from '../game/gameSave';
import type { GameState } from '../game/gameState';
import { peerLink_send } from '../net/peerLink';
import { localMemory_getSave, localMemory_setSave } from './localMemory';

interface AppSaveLoaded {
  text: string;
  file: GameSaveFile;
  seed: number;
}

/** The crew's loaded game, or null (none, or not received yet). */
let loaded: AppSaveLoaded | null = null;
/** Links of the saved game's free seats (only the host gets them): memberId -> token. */
let seatTokens = new Map<string, string>();

/** Characters of save file per message, and the pieces received so far from each member. */
const PIECE = 50_000;
const received = new Map<string, string>();

/** Keeps a save file's text as the crew's loaded game. False if it is not a save. */
export function appSave_setLoaded(text: string): boolean {
  const opened = gameSave_open(text);
  if (opened) loaded = { text, file: opened.file, seed: opened.keyframe.header.seed };
  return opened !== null;
}

/** Out of the crew: forgets its loaded game. */
export function appSave_forget(): void {
  loaded = null;
  seatTokens = new Map();
  received.clear();
}

/** Just joined a crew: a saved game's save is remembered in this tab, or taken back from there after a refresh. */
export function appSave_enterCrew(crew: ProtocolRoomState): void {
  if (!crew.loaded) return appSave_forget();
  if (loaded) return localMemory_setSave(crew.roomId, loaded.text);
  const kept = localMemory_getSave(crew.roomId);
  if (kept) appSave_setLoaded(kept);
}

export function appSave_loadedFile(): GameSaveFile | null {
  return loaded?.file ?? null;
}

export function appSave_loadedSeed(): number | null {
  return loaded?.seed ?? null;
}

/** This crew flies a saved game this browser does not have (yet): it must not take off, or it would make another world. */
export function appSave_isMissing(crew: ProtocolRoomState): boolean {
  return crew.loaded && !loaded;
}

/** The loaded game as a new state, its seats given to their members, also those offline for now (free seats' astronauts are removed). */
export function appSave_stateFor(crew: ProtocolRoomState): GameState | undefined {
  const state = loaded ? gameSave_read(loaded.text)?.state : undefined;
  if (state) gameSave_assignSeats(state, crew.members.map((m) => (m.free ? null : m.id)));
  return state;
}

/** Linked to a member of this crew: give them the save, if there is one here. */
export function appSave_onPeerOpen(peerId: string): void {
  received.delete(peerId);
  if (!loaded) return;
  for (let at = 0, left = Math.ceil(loaded.text.length / PIECE) - 1; left >= 0; at += PIECE, left--) {
    peerLink_send(peerId, peerProtocol_encode({ t: 'save', left, text: loaded.text.slice(at, at + PIECE) }), true);
  }
}

/** Takes a save sent by a member. 'other' = the message is not a save, 'new' = this browser did not have it. */
export function appSave_onPeerMessage(crew: ProtocolRoomState | null, peerId: string, data: Uint8Array): 'other' | 'known' | 'new' {
  const piece = peerProtocol_savePiece(data);
  if (!piece) return 'other';
  const text = (received.get(peerId) ?? '') + piece.text;
  received.set(peerId, text);
  if (piece.left > 0) return 'known';
  received.delete(peerId);
  if (!crew?.loaded || loaded || !appSave_setLoaded(text)) return 'known';
  localMemory_setSave(crew.roomId, text);
  return 'new';
}

export function appSave_setSeatTokens(list: ProtocolSeatToken[]): void {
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
  appSave_downloadText(`kepler-${crew}-${file.minutes}min${file.gameOver ? '-final' : ''}.json`, JSON.stringify(file));
}

/** Hands the player a file. */
export function appSave_downloadText(name: string, text: string): void {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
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
