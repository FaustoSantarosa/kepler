# Kepler

> **Development stage: ~2% — early prototype.** Only the foundations exist (crews, networking, one tiny planet to walk on). Expect almost everything to change.

A small online multiplayer browser game: walk around a tiny 3D planet, alone (**flight solo**) or with a **crew** of up to 4 friends who join through a link.

The server only keeps track of crews. During a flight one player's browser (the **host**) runs the game and the browsers talk to each other directly (WebRTC), so the server does almost no work. If the host drops, another member takes over and the flight continues.

## Run it

```powershell
npm install
npm run dev
```

Open http://localhost:8787 — or http://localhost:8787/?solo to jump straight into a solo flight. This is the same game that runs online; see [docs/TESTING.md](docs/TESTING.md) for what can be tested locally and the shortcut links.

## Where to start reading

| If you want to… | Open |
|---|---|
| Understand how the project is organized and why | [docs/CODEMAP.md](docs/CODEMAP.md) |
| See every file and who imports whom (auto-generated) | [docs/CODEMAP.generated.md](docs/CODEMAP.generated.md) |
| Test something | [docs/TESTING.md](docs/TESTING.md) |
| Change or add code (the rules, when to push) | [CONTRIBUTING.md](CONTRIBUTING.md) |
| Look up a word (crew, host, snapshot…) | [docs/GLOSSARY.md](docs/GLOSSARY.md) |
| Know why a big choice was made | [docs/decisions/](docs/decisions/) |

```
src/shared/   messages and constants both sides use      ← start here
src/server/   the server: serves the page, keeps the crews (Node)
src/client/   the browser game: app/ net/ game/ input/ render/ ui/
scripts/      the rule checker and code map generator
docs/         maps, testing, glossary, decisions
```

Every folder in `src/` has a short README saying what it holds and what it may use.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Run the game locally on http://localhost:8787, rebuilding on every change |
| `npm run check` | Type-check + verify all project rules + verify the code map is current |
| `npm run status` | Refresh the local dev dashboard `dev/status.html` (live vs GitHub vs local, tasks, graphs). `dev/` is local only |
| `npm run codemap` | Regenerate `docs/CODEMAP.generated.md` after changing files or imports |
| `npm run build` / `npm start` | What the hosting service runs (build once, then serve) |

## Online

Hosted on [Render](https://render.com) using [render.yaml](render.yaml). Every push to GitHub redeploys it, so we push only when needed (see [CONTRIBUTING.md](CONTRIBUTING.md)).
