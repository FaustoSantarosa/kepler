// Vite serves and builds the browser client. The client's root is src/client (where index.html lives).
import { defineConfig } from 'vite';

export default defineConfig({
  root: 'src/client',
  server: { port: 5173 },
  build: { outDir: '../../dist', emptyOutDir: true },
});
