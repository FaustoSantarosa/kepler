// @file Server entry point: serves the game page (dist/), /version.json and the lobby WebSocket (/ws) on one port.
//
// Same program locally (npm run dev) and online (npm start). Port: $PORT if the host sets it, else config_SERVER_PORT.
import { createServer } from 'node:http';
import { WebSocketServer } from 'ws';
import { config_LOBBY_PATH, config_SERVER_PORT } from '../shared/config';
import { lobbyServer_handleConnection, lobbyServer_startHousekeeping } from './lobbyServer';
import { serverVersion_handle } from './serverVersion';
import { staticFiles_createHandler } from './staticFiles';

function main_start(): void {
  const port = Number(process.env.PORT) || config_SERVER_PORT;
  const serveFile = staticFiles_createHandler('dist');
  const httpServer = createServer((request, response) => {
    if (!serverVersion_handle(request, response)) serveFile(request, response);
  });
  const lobby = new WebSocketServer({ server: httpServer, path: config_LOBBY_PATH });
  lobby.on('connection', lobbyServer_handleConnection);
  lobbyServer_startHousekeeping();

  httpServer.listen(port, () => {
    console.log(`[server] game on http://localhost:${port}  (solo test: http://localhost:${port}/?solo)`);
  });
}

main_start();
