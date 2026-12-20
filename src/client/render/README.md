# client/render — drawing

**What lives here:** `renderWorld.ts` draws the planet, landmarks, players and the follow camera with Three.js.

**May import:** `shared`, package `three` (today it imports only `three`).
**Used by:** `client/app`.

**Rules**
- **The only folder allowed to use Three.js** (enforced by `scripts/layers.json`).
- **Plain data in, pixels out.** `renderWorld_create(container, scene)` once, `renderWorld_draw(players, followId, dt)` each frame, using this folder's own types (`RenderWorldScene`, `RenderWorldPlayer`). Never import network or game types: `client/app` hands the data over. Never changes game state, never sends anything.
- World content that the rules may care about (where landmarks stand) comes from `client/game`; only pure decoration may be invented here.
- Swapping the drawing library (e.g. Three.js WebGPU renderer) = rewrite this folder, keep the contract. [decisions/0006](../../../docs/decisions/0006-renderer-behind-a-plain-data-contract.md)
- Visual smoothing (lerp) is fine here: it changes what you see, not what is true.

**Start reading:** `renderWorld_draw` in `renderWorld.ts`.
