# client/game — rules of the game

**What lives here:** the integer game state and every rule that changes it (decision 0007).
- `hexGrid.ts` — the icosphere hex grid: cells, neighbors (counter-clockwise), 24-step directions, hops.
- `gameState.ts` — the state (header, players, things, suits) and basic operations (spawn, remove, move, stack, ground height).
- `gameStep.ts` — one host tick, in a fixed order. Calls `gameControls`, `gameMove`, `gameSurvival`, `gamePause`.
- `gameMove.ts` — turning (Q/E, and heading follow toward the averaged walk direction), hopping, jumping, falling. `gameControls.ts` — hand keys and gestures. `gameSurvival.ts` — meters. `gamePause.ts` — pause/ready.
- `gameRules.ts` — damage, death results, fusion, crafting. `gameRecipes.ts` — fusion/crafting data. `thingTypes.ts` — the type table.
- `gameRandom.ts` — `random(seed, tick, thingId, purpose)`. `gameEvents.ts` — one-time event kinds.
- `gameSetup.ts` / `gameWorld.ts` — a new flight from the seed: world base, things, astronauts with suits.
- `lifeSpecies.ts` — the run's species from the seed (genome → generated thing types). `lifePlace.ts` — puts them on the landing planet. `lifeBrain.ts` — hunger, action priority, spreading, births. `lifeWalk.ts` — hops toward/away from a cell and going around obstacles (bump, follow to one side). `lifeRelations.ts` — relation to the crew.
- `gameGrass.ts` — each planet's grass kinds from the seed (0–3: blades, height, bend, tips, colors, grounds) and tufts per cell; never stored.
- `gameRobot.ts` — the ship's robot: takes given things, repairs the ship, crafts, speaks (phrase ids).
- `gameShip.ts` — board/leave, take-off, XYZ flight with gravity, landing. `gameTravel.ts` — the ship landing on another planet (moving what is aboard, first-visit fill). `gamePlanets.ts` — split crew: which planets are simulated, loading and entering each planet's world (decision 0011).
- `gameStory.ts` — story over time: desperation, interference storms, eruptions, a planet exploding (5 minutes' warning), the new crew's landing, the start radio.
- `gameColony.ts` — other humans from the seed: when the crew arrived (before / during / long after the colony), the colony and stranded crews on their planets, a new crew landing, gifts to them. `lifeHumans.ts` — NPC astronauts' behavior (oxygen, home, share / take oxygen, follow, hit, speech).
- `gameSave.ts` — save files: the keyframe in base64; seats when loading.
- `gameSync.ts` — keyframe / motion / events for the network; a guest's copy. `gameView.ts` — plain data for drawing.

**May import:** `shared`.
**Used by:** `client/app`.

**Rules**
- Pure logic: no DOM, no network, no Three.js, no timers.
- **Integers only** in the state and rules. No `Math.random()` (use `gameRandom`), no `Math.sin`/`cos` (use the 24-step tables). The grid is built once with + − × ÷ √ only (exact in every browser) and stored as integers.
- **Fixed order:** players in seat order, things in id order (Map insertion order; `gameState_reindex` re-sorts).
- Only the **host** runs `gameStep_tick`. Guests keep a copy from keyframes + motion + events.
- The keyframe (`gameSync_keyframe`) must carry the whole state: a guest that becomes host carries on from its copy. Add a field = append it to the `*_FIELDS` lists in `shared/peerProtocol.ts`.
- Every rule must accept pentagon cells (5 neighbors).
- Several planets can be loaded at once: a rule acts only on things with `body === state.here` (the entered world), or on the same body as the thing it acts on. Never compare cells of things on different bodies.

**Start reading:** `gameStep.ts`, then `gameState.ts`.
