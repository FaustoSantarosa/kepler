// @file Server entry point: starts the WebSocket lobby on the configured port.
import { WebSocketServer } from 'ws';
import { config_SERVER_PORT } from '../shared/config';
import { lobbyServer_handleConnection } from './lobbyServer';

function main_start(): void {
  const port = config_SERVER_PORT; // the client reads the same constant, so it is the single source of truth
  const server = new WebSocketServer({ port });
  server.on('connection', lobbyServer_handleConnection);
  console.log(`[server] lobby listening on ws://localhost:${port}`);
}

main_start();
