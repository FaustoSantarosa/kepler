# 0007 — Game state on an integer hex grid with stepped rotations

**Date:** 2026-12-20 · **Status:** accepted, built 2026-12-21 (`src/client/game/hexGrid.ts`, `gameState.ts`)

## Context
The game will hold a great many things (creatures, objects, dust, planets), all with state, all sent peer-to-peer and saved to files. Floating-point positions and rules are large to send, drift between browsers (`Math.sin` etc. may differ per browser), and make exact prediction and exact save/resume impossible.

## Decision
- **Clean cut**: drop today's free float positions; the game state moves directly to a grid.
- Each planet layer is an **icosphere**. **Game rules use hexagon cells** (one cell per icosphere vertex; 12 cells are pentagons). **Drawing uses the icosphere's triangles.**
- Things **hop cell to cell** in the state; the renderer draws smooth offsets between cells.
- **Rotation is stepped: 24 directions**, smoothed by the renderer.
- **Game state and rules are integer-only and deterministic**: no floats, our own trig tables, a fixed update order, randomness from `random(seed, tick, thingId, purpose)`.
- Physics is our own, integer, on the grid (no physics library).

## Consequences
- State per thing becomes tiny (a rock ≈ one 32-bit integer); prediction on guests can be exact; saves resume exactly.
- Every rule must handle the 12 pentagon cells (5 neighbors).
- Coarse regions (far-away simulation) are approximate: hexagons do not nest.
- Space flight (ship state) is free XYZ movement: it needs its own integer (fixed-point) coordinates.
- Floats stay allowed in `client/render` only.
