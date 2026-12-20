# 0011 — Split crew: one loaded world per occupied planet, motion by planet

**Date:** 2026-12-20 · **Status:** accepted

## Context
The crew may split across planets and orbits (VISION §4, SIMULATION §4): the ship leaves with whoever is aboard,
the others keep playing where they are. Before this, one planet was simulated at a time and things elsewhere
were "parked" with body relabeled on every planet switch.

## Decision
- `thing.body` is **absolute**: body index + 1 for every thing, lying or held (old saves: 0 = the ship's planet,
  migrated in `gameSync_fromKeyframe`).
- Every planet that has been entered keeps a **world** (`GameStateWorld`: grid, ground, materials, conditions,
  index of lying things) in `state.worlds`. Rules still read `state.grid`, `state.planet`, `state.byCell`…:
  `gamePlanets_enter` points them at one world and sets `state.here`. Rules act on things with `body === state.here`.
- The host tick enters, in body order, each planet with a crew member on it (`gamePlanets_simulated`; aboard the
  ship counts as the ship's planet). Ship flight runs once per tick in the ship's world. A planet nobody is on
  waits unchanged (no "minimal simulation" yet).
- **Interest:** motion packets carry only the things on the guest's own planet (`gameSync_motionFor`). Keyframes
  still carry every planet, so a guest's copy of other planets is as fresh as the last keyframe: a new host
  after a handover carries on with all planets (detail older than one keyframe interval is lost, accepted).
- Each browser draws its own player's planet (`gamePlanets_focus` after every host tick / guest packet).

## Consequences
- Rules needed only small filters (`body === state.here`, or same body as the thing they act on); no rule had to
  learn about several grids.
- Host cost grows with occupied planets (at most crew size), not with planets in the system.
- Events still go to everyone (cheap, rare); a far-planet event has no visible thing to show and is ignored by drawing.
