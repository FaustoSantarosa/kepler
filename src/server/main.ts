// @file Server entry point: starts the lobby WebSocket (at /ws) and, in production, also serves the game page.
//
//   npm run dev  -> lobby only, on config_SERVER_PORT. Vite serves the page and forwards /ws here.
//   npm start    -> (--production) page + lobby on one port: $PORT if the host sets it, else config_SERVER_PORT.
import { createServer } from 'node:http';
import { WebSocketServer } from 'ws';
import { config_LOBBY_PATH, config_SERVER_PORT } from '../shared/config';
import { lobbyServer_handleConnection } from './lobbyServer';
import { staticFiles_createHandler } from './staticFiles';

function main_start(): void {
  const production = process.argv.includes('--production');
  const port = production ? Number(process.env.PORT) || config_SERVER_PORT : config_SERVER_PORT;

  const httpServer = production
    ? createServer(staticFiles_createHandler('dist'))
    : createServer((_request, response) => response.writeHead(404).end('Lobby only. Open the Vite page (port 5173).'));
  const lobby = new WebSocketServer({ server: httpServer, path: config_LOBBY_PATH });
  lobby.on('connection', lobbyServer_handleConnection);

  httpServer.listen(port, () => {
    console.log(`[server] ${production ? 'game + lobby' : 'lobby'} on http://localhost:${port} (WebSocket at ${config_LOBBY_PATH})`);
  });
}

main_start();
