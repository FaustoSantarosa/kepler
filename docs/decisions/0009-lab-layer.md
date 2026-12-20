# 0009 — Lab pages are their own layer, served by `npm run lab`

**Date:** 2026-12-21 · **Status:** accepted (Claude's proposal D4; to be confirmed by the user, see dev/assumptions.md)

## Context
Decision 0008 says labs are separate dev-only pages using the real game and render modules, and left open where their code lives in the layer rules.

## Decision
- A new layer `lab` (`src/lab/`) that may import `shared`, `client/game`, `client/render` and `client/ui`. Nothing imports it.
- Served only by `npm run lab` (Vite dev server with `vite.lab.config.ts`, root `src/lab`, port 5174). `npm run build` builds `src/client` only, so labs never ship.

## Consequences
- Labs get the real generators and renderer with no copies.
- `client/app` stays the only glue of the game; the lab pages are their own small glue.
