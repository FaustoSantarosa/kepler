# Code map

How the project is organized, what depends on what, and why. This file is written by hand.
Its partner, [CODEMAP.generated.md](CODEMAP.generated.md), lists every file and every import and is rebuilt by `npm run codemap`, so it is always exact.

## 1. The big picture

There are three programs talking:

```mermaid
flowchart LR
  S["Lobby server<br/>src/server"]
  H["Host browser<br/>runs the game"]
  G1["Guest browser"]
  G2["Guest browser"]
  H <-- "WebSocket: lobby + handshake" --> S
  G1 <-- "WebSocket: lobby + handshake" --> S
  G2 <-- "WebSocket: lobby + handshake" --> S
  H <== "WebRTC: game state / input" ==> G1
  H <== "WebRTC: game state / input" ==> G2
```

| Connection | Carries | Message shapes defined in |
|---|---|---|
| Browser ↔ server (WebSocket) | nickname, room list, create/join/leave, WebRTC handshake | [src/shared/protocol.ts](../src/shared/protocol.ts) |
| Host ↔ guest (WebRTC data channel) | guest → host: input. host → guests: full state | [src/shared/peerProtocol.ts](../src/shared/peerProtocol.ts) |

**One address for everything.** The browser always opens the lobby WebSocket at `/ws` on the same address the page came from. Online, the Node server serves both the page (`src/server/staticFiles.ts`, from `dist/`) and `/ws`. In development, Vite serves the page and forwards `/ws` to the Node server (`vite.config.ts`). Hosting: [decisions/0003](decisions/0003-hosting.md).

**The host holds the truth.** Only the host simulates. Guests send what they *want* (keys) and draw what the host *says*. The server never sees game traffic. Why: [decisions/0001](decisions/0001-host-authority-and-p2p.md).

## 2. Layers (folders) and the direction of dependencies

Each folder under `src/` is a **layer**. A layer may only import the layers listed in [scripts/layers.json](../scripts/layers.json); `npm run check` fails otherwise.

```mermaid
flowchart TD
  app["client/app<br/>glue"]
  net["client/net"]
  game["client/game"]
  input["client/input"]
  render["client/render"]
  ui["client/ui"]
  server["server"]
  shared["shared"]
  app --> net & game & input & render & ui
  net & game & input & render & ui --> shared
  server --> shared
```

The shape to remember: **`shared` at the bottom, `client/app` at the top, everything else side by side in between and unaware of each other.** If two middle layers need to cooperate, `client/app` passes data between them.

| Layer | One-line job | Never does |
|---|---|---|
| `shared` | Constants and message shapes | Anything only one side needs |
| `server` | Lobby, rooms, forward handshake | Run the game |
| `client/app` | Entry point, wires everything, loops | Real game/network/drawing work |
| `client/net` | WebSocket + WebRTC plumbing | Interpret game content |
| `client/game` | State + rules (pure) | DOM, network, Three.js, timers |
| `client/input` | Keys → intent | Move anything |
| `client/render` | Three.js drawing | Change state |
| `client/ui` | HTML overlay | Network |

## 3. What happens, step by step (with the files involved)

1. **Page loads** → `client/app/main.ts` → `appSession_start` mounts the 3D view (`renderWorld`), the overlay (`lobbyScreen`) and connects the WebSocket (`lobbySocket`).
2. **Nickname** → `hello` → server (`lobbyServer`) answers with `roomList` → overlay shows rooms.
3. **Create room** → `createRoom` → `lobbyRooms_create` gives a 4-letter code → `roomJoined` with `hostId` = you → `appSession_enterRoom` creates a `GameState` and starts the **host tick**.
4. **Someone joins** → server sends the guest `roomJoined` and sends the host `peerJoined` → host calls `peerLink_connectTo` → offer/answer/ice travel as `signal` messages through the server → a WebRTC data channel opens. From here the server is out of the loop.
5. **Every tick (20/s)**
   - Guest: `inputKeys_read` → `input` message → host.
   - Host: reads its own keys → `gameState_setInput` for everyone → `gameState_step` → `gameState_toSnapshot` → `state` message to all guests.
6. **Every frame** → `renderWorld_draw(snapshot)` on every browser, smoothing between snapshots.
7. **Leaving** → guest leaves: host removes them. Host leaves: server sends `roomClosed` to everyone and the room is gone.

## 4. Where do I change…

| I want to… | Go to |
|---|---|
| Change speed, planet size, room size, tick rate | `src/shared/config.ts` |
| Change how it is hosted online | `render.yaml`, `src/server/main.ts`, `src/server/staticFiles.ts` |
| Change how players move | `src/client/game/gameState.ts` (`gameState_step`) |
| Add a new thing the host sends to guests | `src/shared/peerProtocol.ts`, then `gameState_toSnapshot`, then `appSession_onPeerMessage` |
| Add a lobby feature (e.g. chat in lobby) | `src/shared/protocol.ts`, then `src/server/lobbyServer.ts`, then `appSession_onServerMessage` |
| Change how things look | `src/client/render/renderWorld.ts` |
| Change the menus | `src/client/ui/lobbyScreen.ts` + `src/client/app/style.css` |
| Add a control (key, touch) | `src/client/input/` |

## 5. Conventions that make the code easy to navigate

- **Every function name starts with its file name**: `gameState_step` lives in `gameState.ts`. Seeing a call tells you which file to open; searching `gameState_` finds every use.
- **Exported types start with the file name in PascalCase**: `GameStatePlayer` lives in `gameState.ts`.
- **Every file starts with `// @file <purpose>`**, which feeds the generated map.
- **Every layer folder has a README** with its job, what it may import and its rules.

All of these are checked by `npm run check`. Full rules and update checklist: [CONTRIBUTING.md](../CONTRIBUTING.md).

## 6. Known limits of this first version

- No client-side prediction: a guest's own movement shows after a round trip to the host (fine on good connections).
- Browsers slow down timers in background tabs, so a host in a hidden tab ticks slowly.
- Players behind very strict networks may fail to connect peer-to-peer (would need a TURN server).
- The free hosting plan sleeps after ~15 minutes without visitors; the first visit after that takes about a minute to load.
