// @file WebSocket connection to the lobby server: connect on demand, send typed messages, subscribe to typed messages.
//
// Solo flight never calls lobbySocket_connect: it needs no server at all.
import { config_LOBBY_PATH } from '../../shared/config';
import { protocol_decode, protocol_encode } from '../../shared/protocol';
import type { ProtocolClientMessage, ProtocolServerMessage } from '../../shared/protocol';

export type LobbySocketHandler = (message: ProtocolServerMessage) => void;

let socket: WebSocket | null = null;
let connecting: Promise<void> | null = null;
const handlers = new Set<LobbySocketHandler>();

/** Connects if not connected yet. Resolves once open; rejects if the server cannot be reached. */
export function lobbySocket_connect(): Promise<void> {
  if (socket?.readyState === WebSocket.OPEN) return Promise.resolve();
  if (connecting) return connecting;

  const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
  // Same address the page came from: the one server hosts both page and lobby.
  const url = `${scheme}://${location.host}${config_LOBBY_PATH}`;
  connecting = new Promise<void>((resolve, reject) => {
    const ws = new WebSocket(url);
    ws.onopen = () => resolve();
    ws.onerror = () => reject(new Error('Cannot reach the game server.'));
    ws.onclose = () => {
      socket = null;
      lobbySocket_dispatch({ t: 'error', message: 'Lost connection to the game server.' });
    };
    ws.onmessage = (event) => {
      const message = protocol_decode<ProtocolServerMessage>(String(event.data));
      if (message) lobbySocket_dispatch(message);
    };
    socket = ws;
  }).finally(() => {
    connecting = null;
  });
  return connecting;
}

export function lobbySocket_send(message: ProtocolClientMessage): void {
  if (socket?.readyState === WebSocket.OPEN) socket.send(protocol_encode(message));
}

/** Returns a function that unsubscribes. */
export function lobbySocket_subscribe(handler: LobbySocketHandler): () => void {
  handlers.add(handler);
  return () => handlers.delete(handler);
}

function lobbySocket_dispatch(message: ProtocolServerMessage): void {
  for (const handler of handlers) handler(message);
}
