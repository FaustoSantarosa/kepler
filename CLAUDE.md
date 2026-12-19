# Notes for AI assistants

Read before changing code:
1. `docs/CODEMAP.md` — architecture, layers, where things go.
2. `CONTRIBUTING.md` — the rules and the update checklists. Follow them exactly.

Must do on every change:
- Function names start with `<fileName>_`; exported types with the file name in PascalCase; every file starts with `// @file <purpose>`.
- Respect `scripts/layers.json`. Do not edit it to make an import pass unless the user agreed to the new dependency.
- After changing files or imports: `npm run codemap`. Before finishing: `npm run check` must pass.
- Update the folder `README.md`, `docs/CODEMAP.md` or `docs/decisions/` when the change affects them (see CONTRIBUTING checklists).

Architecture facts that must not be broken without the user's decision:
- The server never runs the game. The room host's browser is the single source of truth.
- In-room traffic is WebRTC peer-to-peer; the server only forwards the handshake.
