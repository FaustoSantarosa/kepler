# 0008 — Dev-only lab pages, never deployed

**Date:** 2026-12-20 · **Status:** accepted (not built yet); narrows [0005](0005-local-equals-deployed.md)

## Context
Almost nothing in the game is hand-made: species, planets and terrain are generated. We need viewers (a **biota lab**, a world lab, later a frozen-state viewer?) to look at what the generators make and tune their parameters. These are tools, not part of the game, and must not ship. Decision 0005 says the local game is the deployed game, with no development-only code paths.

## Decision
- Labs are **separate pages** with their own entry, built and served **only by a dev command**, never included in the deployed build.
- Labs **use the real game modules** (generators in `client/game`, drawing in `client/render`); they add viewing and parameter controls only. Not playable.
- The game itself stays exactly as 0005 says: no lab code paths inside the game page.

## Consequences
- 0005 still holds for the game; the exception is limited to separate lab pages.
- The build setup gets a second entry for dev only; the layer rules need a place for lab code (a new layer, decided when the first lab is built).
