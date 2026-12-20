# 0006 — Keep Three.js, behind a plain-data contract

**Date:** 2026-12-19 · **Status:** accepted

## Context
We want the game to run independently of how it is drawn, and asked whether to move from Three.js to raw WebGL (or WebGPU).

What we found: the game already did not depend on drawing (the host ticks on a timer, drawing runs on animation frames, only `client/render` may import `three`). Two leaks remained:
- The renderer took the network snapshot type (`PeerProtocolPlayerState`), so a change to the wire format meant a change to drawing.
- The landmarks (where trees and rocks stand) were generated inside the renderer, so world content lived in drawing code. Anything the game later needs to know about (collisions, gathering) would have had to move anyway.

## Decision
- **Keep Three.js.** It is not an alternative to WebGL: it *is* a WebGL2 renderer, and it also ships a WebGPU renderer (`three/webgpu`, with automatic WebGL2 fallback) that we can switch to inside `client/render` if we ever need compute shaders or many more objects. Raw WebGL/WebGPU would mean writing our own matrices, shaders, lighting, geometry and loaders for no gain at this size; Babylon.js or PlayCanvas would bring engine features we don't use.
- **`client/render` takes plain data only:** `renderWorld_create(container, { planetRadius, landmarks })` once, then `renderWorld_draw(players, followId, dt)` each frame, with its own types (`RenderWorldScene`, `RenderWorldPlayer`). It imports nothing from the project.
- **World content lives in `client/game`** (`worldLayout.ts`); `client/app` hands it to the renderer.

## Consequences
- Replacing the renderer (WebGPU, another library, a 2D debug view) = rewrite `client/render` only, keeping the same two functions and types. The game, network and host handover are untouched.
- The snapshot can change shape without touching drawing, as long as `client/app` can still give the renderer `id`, `position`, `forward`.
- New visible things that matter to the rules (items, enemies) go into `client/game` first, then into the render contract as plain data. Pure decoration (clouds, particles) can stay in `client/render`.
