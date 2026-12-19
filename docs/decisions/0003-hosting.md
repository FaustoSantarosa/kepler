# 0003 — Host page and lobby together on Render's free plan

**Date:** 2026-12-19 · **Status:** accepted; development mode replaced by [0005](0005-local-equals-deployed.md)

## Context
Friends need a link to play. The game needs two things online: the page (static files) and the lobby server (WebSocket).

## Decision
- **One Node service serves both**: the built page from `dist/` and the lobby WebSocket at `/ws`, on the same address. The browser connects to `/ws` on whatever address served the page, so there is no server URL to configure.
- Locally the very same server runs (0005).
- Hosted on **Render** (free web service), configured by `render.yaml`. Every push to `main` redeploys.

## Consequences
- One thing to deploy, one link to share, no cross-site setup.
- Free plan sleeps after ~15 minutes idle: first visit after that waits about a minute.
- Moving to another host means: run `npm ci && npm run build`, then `npm start`, and let the host set `$PORT`.
- Still no TURN server: players on very strict networks may not connect to each other (see 0001).
