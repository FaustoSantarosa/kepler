// Vite only builds the browser client into dist/. The Node server then serves dist/ and the lobby,
// both locally and online, so the local game is the same build as the deployed one.
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

/** The game's version (package.json; bumped before every push), shown under the flight time (top right) on every screen. */
const version = (JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8')) as { version: string }).version;

export default defineConfig({
  root: 'src/client',
  define: { __APP_VERSION__: JSON.stringify(version) },
  build: { outDir: '../../dist', emptyOutDir: true, chunkSizeWarningLimit: 1000 },
});
