# Kepler

A small online multiplayer browser game. Players meet in a **lobby**, create or join a **room** (up to 4 players), and walk around a tiny 3D **planet** together.

The server only runs the lobby. Inside a room, the player who created it (the **host**) runs the game and the browsers talk to each other directly (WebRTC), so the server does almost no work.

## Run it

```powershell
npm install
npm run dev
```

Open http://localhost:5173 in two browser tabs, create a room in one, join it from the other. Walk with **WASD** or the arrow keys.

## Where to start reading

| If you want to… | Open |
|---|---|
| Understand how the project is organized and why | [docs/CODEMAP.md](docs/CODEMAP.md) |
| See every file and who imports whom (auto-generated) | [docs/CODEMAP.generated.md](docs/CODEMAP.generated.md) |
| Change or add code (the rules) | [CONTRIBUTING.md](CONTRIBUTING.md) |
| Look up a word (host, tick, snapshot…) | [docs/GLOSSARY.md](docs/GLOSSARY.md) |
| Know why a big choice was made | [docs/decisions/](docs/decisions/) |

```
src/shared/   messages and constants both sides use      ← start here
src/server/   the lobby server (Node)
src/client/   the browser game: app/ net/ game/ input/ render/ ui/
scripts/      the rule checker and code map generator
docs/         maps, glossary, decisions
```

Every folder in `src/` has a short README saying what it holds and what it may use.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Start server (port 8787) and client (port 5173) |
| `npm run check` | Type-check + verify all project rules + verify the code map is current |
| `npm run codemap` | Regenerate `docs/CODEMAP.generated.md` after changing files or imports |
| `npm run build` | Check, then build the client into `dist/` |
| `npm start` | Run the built game the way it runs online: page + lobby on http://localhost:8787 |

## Online

Hosted on [Render](https://render.com) using [render.yaml](render.yaml). Every push to `main` on GitHub redeploys it. Details: [docs/decisions/0003-hosting.md](docs/decisions/0003-hosting.md).
