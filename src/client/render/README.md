# client/render — drawing

**What lives here:** `renderWorld.ts` draws the planet, landmarks, players and the follow camera with Three.js.

**May import:** `shared`, package `three`.
**Used by:** `client/app`.

**Rules**
- **The only folder allowed to use Three.js** (enforced by `scripts/layers.json`).
- Reads a list of player snapshots and draws it. Never changes game state, never sends anything.
- Visual smoothing (lerp) is fine here: it changes what you see, not what is true.

**Start reading:** `renderWorld_draw` in `renderWorld.ts`.
