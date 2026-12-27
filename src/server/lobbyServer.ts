// @file Handles each WebSocket connection: crew requests, sending crew state to members, forwarding WebRTC signals.
//
// The server never runs the game. It only knows who is in which crew, who is host, and the phase.
// After any change it sends the whole crew (`room`) to every online member.
import type { WebSocket } from 'ws';
import { config_NICKNAME_MAX_LENGTH, config_OFFLINE_GRACE_MS } from '../shared/config';
import { protocol_decode, protocol_encode } from '../shared/protocol';
import type { ProtocolClientMessage, ProtocolEndReason, ProtocolServerMessage } from '../shared/protocol';
import type { LobbyRoomsRoom } from './lobbyRooms';
import {
  lobbyRooms_create,
  lobbyRooms_disconnect,
  lobbyRooms_endFlight,
  lobbyRooms_get,
  lobbyRooms_join,
  lobbyRooms_leave,
  lobbyRooms_makeHost,
  lobbyRooms_seatTokens,
  lobbyRooms_setCrew,
  lobbyRooms_setName,
  lobbyRooms_setParams,
  lobbyRooms_setSeed,
  lobbyRooms_sweep,
  lobbyRooms_takeOff,
  lobbyRooms_toProtocol,
} from './lobbyRooms';

interface LobbyServerConnection {
  socket: WebSocket;
  roomId: string | null;
  memberId: string | null;
}

/** memberId -> the connection currently speaking for that member. */
const connectionsByMember = new Map<string, LobbyServerConnection>();

export function lobbyServer_handleConnection(socket: WebSocket): void {
  const connection: LobbyServerConnection = { socket, roomId: null, memberId: null };
  socket.on('message', (raw) => lobbyServer_onMessage(connection, raw.toString()));
  socket.on('close', () => lobbyServer_detach(connection, 'disconnect'));
}

/** Periodically frees seats of members who did not come back, and forgets empty rooms. */
export function lobbyServer_startHousekeeping(): void {
  setInterval(() => {
    for (const room of lobbyRooms_sweep(Date.now())) lobbyServer_broadcastRoom(room);
  }, config_OFFLINE_GRACE_MS / 4);
}

function lobbyServer_onMessage(connection: LobbyServerConnection, raw: string): void {
  const message = protocol_decode<ProtocolClientMessage>(raw);
  if (!message) return;
  const room = connection.roomId ? lobbyRooms_get(connection.roomId) : undefined;
  const me = connection.memberId ?? '';

  switch (message.t) {
    case 'createRoom': {
      lobbyServer_detach(connection, 'leave');
      const name = lobbyServer_cleanName(message.name);
      if (!name) return lobbyServer_send(connection, { t: 'error', message: 'A nickname is needed to wait for a crew.' });
      const seats = Array.isArray(message.seats) ? message.seats.map(lobbyServer_cleanName).filter(Boolean) : [];
      const created = lobbyRooms_create(name, seats, Number(message.mySeat) || 0);
      lobbyServer_attach(connection, created.room, created.member.id, created.member.rejoinToken);
      break;
    }
    case 'setCrew':
      if (room && lobbyRooms_setCrew(room, me, message.crewName, message.difficulty, message.robotName)) lobbyServer_broadcastRoom(room);
      break;
    case 'setParams':
      if (room && lobbyRooms_setParams(room, me, message.params)) lobbyServer_broadcastRoom(room);
      break;
    case 'setSeed':
      if (room && lobbyRooms_setSeed(room, me, message.seed)) lobbyServer_broadcastRoom(room);
      break;
    case 'joinRoom': {
      lobbyServer_detach(connection, 'leave');
      const result = lobbyRooms_join(String(message.roomId), typeof message.rejoinToken === 'string' ? message.rejoinToken : null);
      if (!result.ok) return lobbyServer_send(connection, { t: 'joinFailed', reason: result.reason });
      lobbyServer_attach(connection, result.room, result.member.id, result.member.rejoinToken);
      break;
    }
    case 'setName': {
      const name = lobbyServer_cleanName(message.name);
      if (room && name && lobbyRooms_setName(room, me, name)) lobbyServer_broadcastRoom(room);
      break;
    }
    case 'leaveRoom':
      lobbyServer_detach(connection, 'leave');
      break;
    case 'makeHost':
      if (room && lobbyRooms_makeHost(room, me, String(message.memberId))) lobbyServer_broadcastRoom(room);
      break;
    case 'takeOff':
      if (room && lobbyRooms_takeOff(room, me, message.start)) lobbyServer_broadcastRoom(room);
      break;
    case 'endFlight':
      if (room && lobbyRooms_endFlight(room, me, Date.now())) {
        const reason: ProtocolEndReason = message.reason === 'gameOver' ? 'gameOver' : 'abort';
        lobbyServer_broadcast(room, { t: 'flightEnded', reason });
        lobbyServer_broadcastRoom(room);
      }
      break;
    case 'signal': {
      const target = connectionsByMember.get(String(message.to));
      if (room && target && target.roomId === room.id) lobbyServer_send(target, { t: 'signal', from: me, data: message.data });
      break;
    }
  }
}

function lobbyServer_attach(
  connection: LobbyServerConnection,
  room: LobbyRoomsRoom,
  memberId: string,
  rejoinToken: string,
): void {
  connection.roomId = room.id;
  connection.memberId = memberId;
  connectionsByMember.set(memberId, connection);
  lobbyServer_send(connection, { t: 'joined', you: memberId, rejoinToken, room: lobbyRooms_toProtocol(room) });
  lobbyServer_broadcastRoom(room);
}

/** Takes the connection out of its crew, either on purpose ('leave') or because it dropped ('disconnect'). */
function lobbyServer_detach(connection: LobbyServerConnection, how: 'leave' | 'disconnect'): void {
  const { roomId, memberId } = connection;
  connection.roomId = null;
  connection.memberId = null;
  if (!roomId || !memberId) return;
  if (connectionsByMember.get(memberId) === connection) connectionsByMember.delete(memberId);
  const room = lobbyRooms_get(roomId);
  if (!room) return;
  if (how === 'leave') lobbyRooms_leave(room, memberId, Date.now());
  else lobbyRooms_disconnect(room, memberId, Date.now());
  if (lobbyRooms_get(roomId)) lobbyServer_broadcastRoom(room);
}

function lobbyServer_broadcastRoom(room: LobbyRoomsRoom): void {
  const state = lobbyRooms_toProtocol(room);
  for (const member of room.members) {
    const connection = connectionsByMember.get(member.id);
    if (!connection || !member.online) continue;
    // The free seats' links are secrets: only the host hands them out.
    const seatTokens = member.id === room.hostId ? lobbyRooms_seatTokens(room) : undefined;
    lobbyServer_send(connection, { t: 'room', room: state, seatTokens });
  }
}

function lobbyServer_broadcast(room: LobbyRoomsRoom, message: ProtocolServerMessage): void {
  for (const member of room.members) {
    const connection = connectionsByMember.get(member.id);
    if (connection && member.online) lobbyServer_send(connection, message);
  }
}

function lobbyServer_send(connection: LobbyServerConnection, message: ProtocolServerMessage): void {
  if (connection.socket.readyState === connection.socket.OPEN) connection.socket.send(protocol_encode(message));
}

function lobbyServer_cleanName(value: unknown): string {
  return typeof value === 'string' ? value.trim().slice(0, config_NICKNAME_MAX_LENGTH) : '';
}
