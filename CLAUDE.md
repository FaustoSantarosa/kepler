# Notes for AI assistants

**Development stage: ~2%.** The game will grow a lot (random solar systems, planets, life, ship travel, custom shaders). What the game is, its full scope and the plan are in `dev/notes/` (local only, not in git): `VISION.md` (index), `WORLD.md`, `LIFE.md`, `SIMULATION.md`, `RENDERING.md`, `ROADMAP.md`, `QUESTIONS.md`. Read the one that matches the task before designing anything new.

## Find things fast (read as little as possible)

1. **Session start:** read `dev/TASKS.md` (short; what is pending) and run `git status -sb`. Do not read `dev/status.html` (generated HTML for humans).
2. **Where to change something:** `docs/CODEMAP.md` §4 "Where do I change…" maps a goal to exact files. Go straight there.
3. **Who calls what:** every function is named `<fileName>_<name>`, so a call names its file. Find all uses with Grep on the prefix (`gameState_`) or the full name. Read only the lines you need (Grep with context, Read with offset/limit), not whole files.
4. **Imports / who depends on a file:** Grep `docs/CODEMAP.generated.md` for the file's `### ` heading and read that section only, or run `node scripts/codemap.mjs --json`.
5. **A folder's rules:** its `README.md` (one screen). Read it before adding a file there.
6. **Why something is the way it is:** `docs/decisions/` (one short file per decision).
7. **Never read:** `node_modules/`, `dist/`, `package-lock.json`, `dev/status.html`, the whole `docs/CODEMAP.generated.md`.

## Must do on every change

- Read `CONTRIBUTING.md` checklists for the kind of change you are making, and follow them.
- Function names start with `<fileName>_`; exported types with the file name in PascalCase; every file starts with `// @file <purpose>`.
- Respect `scripts/layers.json`. Do not edit it to make an import pass unless the user agreed to the new dependency.
- After changing files or imports: `npm run codemap`. Before finishing: `npm run check` must pass.
- Update the folder `README.md`, `docs/CODEMAP.md` or `docs/decisions/` when the change affects them.
- Keep `dev/notes/` current when the user explains or decides something about the game's design or plan (they are internal notes, never deployed).
- Keep `dev/TASKS.md` current: add tasks the user mentions, tick finished ones (move to Done), add follow-ups you discover. Then `npm run status`.
- Test locally with `npm run dev` → http://localhost:8787 (`/?solo` for solo). See `docs/TESTING.md`.

## Architecture facts that must not be broken without the user's decision

- The server never runs the game. The crew host's browser is the single source of truth.
- In-flight traffic is WebRTC peer-to-peer; the server only keeps crews and forwards the handshake.
- The host snapshot carries the whole game state (needed for host handover).
- Solo flight works with no server. Test flags (`?solo`, …) work locally and online alike.
- The local game (`npm run dev`) is the deployed game; do not add development-only code paths. Only exception: separate dev-only lab pages, never deployed (decision 0008).
- Game state is integer-only on a hex grid with 24 stepped rotations; floats only in `client/render` (decision 0007, not built yet).

## Git

- One branch, `main`. Commit locally when asked. **Never push unless the user asks**: a push redeploys the online game.
- Every push gets a new version: raise the patch in `package.json` (shown under the flight time, top right) before pushing, unless the current one was never pushed. 0.0.1 is the first.
- `dev/` is local only (ignored by git): dashboard, tasks, settings.
