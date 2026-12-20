# How to change this project without losing the map

The goal: anyone can open any file and know in seconds **what it does, who uses it and what it may use**. These rules keep it that way. Most are enforced by `npm run check`; the rest are on you.

## The rules

| # | Rule | Checked automatically |
|---|---|---|
| 1 | Every `.ts` file starts with `// @file <one-line purpose>`. | ✅ |
| 2 | Every function is named `<fileName>_<what>` — `gameState_step` in `gameState.ts`. Private helpers too. Exported constants too (`config_TICK_RATE_HZ`). | ✅ |
| 3 | Exported types start with the file name in PascalCase — `GameStatePlayer` in `gameState.ts`. | ✅ |
| 4 | A file may only import the layers allowed in `scripts/layers.json`. | ✅ |
| 5 | Packages (`three`, `ws`…) only in the layers allowed in `scripts/layers.json`. | ✅ |
| 6 | Every layer folder has a `README.md`. Every file is in a layer. | ✅ |
| 7 | Files stay under 300 lines. Split by responsibility when they grow. | ✅ |
| 8 | `docs/CODEMAP.generated.md` matches the code. | ✅ |
| 9 | One file, one job. If you can't say it in the `@file` line, split the file. | you |
| 10 | Message shapes live only in `src/shared/`. | you |
| 11 | No classes; plain functions and plain data. (Keeps rule 2 simple and state easy to see.) | you |
| 12 | A comment explains *why*, not *what*. Names explain *what*. | you |

Why these rules: [docs/decisions/0002-naming-and-layers.md](docs/decisions/0002-naming-and-layers.md).

## Workflow: local first, push rarely

- Work in this folder, on `main` (the only branch). Run `npm run dev` and test at http://localhost:8787 — it is the same game as online ([docs/TESTING.md](docs/TESTING.md)).
- **Commit locally** whenever something works. Commits stay on this computer.
- **Push = deploy.** Every push to GitHub rebuilds the online game. Push only when a version is ready for friends, or when something can only be tested online (friends on other networks). Never push half-finished experiments.

## Checklists

**Before every commit:** `npm run check`. (The pre-commit hook in `.githooks/` runs it for you.)

**Before every push:** raise `version` in `package.json` by one patch step (0.0.1 → 0.0.2), unless that version was never pushed, and commit it. The game shows it under the flight time (top right) on every screen, so players can tell which push they are running.

**Added something to the game state** → it must also go into the snapshot (`gameState_toSnapshot`, `peerProtocol.ts`) and be restored by `gameState_fromSnapshot`, or it is lost when the host changes.

**Added a test flag** → follow the comment at the top of `src/client/app/urlFlags.ts` and add it to the table in `docs/TESTING.md`.

**Added, renamed, moved or deleted a file / changed imports**
1. `npm run codemap`
2. If the file's job is new to its folder, update that folder's `README.md`.
3. If it changes the big picture (section 1–4 of `docs/CODEMAP.md`), update `docs/CODEMAP.md`.

**Renamed a file** → rename every function in it to the new prefix (TypeScript's rename symbol does this fast), then `npm run codemap`.

**Added a message**
1. Add it to the union in `src/shared/protocol.ts` (lobby) or `src/shared/peerProtocol.ts` (in-game).
2. `npm run check` — TypeScript shows each `switch` that must handle it.
3. Update the table in `docs/CODEMAP.md` §1 if it's a new kind of traffic.

**Need a new layer (folder) or a new import direction**
1. Add/edit it in `scripts/layers.json` (path, purpose, mayImport, packages).
2. Create the folder's `README.md` (copy an existing one).
3. Update the layer diagram and table in `docs/CODEMAP.md` §2.
4. Write a short decision in `docs/decisions/` (copy `TEMPLATE.md`).
5. `npm run codemap`.

**Made a big choice** (new library, new protocol, changed who holds the truth) → add a file in `docs/decisions/`.

**Added a new word** people need to understand the code → `docs/GLOSSARY.md`.

## When `npm run check` fails

It prints one line per problem saying the file and what to do. Common ones:

| Message | Fix |
|---|---|
| `"foo" must be named gameState_...` | Rename the function with the file prefix. |
| `layer "client/render" may not import "client/net"` | Don't. Pass the data through `client/app` instead. If it is truly needed, change `scripts/layers.json` (see checklist above). |
| `CODEMAP.generated.md is out of date` | `npm run codemap` |
