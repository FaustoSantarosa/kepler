# 0005 — The local game is the deployed game; flags work everywhere; push only when needed

**Date:** 2026-12-19 · **Status:** accepted (replaces the development-mode part of 0003)

## Context
We experiment a lot and want every local test to mean something: what works locally must work online. GitHub should only receive the real game, because every push redeploys.

## Decision
- **One way to run locally:** `npm run dev` = Vite builds `dist/` (rebuilding on change) and the same server program as online serves it on http://localhost:8787. No separate development server, no proxy.
- **Test flags in the address** (`?solo`, future ones) are part of the game and work **online too**, so a link can put a friend straight into a specific test.
- **Git:** one branch, `main`, in this folder. Commit locally as often as useful. **Pushing = deploying**: push only when a version is ready for friends or when something can only be tested online (see docs/TESTING.md).
- Solo flight needs no server, so most tests need nothing deployed.

## Consequences
- After a change, refresh the page (no instant hot-reload).
- Anyone who learns a flag can use it online. Fine for a casual game; if a flag ever gives an unfair advantage in crews, decide then.
- `npm run dev` does not type-check while it runs; `npm run check` (and the pre-commit hook) does.
