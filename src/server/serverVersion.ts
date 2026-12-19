// @file Which code version this server runs (git commit), served at /version.json so the dev status page can tell what is live.
import { execSync } from 'node:child_process';
import type { IncomingMessage, ServerResponse } from 'node:http';

export interface ServerVersionInfo {
  /** Short git commit, or 'unknown'. */
  commit: string;
  /** ISO time the server started (= deploy time online). */
  startedAt: string;
}

const info: ServerVersionInfo = { commit: serverVersion_detectCommit(), startedAt: new Date().toISOString() };

/** Answers GET /version.json. Returns false for any other request so the caller can handle it. */
export function serverVersion_handle(request: IncomingMessage, response: ServerResponse): boolean {
  if (!request.url?.startsWith('/version.json')) return false;
  response.writeHead(200, {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-cache',
    'Access-Control-Allow-Origin': '*', // the dev status page is opened from disk and reads this
  });
  response.end(JSON.stringify(info));
  return true;
}

function serverVersion_detectCommit(): string {
  // Render sets RENDER_GIT_COMMIT to the deployed commit; locally we ask git.
  const fromHost = process.env.RENDER_GIT_COMMIT;
  if (fromHost) return fromHost.slice(0, 7);
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return 'unknown';
  }
}
