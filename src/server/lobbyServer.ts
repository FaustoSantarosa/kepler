// @file Handles each WebSocket client: lobby requests, room membership, and forwarding WebRTC signals.
//
// The server never runs the game. Once players in a room are connected peer-to-peer,
// the only traffic left here is join/leave and the occasional room list.
import type { WebSocket } from 'ws';
import { randomUUID } from 'node:crypto';
import { config_NICKNAME_MAX_LENGTH, config_ROOM_NAME_MAX_LENGTH } from '../shared/config';
import { protocol_decode, protocol_encode } from '../shared/protocol';
import type { ProtocolClientMessage, ProtocolServerMessage } from '../shared/protocol';
import { lobbyRooms_create, lobbyRooms_join, lobbyRooms_leave, lobbyRooms_list } from './lobbyRooms';

interface LobbyServerClient {
  id: string;
  /** Empty until the client says hello. */
  name: string;
  socket: WebSocket;
  roomCode: string | null;
}

const clientsById = new Map<string, LobbyServerClient>();

export function lobbyServer_handleConnection(socket: WebSocket): void {
  const client: LobbyServerClient = { id: randomUUID().slice(0, 8), name: '', socket, roomCode: null };
  clientsById.set(client.id, client);
  lobbyServer_send(client, { t: 'welcome', playerId: client.id });

  socket.on('message', (raw) => lobbyServer_onMessage(client, raw.toString()));
  socket.on('close', () => {
    lobbyServer_leaveRoom(client);
    clientsById.delete(client.id);
  });
}

function lobbyServer_onMessage(client: LobbyServerClient, raw: string): void {
  const message = protocol_decode<ProtocolClientMessage>(raw);
  if (!message) return;

  if (message.t !== 'hello' && !client.name) {
    lobbyServer_send(client, { t: 'error', message: 'Say hello (pick a nickname) first.' });
    return;
  }

  switch (message.t) {
    case 'hello':
      client.name = lobbyServer_cleanText(message.name, config_NICKNAME_MAX_LENGTH) || 'Player';
      lobbyServer_send(client, { t: 'roomList', rooms: lobbyRooms_list() });
      break;
    case 'createRoom':
      lobbyServer_createRoom(client, lobbyServer_cleanText(message.roomName, config_ROOM_NAME_MAX_LENGTH));
      break;
    case 'joinRoom':
      lobbyServer_joinRoom(client, lobbyServer_cleanText(message.code, 8).toUpperCase());
      break;
    case 'leaveRoom':
      lobbyServer_leaveRoom(client);
      lobbyServer_send(client, { t: 'roomList', rooms: lobbyRooms_list() });
      break;
    case 'signal':
      lobbyServer_forwardSignal(client, message.to, message.data);
      break;
  }
}

function lobbyServer_createRoom(client: LobbyServerClient, roomName: string): void {
  lobbyServer_leaveRoom(client);
  const me = { id: client.id, name: client.name };
  const room = lobbyRooms_create(me, roomName || `${client.name}'s planet`);
  client.roomCode = room.code;
  lobbyServer_send(client, { t: 'roomJoined', code: room.code, roomName: room.name, hostId: room.hostId, players: room.players });
  lobbyServer_broadcastRoomList();
}

function lobbyServer_joinRoom(client: LobbyServerClient, code: string): void {
  if (client.roomCode === code) return;
  lobbyServer_leaveRoom(client);
  const me = { id: client.id, name: client.name };
  const result = lobbyRooms_join(code, me);
  if (!result.ok) {
    lobbyServer_send(client, { t: 'error', message: result.reason });
    return;
  }
  const room = result.room;
  client.roomCode = room.code;
  lobbyServer_send(client, { t: 'roomJoined', code: room.code, roomName: room.name, hostId: room.hostId, players: room.players });
  // Only the host needs to know: it opens the WebRTC connection to the newcomer.
  lobbyServer_sendTo(room.hostId, { t: 'peerJoined', player: me });
  lobbyServer_broadcastRoomList();
}

function lobbyServer_leaveRoom(client: LobbyServerClient): void {
  if (!client.roomCode) return;
  const result = lobbyRooms_leave(client.roomCode, client.id);
  client.roomCode = null;
  if (!result) return;

  if (result.closed) {
    for (const player of result.room.players) {
      const other = clientsById.get(player.id);
      if (!other) continue;
      other.roomCode = null;
      lobbyServer_send(other, { t: 'roomClosed', reason: 'The host left, so the room closed.' });
    }
  } else {
    lobbyServer_sendTo(result.room.hostId, { t: 'peerLeft', playerId: client.id });
  }
  lobbyServer_broadcastRoomList();
}

/** Passes a WebRTC handshake piece to another player in the same room, unread. */
function lobbyServer_forwardSignal(client: LobbyServerClient, to: string, data: unknown): void {
  const target = clientsById.get(to);
  if (!target || !client.roomCode || target.roomCode !== client.roomCode) return;
  lobbyServer_send(target, { t: 'signal', from: client.id, data: data as never });
}

/** Sends the room list to everyone who is in the lobby (named, not in a room). */
function lobbyServer_broadcastRoomList(): void {
  const message: ProtocolServerMessage = { t: 'roomList', rooms: lobbyRooms_list() };
  for (const client of clientsById.values()) {
    if (client.name && !client.roomCode) lobbyServer_send(client, message);
  }
}

function lobbyServer_sendTo(playerId: string, message: ProtocolServerMessage): void {
  const client = clientsById.get(playerId);
  if (client) lobbyServer_send(client, message);
}

function lobbyServer_send(client: LobbyServerClient, message: ProtocolServerMessage): void {
  if (client.socket.readyState === client.socket.OPEN) client.socket.send(protocol_encode(message));
}

function lobbyServer_cleanText(value: unknown, maxLength: number): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}
