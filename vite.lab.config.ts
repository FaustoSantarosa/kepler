// Dev-only lab pages (decision 0009): `npm run lab` serves src/lab on port 5174. Never part of `npm run build`.
import { defineConfig } from 'vite';

export default defineConfig({
  root: 'src/lab',
  server: { port: 5174 },
});
