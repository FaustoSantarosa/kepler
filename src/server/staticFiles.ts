// @file Serves the built game page (the dist/ folder) over HTTP, so one server can host both page and lobby.
import { createReadStream, existsSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.m4a': 'audio/mp4',
};

/** Returns an HTTP handler serving files from `folder`. Unknown paths get index.html. */
export function staticFiles_createHandler(folder: string): (request: IncomingMessage, response: ServerResponse) => void {
  const root = resolve(folder);
  return (request, response) => {
    if (!existsSync(join(root, 'index.html'))) {
      // Happens for a few seconds after `npm run dev` starts, while the first build runs.
      response.writeHead(503, { 'Content-Type': 'text/plain' }).end('The game is still building. Refresh in a moment.');
      return;
    }
    let urlPath: string;
    try {
      urlPath = decodeURIComponent(new URL(request.url ?? '/', 'http://x').pathname);
    } catch {
      response.writeHead(400).end(); // malformed address; must not crash the server
      return;
    }
    let filePath = normalize(join(root, urlPath));
    if (filePath !== root && !filePath.startsWith(root + sep)) {
      response.writeHead(403).end(); // someone tried ../ to escape the folder
      return;
    }
    if (!existsSync(filePath) || statSync(filePath).isDirectory()) filePath = join(root, 'index.html');
    staticFiles_send(filePath, response);
  };
}

function staticFiles_send(filePath: string, response: ServerResponse): void {
  const type = CONTENT_TYPES[extname(filePath).toLowerCase()] ?? 'application/octet-stream';
  // Vite puts a content hash in asset names, so they can be cached forever; index.html must not be.
  const cache = filePath.includes(`${sep}assets${sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache';
  response.writeHead(200, { 'Content-Type': type, 'Cache-Control': cache });
  createReadStream(filePath).pipe(response);
}
