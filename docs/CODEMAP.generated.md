# Code map (generated)

> **Do not edit by hand.** Produced by `npm run codemap` from the source code and `scripts/layers.json`.
> `npm run check` fails when this file is out of date. For the explanation of *why* things are where they are, read [CODEMAP.md](CODEMAP.md).

## Layers and what each may import

| Layer | Folder | May import layers | May use packages | Purpose |
|---|---|---|---|---|
| shared | `src/shared/` | — | — | Constants and message formats used by both browser and server. |
| server | `src/server/` | shared | ws, node:* | Serves the page and keeps crews (members, host, phase); forwards WebRTC handshakes. Never runs the game. |
| client/game | `src/client/game/` | shared | — | Game rules and state. Pure logic: no DOM, no network, no 3D. |
| client/input | `src/client/input/` | shared | — | Reads keyboard into an intent (move, turn). |
| client/net | `src/client/net/` | shared | — | WebSocket to the server and WebRTC links between crew members. |
| client/render | `src/client/render/` | shared | three | 3D drawing with Three.js. Reads snapshots, changes nothing. |
| client/ui | `src/client/ui/` | shared | — | HTML overlay (start, crew waiting room, flight bar). Shows a given view, reports clicks. |
| client/app | `src/client/app/` | shared, client/game, client/input, client/net, client/render, client/ui | — | Entry point and glue: link/flags, modes, screens, flight loop, peer links. The only client layer that connects the others. |

## File dependency graph

Arrows point from a file to the file it imports.

```mermaid
flowchart LR
  subgraph shared["shared"]
    src_shared_byteBuffer_ts["byteBuffer"]
    src_shared_config_ts["config"]
    src_shared_peerProtocol_ts["peerProtocol"]
    src_shared_protocol_ts["protocol"]
  end
  subgraph server["server"]
    src_server_lobbyRooms_ts["lobbyRooms"]
    src_server_lobbyServer_ts["lobbyServer"]
    src_server_main_ts["main"]
    src_server_serverVersion_ts["serverVersion"]
    src_server_staticFiles_ts["staticFiles"]
  end
  subgraph client_game["client/game"]
    src_client_game_gameControls_ts["gameControls"]
    src_client_game_gameEvents_ts["gameEvents"]
    src_client_game_gameMove_ts["gameMove"]
    src_client_game_gamePause_ts["gamePause"]
    src_client_game_gameRandom_ts["gameRandom"]
    src_client_game_gameRecipes_ts["gameRecipes"]
    src_client_game_gameRules_ts["gameRules"]
    src_client_game_gameSetup_ts["gameSetup"]
    src_client_game_gameState_ts["gameState"]
    src_client_game_gameStep_ts["gameStep"]
    src_client_game_gameSurvival_ts["gameSurvival"]
    src_client_game_gameSync_ts["gameSync"]
    src_client_game_gameView_ts["gameView"]
    src_client_game_gameWorld_ts["gameWorld"]
    src_client_game_hexGrid_ts["hexGrid"]
    src_client_game_thingTypes_ts["thingTypes"]
  end
  subgraph client_input["client/input"]
    src_client_input_inputKeys_ts["inputKeys"]
    src_client_input_inputVoiceKey_ts["inputVoiceKey"]
  end
  subgraph client_net["client/net"]
    src_client_net_lobbySocket_ts["lobbySocket"]
    src_client_net_peerLink_ts["peerLink"]
    src_client_net_voiceEffects_ts["voiceEffects"]
    src_client_net_voiceLink_ts["voiceLink"]
    src_client_net_voiceMic_ts["voiceMic"]
  end
  subgraph client_render["client/render"]
    src_client_render_renderShapes_ts["renderShapes"]
    src_client_render_renderTerrain_ts["renderTerrain"]
    src_client_render_renderThings_ts["renderThings"]
    src_client_render_renderWorld_ts["renderWorld"]
  end
  subgraph client_ui["client/ui"]
    src_client_ui_menuScreen_ts["menuScreen"]
    src_client_ui_voiceButton_ts["voiceButton"]
  end
  subgraph client_app["client/app"]
    src_client_app_appFlight_ts["appFlight"]
    src_client_app_appPeers_ts["appPeers"]
    src_client_app_appSession_ts["appSession"]
    src_client_app_appView_ts["appView"]
    src_client_app_appVoice_ts["appVoice"]
    src_client_app_appVoiceMix_ts["appVoiceMix"]
    src_client_app_localMemory_ts["localMemory"]
    src_client_app_main_ts["main"]
    src_client_app_urlFlags_ts["urlFlags"]
  end
  src_client_app_appFlight_ts --> src_shared_config_ts
  src_client_app_appFlight_ts --> src_shared_peerProtocol_ts
  src_client_app_appFlight_ts --> src_client_game_gameRandom_ts
  src_client_app_appFlight_ts --> src_client_game_gameSetup_ts
  src_client_app_appFlight_ts --> src_client_game_gameState_ts
  src_client_app_appFlight_ts --> src_client_game_gameStep_ts
  src_client_app_appFlight_ts --> src_client_game_gameSync_ts
  src_client_app_appFlight_ts --> src_client_input_inputKeys_ts
  src_client_app_appFlight_ts --> src_client_net_peerLink_ts
  src_client_app_appPeers_ts --> src_shared_protocol_ts
  src_client_app_appPeers_ts --> src_client_net_peerLink_ts
  src_client_app_appSession_ts --> src_shared_config_ts
  src_client_app_appSession_ts --> src_shared_protocol_ts
  src_client_app_appSession_ts --> src_client_input_inputKeys_ts
  src_client_app_appSession_ts --> src_client_net_lobbySocket_ts
  src_client_app_appSession_ts --> src_client_net_peerLink_ts
  src_client_app_appSession_ts --> src_client_render_renderWorld_ts
  src_client_app_appSession_ts --> src_client_ui_menuScreen_ts
  src_client_app_appSession_ts --> src_client_app_appFlight_ts
  src_client_app_appSession_ts --> src_client_app_appPeers_ts
  src_client_app_appSession_ts --> src_client_app_appView_ts
  src_client_app_appSession_ts --> src_client_app_appVoice_ts
  src_client_app_appSession_ts --> src_client_app_localMemory_ts
  src_client_app_appSession_ts --> src_client_app_urlFlags_ts
  src_client_app_appView_ts --> src_shared_config_ts
  src_client_app_appView_ts --> src_client_game_gameState_ts
  src_client_app_appView_ts --> src_client_game_gameView_ts
  src_client_app_appView_ts --> src_client_render_renderWorld_ts
  src_client_app_appView_ts --> src_client_app_appFlight_ts
  src_client_app_appVoice_ts --> src_shared_protocol_ts
  src_client_app_appVoice_ts --> src_client_input_inputVoiceKey_ts
  src_client_app_appVoice_ts --> src_client_net_lobbySocket_ts
  src_client_app_appVoice_ts --> src_client_net_voiceEffects_ts
  src_client_app_appVoice_ts --> src_client_net_voiceLink_ts
  src_client_app_appVoice_ts --> src_client_net_voiceMic_ts
  src_client_app_appVoice_ts --> src_client_ui_voiceButton_ts
  src_client_app_appVoice_ts --> src_client_app_appFlight_ts
  src_client_app_appVoice_ts --> src_client_app_appVoiceMix_ts
  src_client_app_appVoiceMix_ts --> src_client_game_gameState_ts
  src_client_app_appVoiceMix_ts --> src_client_net_voiceEffects_ts
  src_client_app_main_ts --> src_client_app_appSession_ts
  src_client_game_gameControls_ts --> src_shared_peerProtocol_ts
  src_client_game_gameControls_ts --> src_client_game_gameState_ts
  src_client_game_gameControls_ts --> src_client_game_gameMove_ts
  src_client_game_gameEvents_ts --> src_shared_peerProtocol_ts
  src_client_game_gameMove_ts --> src_shared_config_ts
  src_client_game_gameMove_ts --> src_shared_peerProtocol_ts
  src_client_game_gameMove_ts --> src_client_game_gameState_ts
  src_client_game_gameMove_ts --> src_client_game_hexGrid_ts
  src_client_game_gameMove_ts --> src_client_game_thingTypes_ts
  src_client_game_gamePause_ts --> src_client_game_gameState_ts
  src_client_game_gameRules_ts --> src_client_game_gameState_ts
  src_client_game_gameRules_ts --> src_client_game_gameEvents_ts
  src_client_game_gameRules_ts --> src_client_game_gameRecipes_ts
  src_client_game_gameRules_ts --> src_client_game_hexGrid_ts
  src_client_game_gameRules_ts --> src_client_game_thingTypes_ts
  src_client_game_gameSetup_ts --> src_shared_peerProtocol_ts
  src_client_game_gameSetup_ts --> src_client_game_gameState_ts
  src_client_game_gameSetup_ts --> src_client_game_gameWorld_ts
  src_client_game_gameState_ts --> src_shared_config_ts
  src_client_game_gameState_ts --> src_shared_peerProtocol_ts
  src_client_game_gameState_ts --> src_client_game_hexGrid_ts
  src_client_game_gameState_ts --> src_client_game_thingTypes_ts
  src_client_game_gameStep_ts --> src_shared_config_ts
  src_client_game_gameStep_ts --> src_client_game_gameState_ts
  src_client_game_gameStep_ts --> src_client_game_gameControls_ts
  src_client_game_gameStep_ts --> src_client_game_gameEvents_ts
  src_client_game_gameStep_ts --> src_client_game_gameMove_ts
  src_client_game_gameStep_ts --> src_client_game_gameRules_ts
  src_client_game_gameStep_ts --> src_client_game_gameSurvival_ts
  src_client_game_gameStep_ts --> src_client_game_gamePause_ts
  src_client_game_gameSurvival_ts --> src_client_game_gameState_ts
  src_client_game_gameSync_ts --> src_shared_config_ts
  src_client_game_gameSync_ts --> src_shared_peerProtocol_ts
  src_client_game_gameSync_ts --> src_client_game_gameState_ts
  src_client_game_gameSync_ts --> src_client_game_gameEvents_ts
  src_client_game_gameSync_ts --> src_client_game_gameSetup_ts
  src_client_game_gameView_ts --> src_client_game_gameState_ts
  src_client_game_gameView_ts --> src_client_game_hexGrid_ts
  src_client_game_gameView_ts --> src_client_game_thingTypes_ts
  src_client_game_gameWorld_ts --> src_shared_config_ts
  src_client_game_gameWorld_ts --> src_client_game_gameState_ts
  src_client_game_gameWorld_ts --> src_client_game_gameRandom_ts
  src_client_game_gameWorld_ts --> src_client_game_hexGrid_ts
  src_client_game_gameWorld_ts --> src_client_game_thingTypes_ts
  src_client_input_inputKeys_ts --> src_shared_peerProtocol_ts
  src_client_net_lobbySocket_ts --> src_shared_config_ts
  src_client_net_lobbySocket_ts --> src_shared_protocol_ts
  src_client_net_peerLink_ts --> src_shared_config_ts
  src_client_net_peerLink_ts --> src_shared_protocol_ts
  src_client_net_peerLink_ts --> src_client_net_lobbySocket_ts
  src_client_net_voiceLink_ts --> src_shared_config_ts
  src_client_net_voiceLink_ts --> src_shared_protocol_ts
  src_client_net_voiceLink_ts --> src_client_net_lobbySocket_ts
  src_client_render_renderThings_ts --> src_client_render_renderShapes_ts
  src_client_render_renderThings_ts --> src_client_render_renderTerrain_ts
  src_client_render_renderWorld_ts --> src_client_render_renderShapes_ts
  src_client_render_renderWorld_ts --> src_client_render_renderTerrain_ts
  src_client_render_renderWorld_ts --> src_client_render_renderThings_ts
  src_client_ui_menuScreen_ts --> src_shared_config_ts
  src_server_lobbyRooms_ts --> src_shared_config_ts
  src_server_lobbyRooms_ts --> src_shared_protocol_ts
  src_server_lobbyServer_ts --> src_shared_config_ts
  src_server_lobbyServer_ts --> src_shared_protocol_ts
  src_server_lobbyServer_ts --> src_server_lobbyRooms_ts
  src_server_main_ts --> src_shared_config_ts
  src_server_main_ts --> src_server_lobbyServer_ts
  src_server_main_ts --> src_server_serverVersion_ts
  src_server_main_ts --> src_server_staticFiles_ts
  src_shared_peerProtocol_ts --> src_shared_byteBuffer_ts
```

## Files

### [src/client/app/appFlight.ts](../src/client/app/appFlight.ts)

The running flight in this browser: the host simulates and broadcasts, a guest keeps a copy and sends keys; handover.

- **Layer:** client/app
- **Exports:** `appFlight_isRunning`, `appFlight_state`, `appFlight_myId`, `appFlight_isHost`, `appFlight_blockKeys`, `appFlight_startAsHost`, `appFlight_startAsGuest`, `appFlight_setHost`, `appFlight_setIdle`, `appFlight_onPeerOpen`, `appFlight_onPeerMessage`, `appFlight_onPeerClosed`, `appFlight_takeEvents`, `appFlight_stop`, `AppFlightPlayer`, `AppFlightOptions`
- **Imports:** [src/shared/config.ts](../src/shared/config.ts), [src/shared/peerProtocol.ts](../src/shared/peerProtocol.ts), [src/client/game/gameRandom.ts](../src/client/game/gameRandom.ts), [src/client/game/gameSetup.ts](../src/client/game/gameSetup.ts), [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameStep.ts](../src/client/game/gameStep.ts), [src/client/game/gameSync.ts](../src/client/game/gameSync.ts), [src/client/input/inputKeys.ts](../src/client/input/inputKeys.ts), [src/client/net/peerLink.ts](../src/client/net/peerLink.ts)
- **Imported by:** [src/client/app/appSession.ts](../src/client/app/appSession.ts), [src/client/app/appView.ts](../src/client/app/appView.ts), [src/client/app/appVoice.ts](../src/client/app/appVoice.ts)

### [src/client/app/appPeers.ts](../src/client/app/appPeers.ts)

Keeps WebRTC links matching the crew: the host links to every online member, a guest only to the host.

- **Layer:** client/app
- **Exports:** `appPeers_sync`, `appPeers_acceptsSignal`
- **Imports:** [src/shared/protocol.ts](../src/shared/protocol.ts), [src/client/net/peerLink.ts](../src/client/net/peerLink.ts)
- **Imported by:** [src/client/app/appSession.ts](../src/client/app/appSession.ts)

### [src/client/app/appSession.ts](../src/client/app/appSession.ts)

Glue: reads the link, handles menu clicks and server messages, and decides what screen and flight to run.

- **Layer:** client/app
- **Exports:** `appSession_start`
- **Imports:** [src/shared/config.ts](../src/shared/config.ts), [src/shared/protocol.ts](../src/shared/protocol.ts), [src/client/input/inputKeys.ts](../src/client/input/inputKeys.ts), [src/client/net/lobbySocket.ts](../src/client/net/lobbySocket.ts), [src/client/net/peerLink.ts](../src/client/net/peerLink.ts), [src/client/render/renderWorld.ts](../src/client/render/renderWorld.ts), [src/client/ui/menuScreen.ts](../src/client/ui/menuScreen.ts), [src/client/app/appFlight.ts](../src/client/app/appFlight.ts), [src/client/app/appPeers.ts](../src/client/app/appPeers.ts), [src/client/app/appView.ts](../src/client/app/appView.ts), [src/client/app/appVoice.ts](../src/client/app/appVoice.ts), [src/client/app/localMemory.ts](../src/client/app/localMemory.ts), [src/client/app/urlFlags.ts](../src/client/app/urlFlags.ts)
- **Imported by:** [src/client/app/main.ts](../src/client/app/main.ts)

### [src/client/app/appView.ts](../src/client/app/appView.ts)

Feeds the renderer: turns the flight's state into the plain scene/frame data render expects; resets on a new world.

- **Layer:** client/app
- **Exports:** `appView_frame`
- **Imports:** [src/shared/config.ts](../src/shared/config.ts), [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameView.ts](../src/client/game/gameView.ts), [src/client/render/renderWorld.ts](../src/client/render/renderWorld.ts), [src/client/app/appFlight.ts](../src/client/app/appFlight.ts)
- **Imported by:** [src/client/app/appSession.ts](../src/client/app/appSession.ts)

### [src/client/app/appVoice.ts](../src/client/app/appVoice.ts)

Glue for the crew voice call: mesh links follow the crew, microphone, mute, and per-speaker effects from the game.

- **Layer:** client/app
- **Exports:** `appVoice_start`, `appVoice_leave`, `appVoice_setInterference`, `appVoice_toggleMute`
- **Imports:** [src/shared/protocol.ts](../src/shared/protocol.ts), [src/client/input/inputVoiceKey.ts](../src/client/input/inputVoiceKey.ts), [src/client/net/lobbySocket.ts](../src/client/net/lobbySocket.ts), [src/client/net/voiceEffects.ts](../src/client/net/voiceEffects.ts), [src/client/net/voiceLink.ts](../src/client/net/voiceLink.ts), [src/client/net/voiceMic.ts](../src/client/net/voiceMic.ts), [src/client/ui/voiceButton.ts](../src/client/ui/voiceButton.ts), [src/client/app/appFlight.ts](../src/client/app/appFlight.ts), [src/client/app/appVoiceMix.ts](../src/client/app/appVoiceMix.ts)
- **Imported by:** [src/client/app/appSession.ts](../src/client/app/appSession.ts)

### [src/client/app/appVoiceMix.ts](../src/client/app/appVoiceMix.ts)

Decides how one crew member's voice sounds to this listener, from the game state copy every browser has.

- **Layer:** client/app
- **Exports:** `appVoiceMix_NEAR_CELLS`, `appVoiceMix_FAR_CELLS`, `appVoiceMix_PLAIN`, `appVoiceMix_params`, `appVoiceMix_cellsApart`
- **Imports:** [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/net/voiceEffects.ts](../src/client/net/voiceEffects.ts)
- **Imported by:** [src/client/app/appVoice.ts](../src/client/app/appVoice.ts)

### [src/client/app/localMemory.ts](../src/client/app/localMemory.ts)

What this browser remembers between visits (localStorage/sessionStorage): last nickname and crew rejoin tokens.

- **Layer:** client/app
- **Exports:** `localMemory_getNickname`, `localMemory_setNickname`, `localMemory_getRejoinToken`, `localMemory_setRejoinToken`
- **Imports:** —
- **Imported by:** [src/client/app/appSession.ts](../src/client/app/appSession.ts)

### [src/client/app/main.ts](../src/client/app/main.ts)

Browser entry point: loads the styles and starts the app session.

- **Layer:** client/app
- **Exports:** —
- **Imports:** [src/client/app/appSession.ts](../src/client/app/appSession.ts)
- **Imported by:** —

### [src/client/app/urlFlags.ts](../src/client/app/urlFlags.ts)

Reads the page address (room link and test flags) and keeps it in sync with what the player is doing.

- **Layer:** client/app
- **Exports:** `urlFlags_read`, `urlFlags_roomLink`, `urlFlags_setPlace`, `UrlFlags`
- **Imports:** —
- **Imported by:** [src/client/app/appSession.ts](../src/client/app/appSession.ts)

### [src/client/app/viteEnv.d.ts](../src/client/app/viteEnv.d.ts)

Tells TypeScript about Vite features used by the client (e.g. importing .css files).

- **Layer:** client/app
- **Exports:** —
- **Imports:** —
- **Imported by:** —

### [src/client/game/gameControls.ts](../src/client/game/gameControls.ts)

A player's hand and jump keys turned into actions: gestures (tap, throw, drop), grab, use, punch, unpack/pack, helmet.

- **Layer:** client/game
- **Exports:** `gameControls_apply`
- **Imports:** [src/shared/peerProtocol.ts](../src/shared/peerProtocol.ts), [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameMove.ts](../src/client/game/gameMove.ts)
- **Imported by:** [src/client/game/gameStep.ts](../src/client/game/gameStep.ts)

### [src/client/game/gameEvents.ts](../src/client/game/gameEvents.ts)

Kinds of one-time events (sent reliably to guests) and how to say them in a short line for the HUD log.

- **Layer:** client/game
- **Exports:** `gameEvents_KIND`, `gameEvents_describe`
- **Imports:** [src/shared/peerProtocol.ts](../src/shared/peerProtocol.ts)
- **Imported by:** [src/client/game/gameRules.ts](../src/client/game/gameRules.ts), [src/client/game/gameStep.ts](../src/client/game/gameStep.ts), [src/client/game/gameSync.ts](../src/client/game/gameSync.ts)

### [src/client/game/gameMove.ts](../src/client/game/gameMove.ts)

Movement rules on the grid: turning in steps, hopping cell to cell, jumping and falling. Integers only.

- **Layer:** client/game
- **Exports:** `gameMove_offset`, `gameMove_walk`, `gameMove_hop`, `gameMove_jump`, `gameMove_grounded`, `gameMove_fall`
- **Imports:** [src/shared/config.ts](../src/shared/config.ts), [src/shared/peerProtocol.ts](../src/shared/peerProtocol.ts), [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/hexGrid.ts](../src/client/game/hexGrid.ts), [src/client/game/thingTypes.ts](../src/client/game/thingTypes.ts)
- **Imported by:** [src/client/game/gameControls.ts](../src/client/game/gameControls.ts), [src/client/game/gameStep.ts](../src/client/game/gameStep.ts)

### [src/client/game/gamePause.ts](../src/client/game/gamePause.ts)

Pause and ready: anyone pauses (P); every online player marks ready; all ready -> the game continues.

- **Layer:** client/game
- **Exports:** `gamePause_tick`
- **Imports:** [src/client/game/gameState.ts](../src/client/game/gameState.ts)
- **Imported by:** [src/client/game/gameStep.ts](../src/client/game/gameStep.ts)

### [src/client/game/gameRandom.ts](../src/client/game/gameRandom.ts)

The world's random lookup: random(seed, tick, thingId, purpose). No hidden state, so saves and prediction stay exact.

- **Layer:** client/game
- **Exports:** `gameRandom_PURPOSE`, `gameRandom_int`, `gameRandom_below`, `gameRandom_range`, `gameRandom_newSeed`
- **Imports:** —
- **Imported by:** [src/client/app/appFlight.ts](../src/client/app/appFlight.ts), [src/client/game/gameWorld.ts](../src/client/game/gameWorld.ts)

### [src/client/game/gameRecipes.ts](../src/client/game/gameRecipes.ts)

Fusion and crafting recipes: which things turn into what. Data only; gameRules.ts applies them.

- **Layer:** client/game
- **Exports:** `gameRecipes_FUSIONS`, `gameRecipes_CRAFTS`, `gameRecipes_fusion`, `gameRecipes_craft`, `GameRecipesFusion`, `GameRecipesCraft`
- **Imports:** —
- **Imported by:** [src/client/game/gameRules.ts](../src/client/game/gameRules.ts)

### [src/client/game/gameRules.ts](../src/client/game/gameRules.ts)

Rules every thing shares: damage, death (turning into its death result), fusion when things meet, crafting.

- **Layer:** client/game
- **Exports:** `gameRules_damage`, `gameRules_kill`, `gameRules_removeThing`, `gameRules_tryFusion`, `gameRules_craft`, `gameRules_worldCell`
- **Imports:** [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameEvents.ts](../src/client/game/gameEvents.ts), [src/client/game/gameRecipes.ts](../src/client/game/gameRecipes.ts), [src/client/game/hexGrid.ts](../src/client/game/hexGrid.ts), [src/client/game/thingTypes.ts](../src/client/game/thingTypes.ts)
- **Imported by:** [src/client/game/gameStep.ts](../src/client/game/gameStep.ts)

### [src/client/game/gameSetup.ts](../src/client/game/gameSetup.ts)

Starts a flight's state: the world base from the seed (ground, generated types) and, for a new flight, its things and crew.

- **Layer:** client/game
- **Exports:** `gameSetup_base`, `gameSetup_new`, `GameSetupPlayer`
- **Imports:** [src/shared/peerProtocol.ts](../src/shared/peerProtocol.ts), [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameWorld.ts](../src/client/game/gameWorld.ts)
- **Imported by:** [src/client/app/appFlight.ts](../src/client/app/appFlight.ts), [src/client/game/gameSync.ts](../src/client/game/gameSync.ts)

### [src/client/game/gameState.ts](../src/client/game/gameState.ts)

The flight's game state (integers only) and the basic operations every rule uses: spawn, remove, move, stack.

- **Layer:** client/game
- **Exports:** `gameState_SLOT`, `gameState_create`, `gameState_cellKey`, `gameState_spawn`, `gameState_newSuit`, `gameState_remove`, `gameState_moveTo`, `gameState_setHolder`, `gameState_at`, `gameState_heldBy`, `gameState_inSlot`, `gameState_groundAt`, `gameState_blocked`, `gameState_event`, `gameState_reindex`, `gameState_playerThing`, `GameStateThing`, `GameStateSuit`, `GameStatePlayer`, `GameState`
- **Imports:** [src/shared/config.ts](../src/shared/config.ts), [src/shared/peerProtocol.ts](../src/shared/peerProtocol.ts), [src/client/game/hexGrid.ts](../src/client/game/hexGrid.ts), [src/client/game/thingTypes.ts](../src/client/game/thingTypes.ts)
- **Imported by:** [src/client/app/appFlight.ts](../src/client/app/appFlight.ts), [src/client/app/appView.ts](../src/client/app/appView.ts), [src/client/app/appVoiceMix.ts](../src/client/app/appVoiceMix.ts), [src/client/game/gameControls.ts](../src/client/game/gameControls.ts), [src/client/game/gameMove.ts](../src/client/game/gameMove.ts), [src/client/game/gamePause.ts](../src/client/game/gamePause.ts), [src/client/game/gameRules.ts](../src/client/game/gameRules.ts), [src/client/game/gameSetup.ts](../src/client/game/gameSetup.ts), [src/client/game/gameStep.ts](../src/client/game/gameStep.ts), [src/client/game/gameSurvival.ts](../src/client/game/gameSurvival.ts), [src/client/game/gameSync.ts](../src/client/game/gameSync.ts), [src/client/game/gameView.ts](../src/client/game/gameView.ts), [src/client/game/gameWorld.ts](../src/client/game/gameWorld.ts)

### [src/client/game/gameStep.ts](../src/client/game/gameStep.ts)

One game tick (host only): players' keys -> controls and walking, gravity, survival, then remember the keys.

- **Layer:** client/game
- **Exports:** `gameStep_tick`
- **Imports:** [src/shared/config.ts](../src/shared/config.ts), [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameControls.ts](../src/client/game/gameControls.ts), [src/client/game/gameEvents.ts](../src/client/game/gameEvents.ts), [src/client/game/gameMove.ts](../src/client/game/gameMove.ts), [src/client/game/gameRules.ts](../src/client/game/gameRules.ts), [src/client/game/gameSurvival.ts](../src/client/game/gameSurvival.ts), [src/client/game/gamePause.ts](../src/client/game/gamePause.ts)
- **Imported by:** [src/client/app/appFlight.ts](../src/client/app/appFlight.ts)

### [src/client/game/gameSurvival.ts](../src/client/game/gameSurvival.ts)

Survival meters every tick: oxygen, feeding, battery, temperature, radiation; suit breaks; out of oxygen.

- **Layer:** client/game
- **Exports:** `gameSurvival_tick`
- **Imports:** [src/client/game/gameState.ts](../src/client/game/gameState.ts)
- **Imported by:** [src/client/game/gameStep.ts](../src/client/game/gameStep.ts)

### [src/client/game/gameSync.ts](../src/client/game/gameSync.ts)

State <-> network: the host builds keyframes and motion (only what changed); a guest applies them to its copy.

- **Layer:** client/game
- **Exports:** `gameSync_tracker`, `gameSync_replica`, `gameSync_keyframe`, `gameSync_motion`, `gameSync_fromKeyframe`, `gameSync_applyMotion`, `gameSync_applyEvents`, `GameSyncTracker`, `GameSyncReplica`
- **Imports:** [src/shared/config.ts](../src/shared/config.ts), [src/shared/peerProtocol.ts](../src/shared/peerProtocol.ts), [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameEvents.ts](../src/client/game/gameEvents.ts), [src/client/game/gameSetup.ts](../src/client/game/gameSetup.ts)
- **Imported by:** [src/client/app/appFlight.ts](../src/client/app/appFlight.ts)

### [src/client/game/gameView.ts](../src/client/game/gameView.ts)

What to draw, as plain data for the renderer: the grid once, then every visible thing each frame. No rules here.

- **Layer:** client/game
- **Exports:** `gameView_world`, `gameView_things`, `GameViewWorld`, `GameViewThing`
- **Imports:** [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/hexGrid.ts](../src/client/game/hexGrid.ts), [src/client/game/thingTypes.ts](../src/client/game/thingTypes.ts)
- **Imported by:** [src/client/app/appView.ts](../src/client/app/appView.ts)

### [src/client/game/gameWorld.ts](../src/client/game/gameWorld.ts)

Fills a new flight's planet from the seed (landmarks, loose things, the ship) and places astronauts with their suits.

- **Layer:** client/game
- **Exports:** `gameWorld_FULL`, `gameWorld_populate`, `gameWorld_addAstronaut`, `gameWorld_equip`
- **Imports:** [src/shared/config.ts](../src/shared/config.ts), [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameRandom.ts](../src/client/game/gameRandom.ts), [src/client/game/hexGrid.ts](../src/client/game/hexGrid.ts), [src/client/game/thingTypes.ts](../src/client/game/thingTypes.ts)
- **Imported by:** [src/client/game/gameSetup.ts](../src/client/game/gameSetup.ts)

### [src/client/game/hexGrid.ts](../src/client/game/hexGrid.ts)

The hex grid on an icosphere: cells (one per vertex), neighbor tables, 24-step directions and hops. Integer tables only.

- **Layer:** client/game
- **Exports:** `hexGrid_SCALE`, `hexGrid_STEPS`, `hexGrid_get`, `hexGrid_neighborAngle`, `hexGrid_slotOf`, `hexGrid_closestSlot`, `hexGrid_carryFacing`, `hexGrid_wrap`, `hexGrid_angleDistance`, `hexGrid_distance2`, `hexGrid_ring`, `hexGrid_nearestCell`, `HexGrid`
- **Imports:** —
- **Imported by:** [src/client/game/gameMove.ts](../src/client/game/gameMove.ts), [src/client/game/gameRules.ts](../src/client/game/gameRules.ts), [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameView.ts](../src/client/game/gameView.ts), [src/client/game/gameWorld.ts](../src/client/game/gameWorld.ts)

### [src/client/game/thingTypes.ts](../src/client/game/thingTypes.ts)

The fixed thing types (astronaut, rock, dust, tank…): one row of numbers each. Every behavior is a parameter here.

- **Layer:** client/game
- **Exports:** `thingTypes_FIXED`, `thingTypes_get`, `thingTypes_id`, `thingTypes_count`, `thingTypes_setGenerated`, `thingTypes_defaults`, `ThingTypesSize`, `ThingTypesHeldAction`, `ThingTypesDef`
- **Imports:** —
- **Imported by:** [src/client/game/gameMove.ts](../src/client/game/gameMove.ts), [src/client/game/gameRules.ts](../src/client/game/gameRules.ts), [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameView.ts](../src/client/game/gameView.ts), [src/client/game/gameWorld.ts](../src/client/game/gameWorld.ts)

### [src/client/input/inputKeys.ts](../src/client/input/inputKeys.ts)

Keyboard input: tracks pressed keys and turns them into the `keys` bitmask through the player's bindings.

- **Layer:** client/input
- **Exports:** `inputKeys_DEFAULT_BINDINGS`, `inputKeys_start`, `inputKeys_setBindings`, `inputKeys_bindings`, `inputKeys_captureNext`, `inputKeys_read`, `InputKeysBindings`
- **Imports:** [src/shared/peerProtocol.ts](../src/shared/peerProtocol.ts)
- **Imported by:** [src/client/app/appFlight.ts](../src/client/app/appFlight.ts), [src/client/app/appSession.ts](../src/client/app/appSession.ts)

### [src/client/input/inputVoiceKey.ts](../src/client/input/inputVoiceKey.ts)

The microphone mute key (M): reports each press. Kept out of the game keys: it never reaches the game state.

- **Layer:** client/input
- **Exports:** `inputVoiceKey_CODE`, `inputVoiceKey_start`
- **Imports:** —
- **Imported by:** [src/client/app/appVoice.ts](../src/client/app/appVoice.ts)

### [src/client/net/lobbySocket.ts](../src/client/net/lobbySocket.ts)

WebSocket connection to the lobby server: connect on demand, send typed messages, subscribe to typed messages.

- **Layer:** client/net
- **Exports:** `lobbySocket_connect`, `lobbySocket_send`, `lobbySocket_subscribe`, `LobbySocketHandler`
- **Imports:** [src/shared/config.ts](../src/shared/config.ts), [src/shared/protocol.ts](../src/shared/protocol.ts)
- **Imported by:** [src/client/app/appSession.ts](../src/client/app/appSession.ts), [src/client/app/appVoice.ts](../src/client/app/appVoice.ts), [src/client/net/peerLink.ts](../src/client/net/peerLink.ts), [src/client/net/voiceLink.ts](../src/client/net/voiceLink.ts)

### [src/client/net/peerLink.ts](../src/client/net/peerLink.ts)

WebRTC links between crew members: a fast (unreliable) and a reliable data channel each, binary; send, receive, close.

- **Layer:** client/net
- **Exports:** `peerLink_setEvents`, `peerLink_connectTo`, `peerLink_handleSignal`, `peerLink_send`, `peerLink_broadcast`, `peerLink_isOpen`, `peerLink_close`, `peerLink_peerIds`, `peerLink_closeAll`, `PeerLinkEvents`
- **Imports:** [src/shared/config.ts](../src/shared/config.ts), [src/shared/protocol.ts](../src/shared/protocol.ts), [src/client/net/lobbySocket.ts](../src/client/net/lobbySocket.ts)
- **Imported by:** [src/client/app/appFlight.ts](../src/client/app/appFlight.ts), [src/client/app/appPeers.ts](../src/client/app/appPeers.ts), [src/client/app/appSession.ts](../src/client/app/appSession.ts)

### [src/client/net/voiceEffects.ts](../src/client/net/voiceEffects.ts)

Plays each remote member's voice through its own Web Audio chain: distortion, lowpass, jitter, volume.

- **Layer:** client/net
- **Exports:** `voiceEffects_resume`, `voiceEffects_attach`, `voiceEffects_set`, `voiceEffects_detach`, `voiceEffects_detachAll`, `voiceEffects_peerIds`, `VoiceEffectsParams`
- **Imports:** —
- **Imported by:** [src/client/app/appVoice.ts](../src/client/app/appVoice.ts), [src/client/app/appVoiceMix.ts](../src/client/app/appVoiceMix.ts)

### [src/client/net/voiceLink.ts](../src/client/net/voiceLink.ts)

Audio-only WebRTC mesh: one peer connection per pair of crew members, carrying each one's microphone.

- **Layer:** client/net
- **Exports:** `voiceLink_setEvents`, `voiceLink_setMic`, `voiceLink_sync`, `voiceLink_handleSignal`, `voiceLink_close`, `voiceLink_closeAll`, `voiceLink_peerIds`, `VoiceLinkEvents`
- **Imports:** [src/shared/config.ts](../src/shared/config.ts), [src/shared/protocol.ts](../src/shared/protocol.ts), [src/client/net/lobbySocket.ts](../src/client/net/lobbySocket.ts)
- **Imported by:** [src/client/app/appVoice.ts](../src/client/app/appVoice.ts)

### [src/client/net/voiceMic.ts](../src/client/net/voiceMic.ts)

This browser's microphone: asked for once, mutable; a missing or refused microphone is a quiet null.

- **Layer:** client/net
- **Exports:** `voiceMic_get`, `voiceMic_setMuted`, `voiceMic_isMuted`, `voiceMic_available`
- **Imports:** —
- **Imported by:** [src/client/app/appVoice.ts](../src/client/app/appVoice.ts)

### [src/client/render/renderShapes.ts](../src/client/render/renderShapes.ts)

Low-poly meshes for each thing type (and generated species from their look numbers). Built once per type, then cloned.

- **Layer:** client/render
- **Exports:** `renderShapes_material`, `renderShapes_build`, `renderShapes_astronaut`, `RenderShapesLook`
- **Imports:** `three`
- **Imported by:** [src/client/render/renderThings.ts](../src/client/render/renderThings.ts), [src/client/render/renderWorld.ts](../src/client/render/renderWorld.ts)

### [src/client/render/renderTerrain.ts](../src/client/render/renderTerrain.ts)

The planet's ground drawn from the grid: one vertex per cell, the icosphere's triangles, colors per material and height.

- **Layer:** client/render
- **Exports:** `renderTerrain_cellDirection`, `renderTerrain_build`, `RenderTerrainInput`
- **Imports:** `three`
- **Imported by:** [src/client/render/renderThings.ts](../src/client/render/renderThings.ts), [src/client/render/renderWorld.ts](../src/client/render/renderWorld.ts)

### [src/client/render/renderThings.ts](../src/client/render/renderThings.ts)

Keeps one 3D object per visible thing and slides it smoothly from cell to cell and step to step.

- **Layer:** client/render
- **Exports:** `renderThings_init`, `renderThings_setLooks`, `renderThings_get`, `renderThings_update`, `renderThings_transform`, `renderThings_setFirstNeighbors`, `RenderThingsThing`
- **Imports:** [src/client/render/renderShapes.ts](../src/client/render/renderShapes.ts), [src/client/render/renderTerrain.ts](../src/client/render/renderTerrain.ts), `three`
- **Imported by:** [src/client/render/renderWorld.ts](../src/client/render/renderWorld.ts)

### [src/client/render/renderWorld.ts](../src/client/render/renderWorld.ts)

The renderer's whole contract: set up, set the planet scene, draw a frame (things, follow camera, sky). Plain data in.

- **Layer:** client/render
- **Exports:** `renderWorld_create`, `renderWorld_setScene`, `renderWorld_draw`, `RenderWorldVec3`, `RenderWorldScene`, `RenderWorldSky`, `RenderWorldFrame`, `RenderWorldThing`
- **Imports:** [src/client/render/renderShapes.ts](../src/client/render/renderShapes.ts), [src/client/render/renderTerrain.ts](../src/client/render/renderTerrain.ts), [src/client/render/renderThings.ts](../src/client/render/renderThings.ts), `three`
- **Imported by:** [src/client/app/appSession.ts](../src/client/app/appSession.ts), [src/client/app/appView.ts](../src/client/app/appView.ts)

### [src/client/ui/menuScreen.ts](../src/client/ui/menuScreen.ts)

The HTML overlay: start screen, crew waiting room, in-flight bar, messages. Shows what it is given; reports clicks.

- **Layer:** client/ui
- **Exports:** `menuScreen_mount`, `menuScreen_showStart`, `menuScreen_showCrew`, `menuScreen_showFlight`, `menuScreen_showMessage`, `MenuScreenActions`, `MenuScreenMember`, `MenuScreenCrewView`, `MenuScreenFlightView`
- **Imports:** [src/shared/config.ts](../src/shared/config.ts)
- **Imported by:** [src/client/app/appSession.ts](../src/client/app/appSession.ts)

### [src/client/ui/voiceButton.ts](../src/client/ui/voiceButton.ts)

The small microphone button (bottom-left corner): shows mic on / muted / no mic; reports clicks.

- **Layer:** client/ui
- **Exports:** `voiceButton_mount`, `voiceButton_show`, `VoiceButtonView`
- **Imports:** —
- **Imported by:** [src/client/app/appVoice.ts](../src/client/app/appVoice.ts)

### [src/server/lobbyRooms.ts](../src/server/lobbyRooms.ts)

Crew rooms as pure data: members, host, phase, joining, leaving, rejoining. Knows nothing about sockets or time.

- **Layer:** server
- **Exports:** `lobbyRooms_create`, `lobbyRooms_get`, `lobbyRooms_join`, `lobbyRooms_setName`, `lobbyRooms_leave`, `lobbyRooms_disconnect`, `lobbyRooms_makeHost`, `lobbyRooms_takeOff`, `lobbyRooms_endFlight`, `lobbyRooms_sweep`, `lobbyRooms_toProtocol`, `LobbyRoomsMember`, `LobbyRoomsRoom`, `LobbyRoomsJoinResult`
- **Imports:** [src/shared/config.ts](../src/shared/config.ts), [src/shared/protocol.ts](../src/shared/protocol.ts), `node:crypto`
- **Imported by:** [src/server/lobbyServer.ts](../src/server/lobbyServer.ts)

### [src/server/lobbyServer.ts](../src/server/lobbyServer.ts)

Handles each WebSocket connection: crew requests, sending crew state to members, forwarding WebRTC signals.

- **Layer:** server
- **Exports:** `lobbyServer_handleConnection`, `lobbyServer_startHousekeeping`
- **Imports:** [src/shared/config.ts](../src/shared/config.ts), [src/shared/protocol.ts](../src/shared/protocol.ts), [src/server/lobbyRooms.ts](../src/server/lobbyRooms.ts), `ws`
- **Imported by:** [src/server/main.ts](../src/server/main.ts)

### [src/server/main.ts](../src/server/main.ts)

Server entry point: serves the game page (dist/), /version.json and the lobby WebSocket (/ws) on one port.

- **Layer:** server
- **Exports:** —
- **Imports:** [src/shared/config.ts](../src/shared/config.ts), [src/server/lobbyServer.ts](../src/server/lobbyServer.ts), [src/server/serverVersion.ts](../src/server/serverVersion.ts), [src/server/staticFiles.ts](../src/server/staticFiles.ts), `node:http`, `ws`
- **Imported by:** —

### [src/server/serverVersion.ts](../src/server/serverVersion.ts)

Which code version this server runs (git commit), served at /version.json so the dev status page can tell what is live.

- **Layer:** server
- **Exports:** `serverVersion_handle`, `ServerVersionInfo`
- **Imports:** `node:child_process`, `node:http`
- **Imported by:** [src/server/main.ts](../src/server/main.ts)

### [src/server/staticFiles.ts](../src/server/staticFiles.ts)

Serves the built game page (the dist/ folder) over HTTP, so one server can host both page and lobby.

- **Layer:** server
- **Exports:** `staticFiles_createHandler`
- **Imports:** `node:fs`, `node:http`, `node:path`
- **Imported by:** [src/server/main.ts](../src/server/main.ts)

### [src/shared/byteBuffer.ts](../src/shared/byteBuffer.ts)

Compact binary writing/reading: variable-length integers (small numbers take 1 byte), signed via zigzag, short strings.

- **Layer:** shared
- **Exports:** `byteBuffer_writer`, `byteBuffer_reader`, `byteBuffer_writeUint`, `byteBuffer_writeInt`, `byteBuffer_writeString`, `byteBuffer_readUint`, `byteBuffer_readInt`, `byteBuffer_readString`, `byteBuffer_done`, `byteBuffer_atEnd`, `ByteBufferWriter`, `ByteBufferReader`
- **Imports:** —
- **Imported by:** [src/shared/peerProtocol.ts](../src/shared/peerProtocol.ts)

### [src/shared/config.ts](../src/shared/config.ts)

Tunable numbers shared by client and server: ports, room size, planet size, speeds.

- **Layer:** shared
- **Exports:** `config_SERVER_PORT`, `config_LOBBY_PATH`, `config_MAX_PLAYERS_PER_ROOM`, `config_ROOM_ID_LENGTH`, `config_NICKNAME_MAX_LENGTH`, `config_DEFAULT_NICKNAME`, `config_OFFLINE_GRACE_MS`, `config_TICK_RATE_HZ`, `config_PLANET_RADIUS`, `config_GRID_SUBDIVISION`, `config_Z_UNITS_PER_STEP`, `config_Z_UNITS_PER_LAYER`, `config_Z_UNIT_SIZE`, `config_HOP_TICKS`, `config_HOP_TICKS_SLOW`, `config_TURN_TICKS`, `config_STEP_UP`, `config_JUMP_SPEED`, `config_GRAVITY`, `config_KEYFRAME_TICKS`, `config_MOTION_REPEAT_TICKS`, `config_ICE_SERVERS`
- **Imports:** —
- **Imported by:** [src/client/app/appFlight.ts](../src/client/app/appFlight.ts), [src/client/app/appSession.ts](../src/client/app/appSession.ts), [src/client/app/appView.ts](../src/client/app/appView.ts), [src/client/game/gameMove.ts](../src/client/game/gameMove.ts), [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameStep.ts](../src/client/game/gameStep.ts), [src/client/game/gameSync.ts](../src/client/game/gameSync.ts), [src/client/game/gameWorld.ts](../src/client/game/gameWorld.ts), [src/client/net/lobbySocket.ts](../src/client/net/lobbySocket.ts), [src/client/net/peerLink.ts](../src/client/net/peerLink.ts), [src/client/net/voiceLink.ts](../src/client/net/voiceLink.ts), [src/client/ui/menuScreen.ts](../src/client/ui/menuScreen.ts), [src/server/lobbyRooms.ts](../src/server/lobbyRooms.ts), [src/server/lobbyServer.ts](../src/server/lobbyServer.ts), [src/server/main.ts](../src/server/main.ts)

### [src/shared/peerProtocol.ts](../src/shared/peerProtocol.ts)

Binary messages between the crew host and guests over WebRTC. The host is the source of truth.

- **Layer:** shared
- **Exports:** `peerProtocol_KEY`, `peerProtocol_THING_FIELDS`, `peerProtocol_SUIT_FIELDS`, `peerProtocol_HEADER_FIELDS`, `peerProtocol_encode`, `peerProtocol_decode`, `peerProtocol_blank`, `peerProtocol_writeRecord`, `peerProtocol_readRecord`, `peerProtocol_writeList`, `peerProtocol_readList`, `PeerProtocolKeyName`, `PeerProtocolThing`, `PeerProtocolSuit`, `PeerProtocolHeader`, `PeerProtocolPlayer`, `PeerProtocolEvent`, `PeerProtocolKeyframe`, `PeerProtocolMotion`, `PeerProtocolEvents`, `PeerProtocolHostMessage`, `PeerProtocolGuestMessage`
- **Imports:** [src/shared/byteBuffer.ts](../src/shared/byteBuffer.ts)
- **Imported by:** [src/client/app/appFlight.ts](../src/client/app/appFlight.ts), [src/client/game/gameControls.ts](../src/client/game/gameControls.ts), [src/client/game/gameEvents.ts](../src/client/game/gameEvents.ts), [src/client/game/gameMove.ts](../src/client/game/gameMove.ts), [src/client/game/gameSetup.ts](../src/client/game/gameSetup.ts), [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameSync.ts](../src/client/game/gameSync.ts), [src/client/input/inputKeys.ts](../src/client/input/inputKeys.ts)

### [src/shared/protocol.ts](../src/shared/protocol.ts)

Messages between browser and lobby server over WebSocket: crew rooms, host handover and WebRTC signaling.

- **Layer:** shared
- **Exports:** `protocol_encode`, `protocol_decode`, `ProtocolPhase`, `ProtocolEndReason`, `ProtocolMember`, `ProtocolRoomState`, `ProtocolSignalData`, `ProtocolClientMessage`, `ProtocolServerMessage`
- **Imports:** —
- **Imported by:** [src/client/app/appPeers.ts](../src/client/app/appPeers.ts), [src/client/app/appSession.ts](../src/client/app/appSession.ts), [src/client/app/appVoice.ts](../src/client/app/appVoice.ts), [src/client/net/lobbySocket.ts](../src/client/net/lobbySocket.ts), [src/client/net/peerLink.ts](../src/client/net/peerLink.ts), [src/client/net/voiceLink.ts](../src/client/net/voiceLink.ts), [src/server/lobbyRooms.ts](../src/server/lobbyRooms.ts), [src/server/lobbyServer.ts](../src/server/lobbyServer.ts)
