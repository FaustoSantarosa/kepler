// Vite only builds the browser client into dist/. The Node server then serves dist/ and the lobby,
// both locally and online, so the local game is the same build as the deployed one.
import { defineConfig } from 'vite';

export default defineConfig({
  root: 'src/client',
  build: { outDir: '../../dist', emptyOutDir: true, chunkSizeWarningLimit: 1000 },
});
