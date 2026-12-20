// @file Crew rooms as pure data: members, host, phase, joining, leaving, rejoining. Knows nothing about sockets or time.
//
// Rules (see dev/docs/decisions/0004-crews-and-host-handover.md):
// - Leaving on purpose in the waiting room removes you. Leaving or disconnecting in flight keeps your seat (idle character).
// - Disconnecting in the waiting room keeps your seat for config_OFFLINE_GRACE_MS so a page refresh rejoins you.
// - If the host is not online, the earliest online member becomes host. A returning host is not host again.
// - Nobody new can join while flying; known members can always rejoin with their token.
// - A loaded game (time machine) has pre-made named seats; each seat's token is its link. Only seats can join.
import { randomUUID } from 'node:crypto';
import { config_CREW_NAME_MAX_LENGTH, config_MAX_PLAYERS_PER_ROOM, config_OFFLINE_GRACE_MS, config_ROOM_ID_LENGTH } from '../shared/config';
import type { ProtocolPhase, ProtocolRoomState } from '../shared/protocol';

export interface LobbyRoomsMember {
  id: string;
  /** Secret given only to this member, used to rejoin after a disconnect. */
  rejoinToken: string;
  name: string | null;
  online: boolean;
  /** When the member went offline (ms), or null while online. */
  offlineSince: number | null;
  /** A saved game's seat nobody has taken yet: never expires on its own. */
  reserved: boolean;
}

export interface LobbyRoomsRoom {
  id: string;
  phase: ProtocolPhase;
  hostId: string;
  members: LobbyRoomsMember[];
  crewName: string;
  difficulty: number;
  loaded: boolean;
}

export type LobbyRoomsJoinResult = { ok: true; room: LobbyRoomsRoom; member: LobbyRoomsMember } | { ok: false; reason: string };

const ID_ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789';
const roomsById = new Map<string, LobbyRoomsRoom>();

/** A new crew. With seats (a loaded game) every seat is made now, named; the creator takes seat mySeat. */
export function lobbyRooms_create(hostName: string, seats: string[] = [], mySeat = 0): { room: LobbyRoomsRoom; member: LobbyRoomsMember } {
  const loaded = seats.length > 0;
  const members = loaded ? seats.slice(0, config_MAX_PLAYERS_PER_ROOM).map((name) => lobbyRooms_newMember(name)) : [lobbyRooms_newMember(hostName)];
  const index = loaded ? Math.min(Math.max(0, Math.floor(mySeat) || 0), members.length - 1) : 0;
  for (let i = 0; i < members.length; i++) {
    if (i === index) continue;
    members[i].online = false;
    members[i].reserved = true;
  }
  const member = members[index];
  const room: LobbyRoomsRoom = { id: lobbyRooms_newRoomId(), phase: 'waiting', hostId: member.id, members, crewName: '', difficulty: 1, loaded };
  roomsById.set(room.id, room);
  return { room, member };
}

/** The host names the crew and picks the difficulty (waiting room only). */
export function lobbyRooms_setCrew(room: LobbyRoomsRoom, byId: string, crewName: unknown, difficulty: unknown): boolean {
  if (room.hostId !== byId || room.phase !== 'waiting') return false;
  room.crewName = typeof crewName === 'string' ? crewName.trim().slice(0, config_CREW_NAME_MAX_LENGTH) : '';
  const level = Math.floor(Number(difficulty));
  room.difficulty = Number.isFinite(level) ? Math.min(9, Math.max(1, level)) : 1;
  return true;
}

export function lobbyRooms_get(roomId: string): LobbyRoomsRoom | undefined {
  return roomsById.get(roomId);
}

export function lobbyRooms_join(roomId: string, rejoinToken: string | null): LobbyRoomsJoinResult {
  const room = roomsById.get(roomId);
  if (!room) return { ok: false, reason: 'This crew no longer exists.' };

  const returning = room.members.find((m) => !m.online && rejoinToken !== null && m.rejoinToken === rejoinToken);
  if (returning) {
    returning.online = true;
    returning.offlineSince = null;
    returning.reserved = false;
    lobbyRooms_fixHost(room);
    return { ok: true, room, member: returning };
  }
  if (room.phase === 'flying') return { ok: false, reason: 'This crew already took off.' };
  if (room.loaded) return { ok: false, reason: 'This crew is a saved game: use your own seat link.' };
  if (room.members.length >= config_MAX_PLAYERS_PER_ROOM) return { ok: false, reason: 'This crew is full.' };

  const member = lobbyRooms_newMember(null);
  room.members.push(member);
  return { ok: true, room, member };
}

/** Sets a nickname once. Returns false if it was already set. */
export function lobbyRooms_setName(room: LobbyRoomsRoom, memberId: string, name: string): boolean {
  const member = room.members.find((m) => m.id === memberId);
  if (!member || member.name !== null) return false;
  member.name = name;
  return true;
}

/** The member clicked "leave". */
export function lobbyRooms_leave(room: LobbyRoomsRoom, memberId: string, now: number): void {
  if (room.phase === 'waiting') lobbyRooms_remove(room, memberId);
  else lobbyRooms_disconnect(room, memberId, now);
}

/** The member's connection dropped. */
export function lobbyRooms_disconnect(room: LobbyRoomsRoom, memberId: string, now: number): void {
  const member = room.members.find((m) => m.id === memberId);
  if (!member) return;
  if (member.name === null && room.phase === 'waiting') {
    lobbyRooms_remove(room, memberId); // never confirmed a name: nothing worth keeping
    return;
  }
  member.online = false;
  member.offlineSince = now;
  lobbyRooms_fixHost(room);
}

export function lobbyRooms_makeHost(room: LobbyRoomsRoom, byId: string, targetId: string): boolean {
  const target = room.members.find((m) => m.id === targetId);
  if (room.hostId !== byId || room.phase !== 'waiting' || !target?.online || target.name === null) return false;
  room.hostId = targetId;
  return true;
}

export function lobbyRooms_takeOff(room: LobbyRoomsRoom, byId: string): boolean {
  if (room.hostId !== byId || room.phase !== 'waiting') return false;
  if (room.members.some((m) => m.name === null)) return false;
  room.phase = 'flying';
  return true;
}

export function lobbyRooms_endFlight(room: LobbyRoomsRoom, byId: string, now: number): boolean {
  if (room.hostId !== byId || room.phase !== 'flying') return false;
  room.phase = 'waiting';
  for (const member of room.members) if (!member.online) member.offlineSince = now; // grace starts now
  return true;
}

/** Drops offline waiting-room members whose grace ran out, and rooms nobody came back to. Returns changed rooms. */
export function lobbyRooms_sweep(now: number): LobbyRoomsRoom[] {
  const changed: LobbyRoomsRoom[] = [];
  for (const room of [...roomsById.values()]) {
    if (room.members.every((m) => m.reserved || lobbyRooms_isExpired(m, now))) {
      roomsById.delete(room.id);
      continue;
    }
    if (room.phase === 'waiting' && room.members.some((m) => lobbyRooms_isExpired(m, now))) {
      room.members = room.members.filter((m) => !lobbyRooms_isExpired(m, now));
      lobbyRooms_fixHost(room);
      changed.push(room);
    }
  }
  return changed;
}

export function lobbyRooms_toProtocol(room: LobbyRoomsRoom): ProtocolRoomState {
  return {
    roomId: room.id,
    phase: room.phase,
    hostId: room.hostId,
    members: room.members.map((m) => ({ id: m.id, name: m.name, online: m.online })),
    crewName: room.crewName,
    difficulty: room.difficulty,
    loaded: room.loaded,
  };
}

function lobbyRooms_isExpired(member: LobbyRoomsMember, now: number): boolean {
  return !member.online && !member.reserved && member.offlineSince !== null && now - member.offlineSince > config_OFFLINE_GRACE_MS;
}

function lobbyRooms_remove(room: LobbyRoomsRoom, memberId: string): void {
  room.members = room.members.filter((m) => m.id !== memberId);
  if (room.members.length === 0) roomsById.delete(room.id);
  else lobbyRooms_fixHost(room);
}

/** If the host is offline or gone, the earliest online member becomes host. */
function lobbyRooms_fixHost(room: LobbyRoomsRoom): void {
  const host = room.members.find((m) => m.id === room.hostId);
  if (host?.online) return;
  const next = room.members.find((m) => m.online);
  if (next) room.hostId = next.id;
}

function lobbyRooms_newMember(name: string | null): LobbyRoomsMember {
  return { id: randomUUID().slice(0, 8), rejoinToken: randomUUID(), name, online: true, offlineSince: null, reserved: false };
}

function lobbyRooms_newRoomId(): string {
  let id = '';
  do {
    id = '';
    for (let i = 0; i < config_ROOM_ID_LENGTH; i++) id += ID_ALPHABET[Math.floor(Math.random() * ID_ALPHABET.length)];
  } while (roomsById.has(id));
  return id;
}
