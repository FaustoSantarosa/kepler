// Vite serves and builds the browser client. The client's root is src/client (where index.html lives).
// In development it forwards the lobby WebSocket (/ws) to the lobby server, so the browser always
// connects to the same address the page came from, exactly like in production.
import { defineConfig } from 'vite';
import { config_LOBBY_PATH, config_SERVER_PORT } from './src/shared/config';

export default defineConfig({
  root: 'src/client',
  server: {
    port: 5173,
    proxy: { [config_LOBBY_PATH]: { target: `ws://localhost:${config_SERVER_PORT}`, ws: true } },
  },
  build: { outDir: '../../dist', emptyOutDir: true },
});
