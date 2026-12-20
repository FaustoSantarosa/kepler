# client/render — drawing

**What lives here:** `renderWorld.ts` (the contract: create, set scene, draw a frame; sky and space view), `renderCamera.ts` (where the camera goes: behind the followed thing, easing into a low wide duck pose or a high narrow jump pose, behind the ship's nose in space, overview), `renderMarkers.ts` (space view: name + distance labels on bodies, the ship's heading line), `renderTerrain.ts` (ground from the grid's triangles), `renderThings.ts` (one transform per visible thing, smoothed between cells), `renderBatches.ts` (things lying in the world drawn as instanced meshes, one draw call per type part), `renderShapes.ts` (low-poly meshes per type and for generated species), `renderActor.ts` (the astronaut's body and its animations: walk, one per action), `renderGrass.ts` (the planet's grass: one instanced mesh per grass kind, blade + tip materials, wind in the vertex shader, ground tint under grass), `renderGrassShape.ts` (a kind's tuft geometry: curved tapered blades and flat tip faces, shared dome normals), `renderClouds.ts` (drifting clouds that cast shadows: clusters of flattened spheres in one mesh, sphere-projected normals, own shader tinted by the light at each cloud), `renderBubbles.ts` (NPC text bubbles placed over the view), `renderLineup.ts` (a turntable of shapes for the biota lab).

**May import:** `shared`, package `three`.
**Used by:** `client/app`.

**Rules**
- **The only folder allowed to use Three.js** (enforced by `scripts/layers.json`), and the only place floats are allowed for positions (decision 0007).
- **Plain data in, pixels out.** `renderWorld_create(container)`, `renderWorld_setScene(world)` per planet, `renderWorld_draw(frame, dt)` each frame, using this folder's own types. Never import network or game types: `client/app` hands the data over. Never changes game state.
- Things arrive as integer cells, z and 24-step facings; this folder turns them into positions and slides them smoothly (hop for the state, offset for drawing).
- **Repeated things are instanced:** anything lying in the world goes through `renderBatches`; only held things and astronauts (animated bodies) are their own objects. Keep it that way when adding types: build the shape in `renderShapes_build` and it is batched automatically.
- **Soft look:** no flat shading; meshes made in `renderShapes` go through `renderShapes_smooth` (welded corners, averaged normals). Keep new shapes soft too.
- **Shadows:** the sun casts them in a box that follows the viewer (`renderWorld_updateSky`); at night each crew astronaut's helmet lamp (a spot light in `renderActor`) is the main light and casts its own shadows (off by day). New things cast and receive by default (`renderThings_shadows`); see-through ones and grass only receive.
- Swapping the drawing library = rewrite this folder, keep the contract. [decisions/0006](../../../docs/decisions/0006-renderer-behind-a-plain-data-contract.md)

**Start reading:** `renderWorld_draw` in `renderWorld.ts`.
