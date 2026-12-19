// @file WebSocket connection to the lobby server: connect, send typed messages, subscribe to typed messages.
import { config_LOBBY_PATH } from '../../shared/config';
import { protocol_decode, protocol_encode } from '../../shared/protocol';
import type { ProtocolClientMessage, ProtocolServerMessage } from '../../shared/protocol';

export type LobbySocketHandler = (message: ProtocolServerMessage) => void;

let socket: WebSocket | null = null;
const handlers = new Set<LobbySocketHandler>();

/** Resolves once connected; rejects if the server cannot be reached. */
export function lobbySocket_connect(): Promise<void> {
  const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
  // Same address the page came from. In development, Vite forwards this path to the lobby server.
  const url = `${scheme}://${location.host}${config_LOBBY_PATH}`;
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    ws.onopen = () => resolve();
    ws.onerror = () => reject(new Error(`Cannot reach the lobby server at ${url}. Is it running?`));
    ws.onclose = () => lobbySocket_dispatch({ t: 'error', message: 'Lost connection to the lobby server.' });
    ws.onmessage = (event) => {
      const message = protocol_decode<ProtocolServerMessage>(String(event.data));
      if (message) lobbySocket_dispatch(message);
    };
    socket = ws;
  });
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
