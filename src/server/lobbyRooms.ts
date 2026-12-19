// @file Room registry: create, join, leave, list. Pure data; knows nothing about sockets.
import { config_MAX_PLAYERS_PER_ROOM, config_ROOM_CODE_LENGTH } from '../shared/config';
import type { ProtocolPlayerInfo, ProtocolRoomSummary } from '../shared/protocol';

export interface LobbyRoomsRoom {
  code: string;
  name: string;
  hostId: string;
  /** players[0] is always the host. */
  players: ProtocolPlayerInfo[];
}

export type LobbyRoomsJoinResult = { ok: true; room: LobbyRoomsRoom } | { ok: false; reason: string };

export interface LobbyRoomsLeaveResult {
  /** True when the host left: the room no longer exists. */
  closed: boolean;
  room: LobbyRoomsRoom;
}

/** No 0/O or 1/I, so codes are easy to read aloud. */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const roomsByCode = new Map<string, LobbyRoomsRoom>();

function lobbyRooms_newCode(): string {
  let code = '';
  do {
    code = '';
    for (let i = 0; i < config_ROOM_CODE_LENGTH; i++) {
      code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
  } while (roomsByCode.has(code));
  return code;
}

export function lobbyRooms_create(host: ProtocolPlayerInfo, name: string): LobbyRoomsRoom {
  const room: LobbyRoomsRoom = { code: lobbyRooms_newCode(), name, hostId: host.id, players: [host] };
  roomsByCode.set(room.code, room);
  return room;
}

export function lobbyRooms_join(code: string, player: ProtocolPlayerInfo): LobbyRoomsJoinResult {
  const room = roomsByCode.get(code);
  if (!room) return { ok: false, reason: `No room with code ${code}.` };
  if (room.players.length >= config_MAX_PLAYERS_PER_ROOM) return { ok: false, reason: 'That room is full.' };
  room.players.push(player);
  return { ok: true, room };
}

/** Removes a player. If the host leaves, the whole room is deleted (see docs/decisions/0001). */
export function lobbyRooms_leave(code: string, playerId: string): LobbyRoomsLeaveResult | null {
  const room = roomsByCode.get(code);
  if (!room) return null;
  room.players = room.players.filter((p) => p.id !== playerId);
  const closed = room.hostId === playerId || room.players.length === 0;
  if (closed) roomsByCode.delete(code);
  return { closed, room };
}

export function lobbyRooms_list(): ProtocolRoomSummary[] {
  return [...roomsByCode.values()].map((room) => ({
    code: room.code,
    name: room.name,
    playerCount: room.players.length,
    maxPlayers: config_MAX_PLAYERS_PER_ROOM,
  }));
}
