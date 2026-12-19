# 0002 — File-prefixed names, layers, and a generated code map

**Date:** 2026-12-19 · **Status:** accepted

## Context
The project must stay easy to maintain as it grows, for people and AI assistants alike: it should always be clear where a function lives and what depends on what.

## Decision
- **Every function is named `<fileName>_<what>`**; exported types start with the PascalCase file name. Any call site tells you the file; a text search for the prefix finds every use.
- **Folders are layers** with an explicit allow-list of imports and packages in `scripts/layers.json`.
- **`scripts/codemap.mjs`** enforces both, plus file headers, folder READMEs and file size, and generates `docs/CODEMAP.generated.md` (files, exports, imports, imported-by, graph).
- Hand-written `docs/CODEMAP.md` explains the *why*; the generated map holds the *exact* facts, so neither goes stale.
- No classes: plain functions and data.

## Consequences
- Names are longer. In exchange, nobody has to guess.
- Renaming a file means renaming its functions (editor rename does it).
- Adding a dependency direction is a visible, deliberate change to `layers.json`.
