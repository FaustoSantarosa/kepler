# lab — dev-only lab pages (never deployed)

**What lives here:** separate pages to look at what the generators make and tune them (decision 0008, 0009). Not playable.
- `world.html` + `labWorld.ts` — the world lab: a seed and a difficulty → the solar system, the landing planet (terrain, sea, things) seen from orbit, and its numbers.
- `biota.html` + `labBiota.ts` — the biota lab: the run's species, their genome numbers per planet (click a planet), and their shapes on a turntable (`client/render/renderLineup.ts`).

**Run:** `npm run lab` → http://localhost:5174/world.html (and `/biota.html`). The deployed build (`vite build`) never includes this folder.

**May import:** `shared`, `client/game`, `client/render`, `client/ui`.
**Used by:** nothing (entry pages).

**Rules**
- Use the real modules; add only viewing and parameter controls. If a lab needs a new knob, add it to the generator as a parameter (so the game uses the same code).
- No lab code paths inside the game page (decision 0005 still holds for the game).
