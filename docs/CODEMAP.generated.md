# Code map (generated)

> **Do not edit by hand.** Produced by `npm run codemap` from the source code and `scripts/layers.json`.
> `npm run check` fails when this file is out of date. For the explanation of *why* things are where they are, read [CODEMAP.md](CODEMAP.md).

## Layers and what each may import

| Layer | Folder | May import layers | May use packages | Purpose |
|---|---|---|---|---|
| shared | `src/shared/` | — | — | Constants and message formats used by both browser and server. |
| server | `src/server/` | shared | ws, node:* | Lobby server: rooms list, join/leave, WebRTC signal forwarding. Never runs the game. |
| client/game | `src/client/game/` | shared | — | Game rules and state. Pure logic: no DOM, no network, no 3D. |
| client/input | `src/client/input/` | shared | — | Reads keyboard into an intent (move, turn). |
| client/net | `src/client/net/` | shared | — | WebSocket to the lobby server and WebRTC links between players. |
| client/render | `src/client/render/` | shared | three | 3D drawing with Three.js. Reads snapshots, changes nothing. |
| client/ui | `src/client/ui/` | shared | — | HTML overlay (lobby, room bar, errors). Reports clicks through callbacks. |
| client/app | `src/client/app/` | shared, client/game, client/input, client/net, client/render, client/ui | — | Entry point and glue. The only client layer that connects the others. |

## File dependency graph

Arrows point from a file to the file it imports.

```mermaid
flowchart LR
  subgraph shared["shared"]
    src_shared_config_ts["config"]
    src_shared_peerProtocol_ts["peerProtocol"]
    src_shared_protocol_ts["protocol"]
  end
  subgraph server["server"]
    src_server_lobbyRooms_ts["lobbyRooms"]
    src_server_lobbyServer_ts["lobbyServer"]
    src_server_main_ts["main"]
    src_server_staticFiles_ts["staticFiles"]
  end
  subgraph client_game["client/game"]
    src_client_game_gameState_ts["gameState"]
    src_client_game_planetMath_ts["planetMath"]
  end
  subgraph client_input["client/input"]
    src_client_input_inputKeys_ts["inputKeys"]
  end
  subgraph client_net["client/net"]
    src_client_net_lobbySocket_ts["lobbySocket"]
    src_client_net_peerLink_ts["peerLink"]
  end
  subgraph client_render["client/render"]
    src_client_render_renderWorld_ts["renderWorld"]
  end
  subgraph client_ui["client/ui"]
    src_client_ui_lobbyScreen_ts["lobbyScreen"]
  end
  subgraph client_app["client/app"]
    src_client_app_appSession_ts["appSession"]
    src_client_app_main_ts["main"]
  end
  src_client_app_appSession_ts --> src_shared_config_ts
  src_client_app_appSession_ts --> src_shared_peerProtocol_ts
  src_client_app_appSession_ts --> src_shared_protocol_ts
  src_client_app_appSession_ts --> src_client_game_gameState_ts
  src_client_app_appSession_ts --> src_client_input_inputKeys_ts
  src_client_app_appSession_ts --> src_client_net_lobbySocket_ts
  src_client_app_appSession_ts --> src_client_net_peerLink_ts
  src_client_app_appSession_ts --> src_client_render_renderWorld_ts
  src_client_app_appSession_ts --> src_client_ui_lobbyScreen_ts
  src_client_app_main_ts --> src_client_app_appSession_ts
  src_client_game_gameState_ts --> src_shared_config_ts
  src_client_game_gameState_ts --> src_shared_peerProtocol_ts
  src_client_game_gameState_ts --> src_client_game_planetMath_ts
  src_client_game_planetMath_ts --> src_shared_peerProtocol_ts
  src_client_net_lobbySocket_ts --> src_shared_config_ts
  src_client_net_lobbySocket_ts --> src_shared_protocol_ts
  src_client_net_peerLink_ts --> src_shared_config_ts
  src_client_net_peerLink_ts --> src_shared_protocol_ts
  src_client_net_peerLink_ts --> src_client_net_lobbySocket_ts
  src_client_render_renderWorld_ts --> src_shared_config_ts
  src_client_render_renderWorld_ts --> src_shared_peerProtocol_ts
  src_client_ui_lobbyScreen_ts --> src_shared_protocol_ts
  src_server_lobbyRooms_ts --> src_shared_config_ts
  src_server_lobbyRooms_ts --> src_shared_protocol_ts
  src_server_lobbyServer_ts --> src_shared_config_ts
  src_server_lobbyServer_ts --> src_shared_protocol_ts
  src_server_lobbyServer_ts --> src_server_lobbyRooms_ts
  src_server_main_ts --> src_shared_config_ts
  src_server_main_ts --> src_server_lobbyServer_ts
  src_server_main_ts --> src_server_staticFiles_ts
```

## Files

### [src/client/app/appSession.ts](../src/client/app/appSession.ts)

Glue: routes server messages, decides host vs guest, runs the tick and frame loops. The only client file that wires layers together.

- **Layer:** client/app
- **Exports:** `appSession_start`
- **Imports:** [src/shared/config.ts](../src/shared/config.ts), [src/shared/peerProtocol.ts](../src/shared/peerProtocol.ts), [src/shared/protocol.ts](../src/shared/protocol.ts), [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/input/inputKeys.ts](../src/client/input/inputKeys.ts), [src/client/net/lobbySocket.ts](../src/client/net/lobbySocket.ts), [src/client/net/peerLink.ts](../src/client/net/peerLink.ts), [src/client/render/renderWorld.ts](../src/client/render/renderWorld.ts), [src/client/ui/lobbyScreen.ts](../src/client/ui/lobbyScreen.ts)
- **Imported by:** [src/client/app/main.ts](../src/client/app/main.ts)

### [src/client/app/main.ts](../src/client/app/main.ts)

Browser entry point: loads the styles and starts the app session.

- **Layer:** client/app
- **Exports:** —
- **Imports:** [src/client/app/appSession.ts](../src/client/app/appSession.ts)
- **Imported by:** —

### [src/client/app/viteEnv.d.ts](../src/client/app/viteEnv.d.ts)

Tells TypeScript about Vite features used by the client (e.g. importing .css files).

- **Layer:** client/app
- **Exports:** —
- **Imports:** —
- **Imported by:** —

### [src/client/game/gameState.ts](../src/client/game/gameState.ts)

The room's game state and the rules that change it. Only the host calls gameState_step.

- **Layer:** client/game
- **Exports:** `gameState_create`, `gameState_addPlayer`, `gameState_removePlayer`, `gameState_setInput`, `gameState_step`, `gameState_toSnapshot`, `GameStatePlayer`, `GameState`
- **Imports:** [src/shared/config.ts](../src/shared/config.ts), [src/shared/peerProtocol.ts](../src/shared/peerProtocol.ts), [src/client/game/planetMath.ts](../src/client/game/planetMath.ts)
- **Imported by:** [src/client/app/appSession.ts](../src/client/app/appSession.ts)

### [src/client/game/planetMath.ts](../src/client/game/planetMath.ts)

Small vector math for moving on a sphere. Pure functions, no state, no libraries.

- **Layer:** client/game
- **Exports:** `planetMath_add`, `planetMath_scale`, `planetMath_dot`, `planetMath_cross`, `planetMath_normalize`, `planetMath_rotate`, `planetMath_flatten`, `planetMath_randomDirection`, `PlanetMathVec3`
- **Imports:** [src/shared/peerProtocol.ts](../src/shared/peerProtocol.ts)
- **Imported by:** [src/client/game/gameState.ts](../src/client/game/gameState.ts)

### [src/client/input/inputKeys.ts](../src/client/input/inputKeys.ts)

Keyboard input: tracks pressed keys and turns them into a move/turn intent.

- **Layer:** client/input
- **Exports:** `inputKeys_start`, `inputKeys_read`, `InputKeysIntent`
- **Imports:** —
- **Imported by:** [src/client/app/appSession.ts](../src/client/app/appSession.ts)

### [src/client/net/lobbySocket.ts](../src/client/net/lobbySocket.ts)

WebSocket connection to the lobby server: connect, send typed messages, subscribe to typed messages.

- **Layer:** client/net
- **Exports:** `lobbySocket_connect`, `lobbySocket_send`, `lobbySocket_subscribe`, `LobbySocketHandler`
- **Imports:** [src/shared/config.ts](../src/shared/config.ts), [src/shared/protocol.ts](../src/shared/protocol.ts)
- **Imported by:** [src/client/app/appSession.ts](../src/client/app/appSession.ts), [src/client/net/peerLink.ts](../src/client/net/peerLink.ts)

### [src/client/net/peerLink.ts](../src/client/net/peerLink.ts)

WebRTC links between players in a room: open data channels (via server signaling), send, receive, close.

- **Layer:** client/net
- **Exports:** `peerLink_setEvents`, `peerLink_connectTo`, `peerLink_handleSignal`, `peerLink_send`, `peerLink_broadcast`, `peerLink_close`, `peerLink_closeAll`, `PeerLinkEvents`
- **Imports:** [src/shared/config.ts](../src/shared/config.ts), [src/shared/protocol.ts](../src/shared/protocol.ts), [src/client/net/lobbySocket.ts](../src/client/net/lobbySocket.ts)
- **Imported by:** [src/client/app/appSession.ts](../src/client/app/appSession.ts)

### [src/client/render/renderWorld.ts](../src/client/render/renderWorld.ts)

Draws the planet, the players and the follow camera with Three.js. Reads snapshots; never changes game state.

- **Layer:** client/render
- **Exports:** `renderWorld_create`, `renderWorld_draw`
- **Imports:** [src/shared/config.ts](../src/shared/config.ts), [src/shared/peerProtocol.ts](../src/shared/peerProtocol.ts), `three`
- **Imported by:** [src/client/app/appSession.ts](../src/client/app/appSession.ts)

### [src/client/ui/lobbyScreen.ts](../src/client/ui/lobbyScreen.ts)

The HTML overlay: nickname form, room list, create/join forms, and the in-room bar. Reports clicks via callbacks.

- **Layer:** client/ui
- **Exports:** `lobbyScreen_mount`, `lobbyScreen_showNickname`, `lobbyScreen_showLobby`, `lobbyScreen_showRoom`, `lobbyScreen_setRooms`, `lobbyScreen_showError`, `LobbyScreenActions`
- **Imports:** [src/shared/protocol.ts](../src/shared/protocol.ts)
- **Imported by:** [src/client/app/appSession.ts](../src/client/app/appSession.ts)

### [src/server/lobbyRooms.ts](../src/server/lobbyRooms.ts)

Room registry: create, join, leave, list. Pure data; knows nothing about sockets.

- **Layer:** server
- **Exports:** `lobbyRooms_create`, `lobbyRooms_join`, `lobbyRooms_leave`, `lobbyRooms_list`, `LobbyRoomsRoom`, `LobbyRoomsJoinResult`, `LobbyRoomsLeaveResult`
- **Imports:** [src/shared/config.ts](../src/shared/config.ts), [src/shared/protocol.ts](../src/shared/protocol.ts)
- **Imported by:** [src/server/lobbyServer.ts](../src/server/lobbyServer.ts)

### [src/server/lobbyServer.ts](../src/server/lobbyServer.ts)

Handles each WebSocket client: lobby requests, room membership, and forwarding WebRTC signals.

- **Layer:** server
- **Exports:** `lobbyServer_handleConnection`
- **Imports:** [src/shared/config.ts](../src/shared/config.ts), [src/shared/protocol.ts](../src/shared/protocol.ts), [src/server/lobbyRooms.ts](../src/server/lobbyRooms.ts), `ws`, `node:crypto`
- **Imported by:** [src/server/main.ts](../src/server/main.ts)

### [src/server/main.ts](../src/server/main.ts)

Server entry point: starts the lobby WebSocket (at /ws) and, in production, also serves the game page.

- **Layer:** server
- **Exports:** —
- **Imports:** [src/shared/config.ts](../src/shared/config.ts), [src/server/lobbyServer.ts](../src/server/lobbyServer.ts), [src/server/staticFiles.ts](../src/server/staticFiles.ts), `node:http`, `ws`
- **Imported by:** —

### [src/server/staticFiles.ts](../src/server/staticFiles.ts)

Serves the built game page (the dist/ folder) over HTTP, so one server can host both page and lobby.

- **Layer:** server
- **Exports:** `staticFiles_createHandler`
- **Imports:** `node:fs`, `node:http`, `node:path`
- **Imported by:** [src/server/main.ts](../src/server/main.ts)

### [src/shared/config.ts](../src/shared/config.ts)

Tunable numbers shared by client and server: ports, room size, planet size, speeds.

- **Layer:** shared
- **Exports:** `config_SERVER_PORT`, `config_LOBBY_PATH`, `config_MAX_PLAYERS_PER_ROOM`, `config_ROOM_CODE_LENGTH`, `config_NICKNAME_MAX_LENGTH`, `config_ROOM_NAME_MAX_LENGTH`, `config_TICK_RATE_HZ`, `config_PLANET_RADIUS`, `config_WALK_SPEED`, `config_TURN_SPEED`, `config_ICE_SERVERS`
- **Imports:** —
- **Imported by:** [src/client/app/appSession.ts](../src/client/app/appSession.ts), [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/net/lobbySocket.ts](../src/client/net/lobbySocket.ts), [src/client/net/peerLink.ts](../src/client/net/peerLink.ts), [src/client/render/renderWorld.ts](../src/client/render/renderWorld.ts), [src/server/lobbyRooms.ts](../src/server/lobbyRooms.ts), [src/server/lobbyServer.ts](../src/server/lobbyServer.ts), [src/server/main.ts](../src/server/main.ts)

### [src/shared/peerProtocol.ts](../src/shared/peerProtocol.ts)

Messages between room host and guests over WebRTC data channels. The host is the source of truth.

- **Layer:** shared
- **Exports:** `peerProtocol_encode`, `peerProtocol_decode`, `PeerProtocolVec3`, `PeerProtocolPlayerState`, `PeerProtocolGuestMessage`, `PeerProtocolHostMessage`
- **Imports:** —
- **Imported by:** [src/client/app/appSession.ts](../src/client/app/appSession.ts), [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/planetMath.ts](../src/client/game/planetMath.ts), [src/client/render/renderWorld.ts](../src/client/render/renderWorld.ts)

### [src/shared/protocol.ts](../src/shared/protocol.ts)

Messages between browser and lobby server over WebSocket: lobby actions and WebRTC signaling.

- **Layer:** shared
- **Exports:** `protocol_encode`, `protocol_decode`, `ProtocolPlayerInfo`, `ProtocolRoomSummary`, `ProtocolSignalData`, `ProtocolClientMessage`, `ProtocolServerMessage`
- **Imports:** —
- **Imported by:** [src/client/app/appSession.ts](../src/client/app/appSession.ts), [src/client/net/lobbySocket.ts](../src/client/net/lobbySocket.ts), [src/client/net/peerLink.ts](../src/client/net/peerLink.ts), [src/client/ui/lobbyScreen.ts](../src/client/ui/lobbyScreen.ts), [src/server/lobbyRooms.ts](../src/server/lobbyRooms.ts), [src/server/lobbyServer.ts](../src/server/lobbyServer.ts)
