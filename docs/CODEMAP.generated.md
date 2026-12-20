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
| lab | `src/lab/` | shared, client/game, client/render, client/ui | — | Dev-only lab pages (world lab, biota lab): view and tune generators with the real game and render modules. Never deployed (decision 0009). |

## File dependency graph

Arrows point from a file to the file it imports.

```mermaid
flowchart LR
  subgraph shared["shared"]
    src_shared_byteBuffer_ts["byteBuffer"]
    src_shared_config_ts["config"]
    src_shared_hallOfFame_ts["hallOfFame"]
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
    src_client_game_gameColony_ts["gameColony"]
    src_client_game_gameControls_ts["gameControls"]
    src_client_game_gameCrash_ts["gameCrash"]
    src_client_game_gameEvents_ts["gameEvents"]
    src_client_game_gameGrass_ts["gameGrass"]
    src_client_game_gameHands_ts["gameHands"]
    src_client_game_gameMove_ts["gameMove"]
    src_client_game_gamePause_ts["gamePause"]
    src_client_game_gamePlanets_ts["gamePlanets"]
    src_client_game_gameRandom_ts["gameRandom"]
    src_client_game_gameRecipes_ts["gameRecipes"]
    src_client_game_gameRobot_ts["gameRobot"]
    src_client_game_gameRules_ts["gameRules"]
    src_client_game_gameSave_ts["gameSave"]
    src_client_game_gameSetup_ts["gameSetup"]
    src_client_game_gameShip_ts["gameShip"]
    src_client_game_gameState_ts["gameState"]
    src_client_game_gameStep_ts["gameStep"]
    src_client_game_gameStory_ts["gameStory"]
    src_client_game_gameSuit_ts["gameSuit"]
    src_client_game_gameSurvival_ts["gameSurvival"]
    src_client_game_gameSync_ts["gameSync"]
    src_client_game_gameTravel_ts["gameTravel"]
    src_client_game_gameTrig_ts["gameTrig"]
    src_client_game_gameView_ts["gameView"]
    src_client_game_gameWorld_ts["gameWorld"]
    src_client_game_hexGrid_ts["hexGrid"]
    src_client_game_lifeBrain_ts["lifeBrain"]
    src_client_game_lifeHumans_ts["lifeHumans"]
    src_client_game_lifePlace_ts["lifePlace"]
    src_client_game_lifeRelations_ts["lifeRelations"]
    src_client_game_lifeSpecies_ts["lifeSpecies"]
    src_client_game_lifeWalk_ts["lifeWalk"]
    src_client_game_thingTypes_ts["thingTypes"]
    src_client_game_worldPlanet_ts["worldPlanet"]
    src_client_game_worldSystem_ts["worldSystem"]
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
    src_client_render_renderActor_ts["renderActor"]
    src_client_render_renderBatches_ts["renderBatches"]
    src_client_render_renderBubbles_ts["renderBubbles"]
    src_client_render_renderCamera_ts["renderCamera"]
    src_client_render_renderClouds_ts["renderClouds"]
    src_client_render_renderGrass_ts["renderGrass"]
    src_client_render_renderGrassShape_ts["renderGrassShape"]
    src_client_render_renderLineup_ts["renderLineup"]
    src_client_render_renderMarkers_ts["renderMarkers"]
    src_client_render_renderShapes_ts["renderShapes"]
    src_client_render_renderSky_ts["renderSky"]
    src_client_render_renderTerrain_ts["renderTerrain"]
    src_client_render_renderThings_ts["renderThings"]
    src_client_render_renderWorld_ts["renderWorld"]
  end
  subgraph client_ui["client/ui"]
    src_client_ui_fpsMeter_ts["fpsMeter"]
    src_client_ui_hudScreen_ts["hudScreen"]
    src_client_ui_menuScreen_ts["menuScreen"]
    src_client_ui_pauseScreen_ts["pauseScreen"]
    src_client_ui_uiPhrases_ts["uiPhrases"]
    src_client_ui_uiText_ts["uiText"]
    src_client_ui_voiceButton_ts["voiceButton"]
  end
  subgraph client_app["client/app"]
    src_client_app_appActions_ts["appActions"]
    src_client_app_appBubbles_ts["appBubbles"]
    src_client_app_appFlight_ts["appFlight"]
    src_client_app_appHud_ts["appHud"]
    src_client_app_appLooks_ts["appLooks"]
    src_client_app_appPeers_ts["appPeers"]
    src_client_app_appSave_ts["appSave"]
    src_client_app_appSession_ts["appSession"]
    src_client_app_appView_ts["appView"]
    src_client_app_appVoice_ts["appVoice"]
    src_client_app_appVoiceMix_ts["appVoiceMix"]
    src_client_app_localMemory_ts["localMemory"]
    src_client_app_main_ts["main"]
    src_client_app_urlFlags_ts["urlFlags"]
  end
  subgraph lab["lab"]
    src_lab_labBiota_ts["labBiota"]
    src_lab_labWorld_ts["labWorld"]
  end
  src_client_app_appActions_ts --> src_shared_peerProtocol_ts
  src_client_app_appActions_ts --> src_client_game_gameEvents_ts
  src_client_app_appActions_ts --> src_client_render_renderWorld_ts
  src_client_app_appBubbles_ts --> src_shared_peerProtocol_ts
  src_client_app_appBubbles_ts --> src_client_game_thingTypes_ts
  src_client_app_appBubbles_ts --> src_client_render_renderBubbles_ts
  src_client_app_appBubbles_ts --> src_client_ui_uiPhrases_ts
  src_client_app_appBubbles_ts --> src_client_ui_uiText_ts
  src_client_app_appFlight_ts --> src_shared_config_ts
  src_client_app_appFlight_ts --> src_shared_peerProtocol_ts
  src_client_app_appFlight_ts --> src_client_game_gameRandom_ts
  src_client_app_appFlight_ts --> src_client_game_gameSetup_ts
  src_client_app_appFlight_ts --> src_client_game_gameState_ts
  src_client_app_appFlight_ts --> src_client_game_gamePause_ts
  src_client_app_appFlight_ts --> src_client_game_gameStep_ts
  src_client_app_appFlight_ts --> src_client_game_gameSync_ts
  src_client_app_appFlight_ts --> src_client_game_gamePlanets_ts
  src_client_app_appFlight_ts --> src_client_input_inputKeys_ts
  src_client_app_appFlight_ts --> src_client_net_peerLink_ts
  src_client_app_appHud_ts --> src_client_app_appActions_ts
  src_client_app_appHud_ts --> src_shared_peerProtocol_ts
  src_client_app_appHud_ts --> src_client_game_gameEvents_ts
  src_client_app_appHud_ts --> src_client_game_gameState_ts
  src_client_app_appHud_ts --> src_client_game_gameHands_ts
  src_client_app_appHud_ts --> src_client_game_gameView_ts
  src_client_app_appHud_ts --> src_client_game_thingTypes_ts
  src_client_app_appHud_ts --> src_client_input_inputKeys_ts
  src_client_app_appHud_ts --> src_client_ui_hudScreen_ts
  src_client_app_appHud_ts --> src_client_ui_pauseScreen_ts
  src_client_app_appHud_ts --> src_client_ui_uiText_ts
  src_client_app_appHud_ts --> src_client_app_appFlight_ts
  src_client_app_appHud_ts --> src_client_app_appBubbles_ts
  src_client_app_appHud_ts --> src_client_app_localMemory_ts
  src_client_app_appLooks_ts --> src_client_game_gameState_ts
  src_client_app_appLooks_ts --> src_client_render_renderShapes_ts
  src_client_app_appPeers_ts --> src_shared_protocol_ts
  src_client_app_appPeers_ts --> src_client_net_peerLink_ts
  src_client_app_appSave_ts --> src_shared_config_ts
  src_client_app_appSave_ts --> src_client_game_gameSave_ts
  src_client_app_appSave_ts --> src_client_game_gameState_ts
  src_client_app_appSession_ts --> src_shared_config_ts
  src_client_app_appSession_ts --> src_shared_hallOfFame_ts
  src_client_app_appSession_ts --> src_client_game_gameSave_ts
  src_client_app_appSession_ts --> src_shared_protocol_ts
  src_client_app_appSession_ts --> src_client_input_inputKeys_ts
  src_client_app_appSession_ts --> src_client_net_lobbySocket_ts
  src_client_app_appSession_ts --> src_client_net_peerLink_ts
  src_client_app_appSession_ts --> src_client_render_renderWorld_ts
  src_client_app_appSession_ts --> src_client_ui_fpsMeter_ts
  src_client_app_appSession_ts --> src_client_ui_menuScreen_ts
  src_client_app_appSession_ts --> src_client_app_appFlight_ts
  src_client_app_appSession_ts --> src_client_app_appSave_ts
  src_client_app_appSession_ts --> src_client_app_appPeers_ts
  src_client_app_appSession_ts --> src_client_app_appView_ts
  src_client_app_appSession_ts --> src_client_app_appHud_ts
  src_client_app_appSession_ts --> src_client_ui_hudScreen_ts
  src_client_app_appSession_ts --> src_client_ui_pauseScreen_ts
  src_client_app_appSession_ts --> src_client_app_appVoice_ts
  src_client_app_appSession_ts --> src_client_app_localMemory_ts
  src_client_app_appSession_ts --> src_client_app_urlFlags_ts
  src_client_app_appView_ts --> src_shared_config_ts
  src_client_app_appView_ts --> src_client_game_gameState_ts
  src_client_app_appView_ts --> src_client_game_gameView_ts
  src_client_app_appView_ts --> src_client_game_gameTrig_ts
  src_client_app_appView_ts --> src_client_render_renderSky_ts
  src_client_app_appView_ts --> src_client_render_renderWorld_ts
  src_client_app_appView_ts --> src_client_app_appFlight_ts
  src_client_app_appView_ts --> src_client_app_appActions_ts
  src_client_app_appView_ts --> src_client_app_appBubbles_ts
  src_client_app_appView_ts --> src_client_app_appLooks_ts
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
  src_client_app_appVoiceMix_ts --> src_client_game_gameShip_ts
  src_client_app_appVoiceMix_ts --> src_client_game_gameStory_ts
  src_client_app_appVoiceMix_ts --> src_client_net_voiceEffects_ts
  src_client_app_main_ts --> src_client_app_appSession_ts
  src_client_game_gameColony_ts --> src_client_game_gameState_ts
  src_client_game_gameColony_ts --> src_client_game_gameEvents_ts
  src_client_game_gameColony_ts --> src_client_game_gameRandom_ts
  src_client_game_gameColony_ts --> src_client_game_gameRobot_ts
  src_client_game_gameColony_ts --> src_client_game_gameRules_ts
  src_client_game_gameColony_ts --> src_client_game_gameWorld_ts
  src_client_game_gameColony_ts --> src_client_game_hexGrid_ts
  src_client_game_gameColony_ts --> src_client_game_lifeRelations_ts
  src_client_game_gameColony_ts --> src_client_game_thingTypes_ts
  src_client_game_gameControls_ts --> src_shared_config_ts
  src_client_game_gameControls_ts --> src_shared_peerProtocol_ts
  src_client_game_gameControls_ts --> src_client_game_gameState_ts
  src_client_game_gameControls_ts --> src_client_game_gameEvents_ts
  src_client_game_gameControls_ts --> src_client_game_gameHands_ts
  src_client_game_gameControls_ts --> src_client_game_gameMove_ts
  src_client_game_gameControls_ts --> src_client_game_gameSuit_ts
  src_client_game_gameCrash_ts --> src_client_game_gameState_ts
  src_client_game_gameCrash_ts --> src_client_game_gameRandom_ts
  src_client_game_gameCrash_ts --> src_client_game_gameRules_ts
  src_client_game_gameCrash_ts --> src_client_game_gameView_ts
  src_client_game_gameCrash_ts --> src_client_game_hexGrid_ts
  src_client_game_gameCrash_ts --> src_client_game_thingTypes_ts
  src_client_game_gameEvents_ts --> src_shared_peerProtocol_ts
  src_client_game_gameGrass_ts --> src_client_game_gameState_ts
  src_client_game_gameGrass_ts --> src_client_game_gameRandom_ts
  src_client_game_gameGrass_ts --> src_client_game_worldPlanet_ts
  src_client_game_gameHands_ts --> src_client_game_gameShip_ts
  src_client_game_gameHands_ts --> src_client_game_gameRobot_ts
  src_client_game_gameHands_ts --> src_client_game_gameColony_ts
  src_client_game_gameHands_ts --> src_shared_config_ts
  src_client_game_gameHands_ts --> src_client_game_gameState_ts
  src_client_game_gameHands_ts --> src_client_game_gameEvents_ts
  src_client_game_gameHands_ts --> src_client_game_gameRules_ts
  src_client_game_gameHands_ts --> src_client_game_gameSuit_ts
  src_client_game_gameHands_ts --> src_client_game_gameRecipes_ts
  src_client_game_gameHands_ts --> src_client_game_hexGrid_ts
  src_client_game_gameHands_ts --> src_client_game_thingTypes_ts
  src_client_game_gameMove_ts --> src_shared_config_ts
  src_client_game_gameMove_ts --> src_shared_peerProtocol_ts
  src_client_game_gameMove_ts --> src_client_game_gameState_ts
  src_client_game_gameMove_ts --> src_client_game_gameEvents_ts
  src_client_game_gameMove_ts --> src_client_game_hexGrid_ts
  src_client_game_gameMove_ts --> src_client_game_thingTypes_ts
  src_client_game_gameMove_ts --> src_client_game_gameTrig_ts
  src_client_game_gamePause_ts --> src_shared_peerProtocol_ts
  src_client_game_gamePause_ts --> src_client_game_gameState_ts
  src_client_game_gamePause_ts --> src_client_game_gameEvents_ts
  src_client_game_gamePlanets_ts --> src_client_game_gameState_ts
  src_client_game_gamePlanets_ts --> src_client_game_hexGrid_ts
  src_client_game_gamePlanets_ts --> src_client_game_worldPlanet_ts
  src_client_game_gameRobot_ts --> src_client_game_gameState_ts
  src_client_game_gameRobot_ts --> src_client_game_gameEvents_ts
  src_client_game_gameRobot_ts --> src_client_game_gameRecipes_ts
  src_client_game_gameRobot_ts --> src_client_game_hexGrid_ts
  src_client_game_gameRobot_ts --> src_client_game_thingTypes_ts
  src_client_game_gameRules_ts --> src_client_game_gameState_ts
  src_client_game_gameRules_ts --> src_client_game_gameEvents_ts
  src_client_game_gameRules_ts --> src_client_game_gameRecipes_ts
  src_client_game_gameRules_ts --> src_client_game_hexGrid_ts
  src_client_game_gameRules_ts --> src_client_game_lifeRelations_ts
  src_client_game_gameRules_ts --> src_client_game_thingTypes_ts
  src_client_game_gameSave_ts --> src_shared_config_ts
  src_client_game_gameSave_ts --> src_shared_peerProtocol_ts
  src_client_game_gameSave_ts --> src_client_game_gameRules_ts
  src_client_game_gameSave_ts --> src_client_game_gameState_ts
  src_client_game_gameSave_ts --> src_client_game_gameSync_ts
  src_client_game_gameSetup_ts --> src_shared_peerProtocol_ts
  src_client_game_gameSetup_ts --> src_client_game_gameState_ts
  src_client_game_gameSetup_ts --> src_client_game_gameCrash_ts
  src_client_game_gameSetup_ts --> src_client_game_gameWorld_ts
  src_client_game_gameSetup_ts --> src_client_game_gameShip_ts
  src_client_game_gameSetup_ts --> src_client_game_gameRobot_ts
  src_client_game_gameSetup_ts --> src_client_game_lifePlace_ts
  src_client_game_gameSetup_ts --> src_client_game_gameColony_ts
  src_client_game_gameSetup_ts --> src_client_game_lifeSpecies_ts
  src_client_game_gameSetup_ts --> src_client_game_gamePlanets_ts
  src_client_game_gameSetup_ts --> src_client_game_worldSystem_ts
  src_client_game_gameShip_ts --> src_shared_peerProtocol_ts
  src_client_game_gameShip_ts --> src_client_game_gameState_ts
  src_client_game_gameShip_ts --> src_client_game_gameEvents_ts
  src_client_game_gameShip_ts --> src_client_game_gameRules_ts
  src_client_game_gameShip_ts --> src_client_game_gamePlanets_ts
  src_client_game_gameShip_ts --> src_client_game_gameTravel_ts
  src_client_game_gameShip_ts --> src_client_game_gameTrig_ts
  src_client_game_gameShip_ts --> src_client_game_hexGrid_ts
  src_client_game_gameShip_ts --> src_client_game_thingTypes_ts
  src_client_game_gameShip_ts --> src_client_game_worldSystem_ts
  src_client_game_gameState_ts --> src_shared_config_ts
  src_client_game_gameState_ts --> src_shared_peerProtocol_ts
  src_client_game_gameState_ts --> src_client_game_hexGrid_ts
  src_client_game_gameState_ts --> src_client_game_worldSystem_ts
  src_client_game_gameState_ts --> src_client_game_lifeSpecies_ts
  src_client_game_gameState_ts --> src_client_game_thingTypes_ts
  src_client_game_gameStep_ts --> src_client_game_gameState_ts
  src_client_game_gameStep_ts --> src_client_game_gameControls_ts
  src_client_game_gameStep_ts --> src_client_game_gameEvents_ts
  src_client_game_gameStep_ts --> src_client_game_gameMove_ts
  src_client_game_gameStep_ts --> src_client_game_gameHands_ts
  src_client_game_gameStep_ts --> src_client_game_hexGrid_ts
  src_client_game_gameStep_ts --> src_client_game_thingTypes_ts
  src_client_game_gameStep_ts --> src_client_game_gameRules_ts
  src_client_game_gameStep_ts --> src_client_game_gameShip_ts
  src_client_game_gameStep_ts --> src_client_game_gameRobot_ts
  src_client_game_gameStep_ts --> src_client_game_lifeBrain_ts
  src_client_game_gameStep_ts --> src_client_game_lifeHumans_ts
  src_client_game_gameStep_ts --> src_client_game_gameStory_ts
  src_client_game_gameStep_ts --> src_client_game_gameSurvival_ts
  src_client_game_gameStep_ts --> src_client_game_gamePause_ts
  src_client_game_gameStep_ts --> src_client_game_gamePlanets_ts
  src_client_game_gameStory_ts --> src_client_game_gameState_ts
  src_client_game_gameStory_ts --> src_client_game_gameEvents_ts
  src_client_game_gameStory_ts --> src_client_game_gameRandom_ts
  src_client_game_gameStory_ts --> src_client_game_gameRules_ts
  src_client_game_gameStory_ts --> src_client_game_gamePlanets_ts
  src_client_game_gameStory_ts --> src_client_game_hexGrid_ts
  src_client_game_gameStory_ts --> src_client_game_lifeRelations_ts
  src_client_game_gameStory_ts --> src_client_game_gameColony_ts
  src_client_game_gameStory_ts --> src_client_game_thingTypes_ts
  src_client_game_gameSuit_ts --> src_client_game_gameState_ts
  src_client_game_gameSuit_ts --> src_client_game_gameEvents_ts
  src_client_game_gameSuit_ts --> src_client_game_gameRandom_ts
  src_client_game_gameSuit_ts --> src_client_game_gameRules_ts
  src_client_game_gameSuit_ts --> src_client_game_gameWorld_ts
  src_client_game_gameSuit_ts --> src_client_game_hexGrid_ts
  src_client_game_gameSuit_ts --> src_client_game_thingTypes_ts
  src_client_game_gameSurvival_ts --> src_client_game_gameState_ts
  src_client_game_gameSurvival_ts --> src_client_game_gameEvents_ts
  src_client_game_gameSurvival_ts --> src_client_game_gameRules_ts
  src_client_game_gameSurvival_ts --> src_client_game_gameSuit_ts
  src_client_game_gameSurvival_ts --> src_client_game_thingTypes_ts
  src_client_game_gameSync_ts --> src_shared_config_ts
  src_client_game_gameSync_ts --> src_shared_peerProtocol_ts
  src_client_game_gameSync_ts --> src_client_game_gameState_ts
  src_client_game_gameSync_ts --> src_client_game_gameEvents_ts
  src_client_game_gameSync_ts --> src_client_game_gameSetup_ts
  src_client_game_gameSync_ts --> src_client_game_gamePlanets_ts
  src_client_game_gameTravel_ts --> src_client_game_gameState_ts
  src_client_game_gameTravel_ts --> src_client_game_gamePlanets_ts
  src_client_game_gameTravel_ts --> src_client_game_gameCrash_ts
  src_client_game_gameTravel_ts --> src_client_game_gameTrig_ts
  src_client_game_gameTravel_ts --> src_client_game_gameWorld_ts
  src_client_game_gameTravel_ts --> src_client_game_hexGrid_ts
  src_client_game_gameTravel_ts --> src_client_game_lifePlace_ts
  src_client_game_gameTravel_ts --> src_client_game_gameColony_ts
  src_client_game_gameTravel_ts --> src_client_game_worldSystem_ts
  src_client_game_gameView_ts --> src_client_game_gameState_ts
  src_client_game_gameView_ts --> src_client_game_hexGrid_ts
  src_client_game_gameView_ts --> src_client_game_thingTypes_ts
  src_client_game_gameView_ts --> src_client_game_gameHands_ts
  src_client_game_gameView_ts --> src_client_game_gameSurvival_ts
  src_client_game_gameView_ts --> src_client_game_gameWorld_ts
  src_client_game_gameView_ts --> src_client_game_gameGrass_ts
  src_client_game_gameView_ts --> src_client_game_gameTrig_ts
  src_client_game_gameView_ts --> src_client_game_worldSystem_ts
  src_client_game_gameView_ts --> src_shared_config_ts
  src_client_game_gameWorld_ts --> src_shared_config_ts
  src_client_game_gameWorld_ts --> src_client_game_gameState_ts
  src_client_game_gameWorld_ts --> src_client_game_gameRandom_ts
  src_client_game_gameWorld_ts --> src_client_game_hexGrid_ts
  src_client_game_gameWorld_ts --> src_client_game_thingTypes_ts
  src_client_game_lifeBrain_ts --> src_client_game_gameState_ts
  src_client_game_lifeBrain_ts --> src_client_game_gameEvents_ts
  src_client_game_lifeBrain_ts --> src_client_game_gameHands_ts
  src_client_game_lifeBrain_ts --> src_client_game_gameRobot_ts
  src_client_game_lifeBrain_ts --> src_client_game_gameRandom_ts
  src_client_game_lifeBrain_ts --> src_client_game_gameRules_ts
  src_client_game_lifeBrain_ts --> src_client_game_hexGrid_ts
  src_client_game_lifeBrain_ts --> src_client_game_lifeSpecies_ts
  src_client_game_lifeBrain_ts --> src_client_game_lifePlace_ts
  src_client_game_lifeBrain_ts --> src_client_game_lifeRelations_ts
  src_client_game_lifeBrain_ts --> src_client_game_thingTypes_ts
  src_client_game_lifeBrain_ts --> src_client_game_lifeWalk_ts
  src_client_game_lifeHumans_ts --> src_client_game_gameState_ts
  src_client_game_lifeHumans_ts --> src_client_game_gameColony_ts
  src_client_game_lifeHumans_ts --> src_client_game_gameEvents_ts
  src_client_game_lifeHumans_ts --> src_client_game_gameHands_ts
  src_client_game_lifeHumans_ts --> src_client_game_gameRandom_ts
  src_client_game_lifeHumans_ts --> src_client_game_gameRobot_ts
  src_client_game_lifeHumans_ts --> src_client_game_gameRules_ts
  src_client_game_lifeHumans_ts --> src_client_game_gameSuit_ts
  src_client_game_lifeHumans_ts --> src_client_game_gameWorld_ts
  src_client_game_lifeHumans_ts --> src_client_game_hexGrid_ts
  src_client_game_lifeHumans_ts --> src_client_game_lifeBrain_ts
  src_client_game_lifeHumans_ts --> src_client_game_lifeWalk_ts
  src_client_game_lifeHumans_ts --> src_client_game_thingTypes_ts
  src_client_game_lifePlace_ts --> src_shared_config_ts
  src_client_game_lifePlace_ts --> src_client_game_gameState_ts
  src_client_game_lifePlace_ts --> src_client_game_gameRandom_ts
  src_client_game_lifePlace_ts --> src_client_game_lifeSpecies_ts
  src_client_game_lifePlace_ts --> src_client_game_gameWorld_ts
  src_client_game_lifePlace_ts --> src_client_game_hexGrid_ts
  src_client_game_lifePlace_ts --> src_client_game_thingTypes_ts
  src_client_game_lifeRelations_ts --> src_client_game_gameState_ts
  src_client_game_lifeRelations_ts --> src_client_game_hexGrid_ts
  src_client_game_lifeRelations_ts --> src_client_game_lifeSpecies_ts
  src_client_game_lifeRelations_ts --> src_client_game_thingTypes_ts
  src_client_game_lifeSpecies_ts --> src_client_game_gameRandom_ts
  src_client_game_lifeSpecies_ts --> src_client_game_thingTypes_ts
  src_client_game_lifeSpecies_ts --> src_client_game_worldSystem_ts
  src_client_game_lifeWalk_ts --> src_client_game_gameState_ts
  src_client_game_lifeWalk_ts --> src_client_game_gameEvents_ts
  src_client_game_lifeWalk_ts --> src_client_game_gameMove_ts
  src_client_game_lifeWalk_ts --> src_client_game_hexGrid_ts
  src_client_game_lifeWalk_ts --> src_client_game_lifeSpecies_ts
  src_client_game_lifeWalk_ts --> src_client_game_lifePlace_ts
  src_client_game_worldPlanet_ts --> src_shared_config_ts
  src_client_game_worldPlanet_ts --> src_client_game_gameState_ts
  src_client_game_worldPlanet_ts --> src_client_game_gameRandom_ts
  src_client_game_worldPlanet_ts --> src_client_game_hexGrid_ts
  src_client_game_worldPlanet_ts --> src_client_game_worldSystem_ts
  src_client_game_worldSystem_ts --> src_client_game_gameRandom_ts
  src_client_game_worldSystem_ts --> src_client_game_gameTrig_ts
  src_client_input_inputKeys_ts --> src_shared_peerProtocol_ts
  src_client_net_lobbySocket_ts --> src_shared_config_ts
  src_client_net_lobbySocket_ts --> src_shared_protocol_ts
  src_client_net_peerLink_ts --> src_shared_config_ts
  src_client_net_peerLink_ts --> src_shared_protocol_ts
  src_client_net_peerLink_ts --> src_client_net_lobbySocket_ts
  src_client_net_voiceLink_ts --> src_shared_config_ts
  src_client_net_voiceLink_ts --> src_shared_protocol_ts
  src_client_net_voiceLink_ts --> src_client_net_lobbySocket_ts
  src_client_render_renderActor_ts --> src_client_render_renderShapes_ts
  src_client_render_renderBatches_ts --> src_client_render_renderShapes_ts
  src_client_render_renderCamera_ts --> src_shared_config_ts
  src_client_render_renderGrass_ts --> src_client_render_renderGrassShape_ts
  src_client_render_renderGrass_ts --> src_client_render_renderTerrain_ts
  src_client_render_renderLineup_ts --> src_client_render_renderShapes_ts
  src_client_render_renderShapes_ts --> src_client_render_renderGrass_ts
  src_client_render_renderSky_ts --> src_client_render_renderWorld_ts
  src_client_render_renderThings_ts --> src_client_render_renderActor_ts
  src_client_render_renderThings_ts --> src_client_render_renderBatches_ts
  src_client_render_renderThings_ts --> src_client_render_renderShapes_ts
  src_client_render_renderThings_ts --> src_client_render_renderTerrain_ts
  src_client_render_renderWorld_ts --> src_client_render_renderActor_ts
  src_client_render_renderWorld_ts --> src_client_render_renderBubbles_ts
  src_client_render_renderWorld_ts --> src_client_render_renderClouds_ts
  src_client_render_renderWorld_ts --> src_client_render_renderGrass_ts
  src_client_render_renderWorld_ts --> src_client_render_renderShapes_ts
  src_client_render_renderWorld_ts --> src_client_render_renderTerrain_ts
  src_client_render_renderWorld_ts --> src_client_render_renderCamera_ts
  src_client_render_renderWorld_ts --> src_client_render_renderMarkers_ts
  src_client_render_renderWorld_ts --> src_client_render_renderThings_ts
  src_client_ui_hudScreen_ts --> src_client_ui_uiText_ts
  src_client_ui_menuScreen_ts --> src_shared_config_ts
  src_client_ui_pauseScreen_ts --> src_client_ui_uiText_ts
  src_client_ui_uiPhrases_ts --> src_client_ui_uiText_ts
  src_lab_labBiota_ts --> src_client_game_lifeSpecies_ts
  src_lab_labBiota_ts --> src_client_game_worldSystem_ts
  src_lab_labBiota_ts --> src_client_render_renderLineup_ts
  src_lab_labWorld_ts --> src_shared_config_ts
  src_lab_labWorld_ts --> src_client_game_gameState_ts
  src_lab_labWorld_ts --> src_client_game_gameSetup_ts
  src_lab_labWorld_ts --> src_client_game_gameView_ts
  src_lab_labWorld_ts --> src_client_game_thingTypes_ts
  src_lab_labWorld_ts --> src_client_render_renderSky_ts
  src_lab_labWorld_ts --> src_client_render_renderWorld_ts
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

### [src/client/app/appActions.ts](../src/client/app/appActions.ts)

Turns game events into one-shot body animations for the renderer (who did it, which animation), queued until the next frame.

- **Layer:** client/app
- **Exports:** `appActions_note`, `appActions_take`
- **Imports:** [src/shared/peerProtocol.ts](../src/shared/peerProtocol.ts), [src/client/game/gameEvents.ts](../src/client/game/gameEvents.ts), [src/client/render/renderWorld.ts](../src/client/render/renderWorld.ts)
- **Imported by:** [src/client/app/appHud.ts](../src/client/app/appHud.ts), [src/client/app/appView.ts](../src/client/app/appView.ts)

### [src/client/app/appBubbles.ts](../src/client/app/appBubbles.ts)

NPC speech: 'say' events become text bubbles for a few seconds (one per speaker, the newest wins); plus the

- **Layer:** client/app
- **Exports:** `appBubbles_say`, `appBubbles_list`, `appBubbles_setHint`, `appBubbles_clear`
- **Imports:** [src/shared/peerProtocol.ts](../src/shared/peerProtocol.ts), [src/client/game/thingTypes.ts](../src/client/game/thingTypes.ts), [src/client/render/renderBubbles.ts](../src/client/render/renderBubbles.ts), [src/client/ui/uiPhrases.ts](../src/client/ui/uiPhrases.ts), [src/client/ui/uiText.ts](../src/client/ui/uiText.ts)
- **Imported by:** [src/client/app/appHud.ts](../src/client/app/appHud.ts), [src/client/app/appView.ts](../src/client/app/appView.ts)

### [src/client/app/appFlight.ts](../src/client/app/appFlight.ts)

The running flight in this browser: the host simulates and broadcasts, a guest keeps a copy and sends keys; handover.

- **Layer:** client/app
- **Exports:** `appFlight_isRunning`, `appFlight_state`, `appFlight_myId`, `appFlight_isHost`, `appFlight_blockKeys`, `appFlight_startAsHost`, `appFlight_startAsGuest`, `appFlight_setHost`, `appFlight_setIdle`, `appFlight_pulseKeys`, `appFlight_onPeerOpen`, `appFlight_onPeerMessage`, `appFlight_onPeerClosed`, `appFlight_takeEvents`, `appFlight_stop`, `AppFlightPlayer`, `AppFlightOptions`
- **Imports:** [src/shared/config.ts](../src/shared/config.ts), [src/shared/peerProtocol.ts](../src/shared/peerProtocol.ts), [src/client/game/gameRandom.ts](../src/client/game/gameRandom.ts), [src/client/game/gameSetup.ts](../src/client/game/gameSetup.ts), [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gamePause.ts](../src/client/game/gamePause.ts), [src/client/game/gameStep.ts](../src/client/game/gameStep.ts), [src/client/game/gameSync.ts](../src/client/game/gameSync.ts), [src/client/game/gamePlanets.ts](../src/client/game/gamePlanets.ts), [src/client/input/inputKeys.ts](../src/client/input/inputKeys.ts), [src/client/net/peerLink.ts](../src/client/net/peerLink.ts)
- **Imported by:** [src/client/app/appHud.ts](../src/client/app/appHud.ts), [src/client/app/appSession.ts](../src/client/app/appSession.ts), [src/client/app/appView.ts](../src/client/app/appView.ts), [src/client/app/appVoice.ts](../src/client/app/appVoice.ts)

### [src/client/app/appHud.ts](../src/client/app/appHud.ts)

Glue for the in-flight overlays: HUD from the suit, pause menu, key bindings screen, game-over panel, event log.

- **Layer:** client/app
- **Exports:** `appHud_loadBindings`, `appHud_actions`, `appHud_frame`, `appHud_minutes`, `AppHudContext`
- **Imports:** [src/client/app/appActions.ts](../src/client/app/appActions.ts), [src/shared/peerProtocol.ts](../src/shared/peerProtocol.ts), [src/client/game/gameEvents.ts](../src/client/game/gameEvents.ts), [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameHands.ts](../src/client/game/gameHands.ts), [src/client/game/gameView.ts](../src/client/game/gameView.ts), [src/client/game/thingTypes.ts](../src/client/game/thingTypes.ts), [src/client/input/inputKeys.ts](../src/client/input/inputKeys.ts), [src/client/ui/hudScreen.ts](../src/client/ui/hudScreen.ts), [src/client/ui/pauseScreen.ts](../src/client/ui/pauseScreen.ts), [src/client/ui/uiText.ts](../src/client/ui/uiText.ts), [src/client/app/appFlight.ts](../src/client/app/appFlight.ts), [src/client/app/appBubbles.ts](../src/client/app/appBubbles.ts), [src/client/app/localMemory.ts](../src/client/app/localMemory.ts)
- **Imported by:** [src/client/app/appSession.ts](../src/client/app/appSession.ts)

### [src/client/app/appLooks.ts](../src/client/app/appLooks.ts)

How generated species look, for the renderer: type key -> look numbers (shape, hue, size), from the run's species.

- **Layer:** client/app
- **Exports:** `appLooks_forState`
- **Imports:** [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/render/renderShapes.ts](../src/client/render/renderShapes.ts)
- **Imported by:** [src/client/app/appView.ts](../src/client/app/appView.ts)

### [src/client/app/appPeers.ts](../src/client/app/appPeers.ts)

Keeps WebRTC links matching the crew: the host links to every online member, a guest only to the host.

- **Layer:** client/app
- **Exports:** `appPeers_sync`, `appPeers_acceptsSignal`
- **Imports:** [src/shared/protocol.ts](../src/shared/protocol.ts), [src/client/net/peerLink.ts](../src/client/net/peerLink.ts)
- **Imported by:** [src/client/app/appSession.ts](../src/client/app/appSession.ts)

### [src/client/app/appSave.ts](../src/client/app/appSave.ts)

Time machine glue: downloads a save file, the end-of-game mail, and the saved game waiting to take off.

- **Layer:** client/app
- **Exports:** `appSave_setPending`, `appSave_takePending`, `appSave_hasPending`, `appSave_pendingFile`, `appSave_setSeatTokens`, `appSave_seatToken`, `appSave_mySeat`, `appSave_download`, `appSave_mail`, `AppSaveLoaded`
- **Imports:** [src/shared/config.ts](../src/shared/config.ts), [src/client/game/gameSave.ts](../src/client/game/gameSave.ts), [src/client/game/gameState.ts](../src/client/game/gameState.ts)
- **Imported by:** [src/client/app/appSession.ts](../src/client/app/appSession.ts)

### [src/client/app/appSession.ts](../src/client/app/appSession.ts)

Glue: reads the link, handles menu clicks and server messages, and decides what screen and flight to run.

- **Layer:** client/app
- **Exports:** `appSession_start`
- **Imports:** [src/shared/config.ts](../src/shared/config.ts), [src/shared/hallOfFame.ts](../src/shared/hallOfFame.ts), [src/client/game/gameSave.ts](../src/client/game/gameSave.ts), [src/shared/protocol.ts](../src/shared/protocol.ts), [src/client/input/inputKeys.ts](../src/client/input/inputKeys.ts), [src/client/net/lobbySocket.ts](../src/client/net/lobbySocket.ts), [src/client/net/peerLink.ts](../src/client/net/peerLink.ts), [src/client/render/renderWorld.ts](../src/client/render/renderWorld.ts), [src/client/ui/fpsMeter.ts](../src/client/ui/fpsMeter.ts), [src/client/ui/menuScreen.ts](../src/client/ui/menuScreen.ts), [src/client/app/appFlight.ts](../src/client/app/appFlight.ts), [src/client/app/appSave.ts](../src/client/app/appSave.ts), [src/client/app/appPeers.ts](../src/client/app/appPeers.ts), [src/client/app/appView.ts](../src/client/app/appView.ts), [src/client/app/appHud.ts](../src/client/app/appHud.ts), [src/client/ui/hudScreen.ts](../src/client/ui/hudScreen.ts), [src/client/ui/pauseScreen.ts](../src/client/ui/pauseScreen.ts), [src/client/app/appVoice.ts](../src/client/app/appVoice.ts), [src/client/app/localMemory.ts](../src/client/app/localMemory.ts), [src/client/app/urlFlags.ts](../src/client/app/urlFlags.ts)
- **Imported by:** [src/client/app/main.ts](../src/client/app/main.ts)

### [src/client/app/appView.ts](../src/client/app/appView.ts)

Feeds the renderer: turns the flight's state into the plain scene/frame data render expects; resets on a new world.

- **Layer:** client/app
- **Exports:** `appView_frame`, `appView_setScene`
- **Imports:** [src/shared/config.ts](../src/shared/config.ts), [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameView.ts](../src/client/game/gameView.ts), [src/client/game/gameTrig.ts](../src/client/game/gameTrig.ts), [src/client/render/renderSky.ts](../src/client/render/renderSky.ts), [src/client/render/renderWorld.ts](../src/client/render/renderWorld.ts), [src/client/app/appFlight.ts](../src/client/app/appFlight.ts), [src/client/app/appActions.ts](../src/client/app/appActions.ts), [src/client/app/appBubbles.ts](../src/client/app/appBubbles.ts), [src/client/app/appLooks.ts](../src/client/app/appLooks.ts)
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
- **Exports:** `appVoiceMix_NEAR_CELLS`, `appVoiceMix_FAR_CELLS`, `appVoiceMix_PLAIN`, `appVoiceMix_params`, `appVoiceMix_worldInterference`, `appVoiceMix_cellsApart`
- **Imports:** [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameShip.ts](../src/client/game/gameShip.ts), [src/client/game/gameStory.ts](../src/client/game/gameStory.ts), [src/client/net/voiceEffects.ts](../src/client/net/voiceEffects.ts)
- **Imported by:** [src/client/app/appVoice.ts](../src/client/app/appVoice.ts)

### [src/client/app/localMemory.ts](../src/client/app/localMemory.ts)

What this browser remembers between visits (localStorage/sessionStorage): nickname, crew rejoin tokens, key bindings.

- **Layer:** client/app
- **Exports:** `localMemory_getNickname`, `localMemory_setNickname`, `localMemory_getRejoinToken`, `localMemory_setRejoinToken`, `localMemory_getBindings`, `localMemory_setBindings`
- **Imports:** —
- **Imported by:** [src/client/app/appHud.ts](../src/client/app/appHud.ts), [src/client/app/appSession.ts](../src/client/app/appSession.ts)

### [src/client/app/main.ts](../src/client/app/main.ts)

Browser entry point: loads the styles and starts the app session.

- **Layer:** client/app
- **Exports:** —
- **Imports:** [src/client/app/appSession.ts](../src/client/app/appSession.ts)
- **Imported by:** —

### [src/client/app/urlFlags.ts](../src/client/app/urlFlags.ts)

Reads the page address (room link and test flags) and keeps it in sync with what the player is doing.

- **Layer:** client/app
- **Exports:** `urlFlags_read`, `urlFlags_roomLink`, `urlFlags_seatLink`, `urlFlags_setPlace`, `UrlFlags`
- **Imports:** —
- **Imported by:** [src/client/app/appSession.ts](../src/client/app/appSession.ts)

### [src/client/app/viteEnv.d.ts](../src/client/app/viteEnv.d.ts)

Tells TypeScript about Vite features used by the client (e.g. importing .css files).

- **Layer:** client/app
- **Exports:** —
- **Imports:** —
- **Imported by:** —

### [src/client/game/gameColony.ts](../src/client/game/gameColony.ts)

Other humans (VISION.md §1, §6; ROADMAP phase 10): the colony and other crews by the crew's arrival time, a new crew landing.

- **Layer:** client/game
- **Exports:** `gameColony_ERA`, `gameColony_GROUP`, `gameColony_RADIO`, `gameColony_TUNING`, `gameColony_plan`, `gameColony_minutesHere`, `gameColony_isNpc`, `gameColony_home`, `gameColony_populate`, `gameColony_radio`, `gameColony_newCrew`, `gameColony_receive`, `gameColony_relation`, `GameColonyCrew`, `GameColonyPlan`
- **Imports:** [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameEvents.ts](../src/client/game/gameEvents.ts), [src/client/game/gameRandom.ts](../src/client/game/gameRandom.ts), [src/client/game/gameRobot.ts](../src/client/game/gameRobot.ts), [src/client/game/gameRules.ts](../src/client/game/gameRules.ts), [src/client/game/gameWorld.ts](../src/client/game/gameWorld.ts), [src/client/game/hexGrid.ts](../src/client/game/hexGrid.ts), [src/client/game/lifeRelations.ts](../src/client/game/lifeRelations.ts), [src/client/game/thingTypes.ts](../src/client/game/thingTypes.ts)
- **Imported by:** [src/client/game/gameHands.ts](../src/client/game/gameHands.ts), [src/client/game/gameSetup.ts](../src/client/game/gameSetup.ts), [src/client/game/gameStory.ts](../src/client/game/gameStory.ts), [src/client/game/gameTravel.ts](../src/client/game/gameTravel.ts), [src/client/game/lifeHumans.ts](../src/client/game/lifeHumans.ts)

### [src/client/game/gameControls.ts](../src/client/game/gameControls.ts)

Gestures from how long keys stay down: hand taps / throws / drops / unpacking, J+K helmet, L jump / duck / jetpack.

- **Layer:** client/game
- **Exports:** `gameControls_apply`
- **Imports:** [src/shared/config.ts](../src/shared/config.ts), [src/shared/peerProtocol.ts](../src/shared/peerProtocol.ts), [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameEvents.ts](../src/client/game/gameEvents.ts), [src/client/game/gameHands.ts](../src/client/game/gameHands.ts), [src/client/game/gameMove.ts](../src/client/game/gameMove.ts), [src/client/game/gameSuit.ts](../src/client/game/gameSuit.ts)
- **Imported by:** [src/client/game/gameStep.ts](../src/client/game/gameStep.ts)

### [src/client/game/gameCrash.ts](../src/client/game/gameCrash.ts)

Arrival: did the ship land or crash, and how badly (difficulty 1..9 raises both). Also how scarce things are.

- **Layer:** client/game
- **Exports:** `gameCrash_MAX_DIFFICULTY`, `gameCrash_scarcity`, `gameCrash_clamp`, `gameCrash_arrive`
- **Imports:** [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameRandom.ts](../src/client/game/gameRandom.ts), [src/client/game/gameRules.ts](../src/client/game/gameRules.ts), [src/client/game/gameView.ts](../src/client/game/gameView.ts), [src/client/game/hexGrid.ts](../src/client/game/hexGrid.ts), [src/client/game/thingTypes.ts](../src/client/game/thingTypes.ts)
- **Imported by:** [src/client/game/gameSetup.ts](../src/client/game/gameSetup.ts), [src/client/game/gameTravel.ts](../src/client/game/gameTravel.ts)

### [src/client/game/gameEvents.ts](../src/client/game/gameEvents.ts)

Kinds of one-time events (sent reliably to guests) and how to say them in a short line for the HUD log.

- **Layer:** client/game
- **Exports:** `gameEvents_KIND`, `gameEvents_describe`
- **Imports:** [src/shared/peerProtocol.ts](../src/shared/peerProtocol.ts)
- **Imported by:** [src/client/app/appActions.ts](../src/client/app/appActions.ts), [src/client/app/appHud.ts](../src/client/app/appHud.ts), [src/client/game/gameColony.ts](../src/client/game/gameColony.ts), [src/client/game/gameControls.ts](../src/client/game/gameControls.ts), [src/client/game/gameHands.ts](../src/client/game/gameHands.ts), [src/client/game/gameMove.ts](../src/client/game/gameMove.ts), [src/client/game/gamePause.ts](../src/client/game/gamePause.ts), [src/client/game/gameRobot.ts](../src/client/game/gameRobot.ts), [src/client/game/gameRules.ts](../src/client/game/gameRules.ts), [src/client/game/gameShip.ts](../src/client/game/gameShip.ts), [src/client/game/gameStep.ts](../src/client/game/gameStep.ts), [src/client/game/gameStory.ts](../src/client/game/gameStory.ts), [src/client/game/gameSuit.ts](../src/client/game/gameSuit.ts), [src/client/game/gameSurvival.ts](../src/client/game/gameSurvival.ts), [src/client/game/gameSync.ts](../src/client/game/gameSync.ts), [src/client/game/lifeBrain.ts](../src/client/game/lifeBrain.ts), [src/client/game/lifeHumans.ts](../src/client/game/lifeHumans.ts), [src/client/game/lifeWalk.ts](../src/client/game/lifeWalk.ts)

### [src/client/game/gameGrass.ts](../src/client/game/gameGrass.ts)

Grass from the seed: each planet's grass kinds (0–3: blades, height, bend, tips, colors, preferred ground) and the tufts per cell.

- **Layer:** client/game
- **Exports:** `gameGrass_kinds`, `gameGrass_field`, `GameGrassKind`, `GameGrassField`
- **Imports:** [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameRandom.ts](../src/client/game/gameRandom.ts), [src/client/game/worldPlanet.ts](../src/client/game/worldPlanet.ts)
- **Imported by:** [src/client/game/gameView.ts](../src/client/game/gameView.ts)

### [src/client/game/gameHands.ts](../src/client/game/gameHands.ts)

What a hand does: tap (use / grab / interact / punch), throw, drop. Depends on what it holds and what is in front.

- **Layer:** client/game
- **Exports:** `gameHands_ON_TARGET`, `gameHands_slot`, `gameHands_held`, `gameHands_frontCell`, `gameHands_target`, `gameHands_tap`, `gameHands_preview`, `gameHands_throw`, `gameHands_drop`, `gameHands_hit`, `GameHandsHand`, `GameHandsVerb`
- **Imports:** [src/client/game/gameShip.ts](../src/client/game/gameShip.ts), [src/client/game/gameRobot.ts](../src/client/game/gameRobot.ts), [src/client/game/gameColony.ts](../src/client/game/gameColony.ts), [src/shared/config.ts](../src/shared/config.ts), [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameEvents.ts](../src/client/game/gameEvents.ts), [src/client/game/gameRules.ts](../src/client/game/gameRules.ts), [src/client/game/gameSuit.ts](../src/client/game/gameSuit.ts), [src/client/game/gameRecipes.ts](../src/client/game/gameRecipes.ts), [src/client/game/hexGrid.ts](../src/client/game/hexGrid.ts), [src/client/game/thingTypes.ts](../src/client/game/thingTypes.ts)
- **Imported by:** [src/client/app/appHud.ts](../src/client/app/appHud.ts), [src/client/game/gameControls.ts](../src/client/game/gameControls.ts), [src/client/game/gameStep.ts](../src/client/game/gameStep.ts), [src/client/game/gameView.ts](../src/client/game/gameView.ts), [src/client/game/lifeBrain.ts](../src/client/game/lifeBrain.ts), [src/client/game/lifeHumans.ts](../src/client/game/lifeHumans.ts)

### [src/client/game/gameMove.ts](../src/client/game/gameMove.ts)

Movement rules on the grid: turning in steps, hopping cell to cell, jumping and falling. Integers only.

- **Layer:** client/game
- **Exports:** `gameMove_offset`, `gameMove_LATCH`, `gameMove_walk`, `gameMove_driftStep`, `gameMove_turnSide`, `gameMove_hop`, `gameMove_tooHigh`, `gameMove_jump`, `gameMove_grounded`, `gameMove_fall`
- **Imports:** [src/shared/config.ts](../src/shared/config.ts), [src/shared/peerProtocol.ts](../src/shared/peerProtocol.ts), [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameEvents.ts](../src/client/game/gameEvents.ts), [src/client/game/hexGrid.ts](../src/client/game/hexGrid.ts), [src/client/game/thingTypes.ts](../src/client/game/thingTypes.ts), [src/client/game/gameTrig.ts](../src/client/game/gameTrig.ts)
- **Imported by:** [src/client/game/gameControls.ts](../src/client/game/gameControls.ts), [src/client/game/gameStep.ts](../src/client/game/gameStep.ts), [src/client/game/lifeWalk.ts](../src/client/game/lifeWalk.ts)

### [src/client/game/gamePause.ts](../src/client/game/gamePause.ts)

Pause and ready: anyone pauses (P); then each player presses P (or clicks Ready) to mark ready; all ready -> go on.

- **Layer:** client/game
- **Exports:** `gamePause_tick`, `gamePause_pause`
- **Imports:** [src/shared/peerProtocol.ts](../src/shared/peerProtocol.ts), [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameEvents.ts](../src/client/game/gameEvents.ts)
- **Imported by:** [src/client/app/appFlight.ts](../src/client/app/appFlight.ts), [src/client/game/gameStep.ts](../src/client/game/gameStep.ts)

### [src/client/game/gamePlanets.ts](../src/client/game/gamePlanets.ts)

Split crew: which planets are simulated (those with a crew member on them), loading and entering each one's world.

- **Layer:** client/game
- **Exports:** `gamePlanets_home`, `gamePlanets_enter`, `gamePlanets_simulated`, `gamePlanets_of`, `gamePlanets_focus`
- **Imports:** [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/hexGrid.ts](../src/client/game/hexGrid.ts), [src/client/game/worldPlanet.ts](../src/client/game/worldPlanet.ts)
- **Imported by:** [src/client/app/appFlight.ts](../src/client/app/appFlight.ts), [src/client/game/gameSetup.ts](../src/client/game/gameSetup.ts), [src/client/game/gameShip.ts](../src/client/game/gameShip.ts), [src/client/game/gameStep.ts](../src/client/game/gameStep.ts), [src/client/game/gameStory.ts](../src/client/game/gameStory.ts), [src/client/game/gameSync.ts](../src/client/game/gameSync.ts), [src/client/game/gameTravel.ts](../src/client/game/gameTravel.ts)

### [src/client/game/gameRandom.ts](../src/client/game/gameRandom.ts)

The world's random lookup: random(seed, tick, thingId, purpose). No hidden state, so saves and prediction stay exact.

- **Layer:** client/game
- **Exports:** `gameRandom_PURPOSE`, `gameRandom_int`, `gameRandom_below`, `gameRandom_range`, `gameRandom_newSeed`
- **Imports:** —
- **Imported by:** [src/client/app/appFlight.ts](../src/client/app/appFlight.ts), [src/client/game/gameColony.ts](../src/client/game/gameColony.ts), [src/client/game/gameCrash.ts](../src/client/game/gameCrash.ts), [src/client/game/gameGrass.ts](../src/client/game/gameGrass.ts), [src/client/game/gameStory.ts](../src/client/game/gameStory.ts), [src/client/game/gameSuit.ts](../src/client/game/gameSuit.ts), [src/client/game/gameWorld.ts](../src/client/game/gameWorld.ts), [src/client/game/lifeBrain.ts](../src/client/game/lifeBrain.ts), [src/client/game/lifeHumans.ts](../src/client/game/lifeHumans.ts), [src/client/game/lifePlace.ts](../src/client/game/lifePlace.ts), [src/client/game/lifeSpecies.ts](../src/client/game/lifeSpecies.ts), [src/client/game/worldPlanet.ts](../src/client/game/worldPlanet.ts), [src/client/game/worldSystem.ts](../src/client/game/worldSystem.ts)

### [src/client/game/gameRecipes.ts](../src/client/game/gameRecipes.ts)

Fusion and crafting recipes: which things turn into what. Data only; gameRules.ts applies them.

- **Layer:** client/game
- **Exports:** `gameRecipes_FUSIONS`, `gameRecipes_CRAFTS`, `gameRecipes_fusion`, `gameRecipes_craft`, `GameRecipesFusion`, `GameRecipesCraft`
- **Imports:** —
- **Imported by:** [src/client/game/gameHands.ts](../src/client/game/gameHands.ts), [src/client/game/gameRobot.ts](../src/client/game/gameRobot.ts), [src/client/game/gameRules.ts](../src/client/game/gameRules.ts)

### [src/client/game/gameRobot.ts](../src/client/game/gameRobot.ts)

The ship's robot: asks for materials and a battery, repairs the ship step by step, then offers to craft.

- **Layer:** client/game
- **Exports:** `gameRobot_PHRASE`, `gameRobot_TUNING`, `gameRobot_place`, `gameRobot_wants`, `gameRobot_receive`, `gameRobot_tick`
- **Imports:** [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameEvents.ts](../src/client/game/gameEvents.ts), [src/client/game/gameRecipes.ts](../src/client/game/gameRecipes.ts), [src/client/game/hexGrid.ts](../src/client/game/hexGrid.ts), [src/client/game/thingTypes.ts](../src/client/game/thingTypes.ts)
- **Imported by:** [src/client/game/gameColony.ts](../src/client/game/gameColony.ts), [src/client/game/gameHands.ts](../src/client/game/gameHands.ts), [src/client/game/gameSetup.ts](../src/client/game/gameSetup.ts), [src/client/game/gameStep.ts](../src/client/game/gameStep.ts), [src/client/game/lifeBrain.ts](../src/client/game/lifeBrain.ts), [src/client/game/lifeHumans.ts](../src/client/game/lifeHumans.ts)

### [src/client/game/gameRules.ts](../src/client/game/gameRules.ts)

Rules every thing shares: damage, death (turning into its death result), fusion when things meet, crafting.

- **Layer:** client/game
- **Exports:** `gameRules_damage`, `gameRules_kill`, `gameRules_removeThing`, `gameRules_tryFusion`, `gameRules_craft`, `gameRules_worldCell`
- **Imports:** [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameEvents.ts](../src/client/game/gameEvents.ts), [src/client/game/gameRecipes.ts](../src/client/game/gameRecipes.ts), [src/client/game/hexGrid.ts](../src/client/game/hexGrid.ts), [src/client/game/lifeRelations.ts](../src/client/game/lifeRelations.ts), [src/client/game/thingTypes.ts](../src/client/game/thingTypes.ts)
- **Imported by:** [src/client/game/gameColony.ts](../src/client/game/gameColony.ts), [src/client/game/gameCrash.ts](../src/client/game/gameCrash.ts), [src/client/game/gameHands.ts](../src/client/game/gameHands.ts), [src/client/game/gameSave.ts](../src/client/game/gameSave.ts), [src/client/game/gameShip.ts](../src/client/game/gameShip.ts), [src/client/game/gameStep.ts](../src/client/game/gameStep.ts), [src/client/game/gameStory.ts](../src/client/game/gameStory.ts), [src/client/game/gameSuit.ts](../src/client/game/gameSuit.ts), [src/client/game/gameSurvival.ts](../src/client/game/gameSurvival.ts), [src/client/game/lifeBrain.ts](../src/client/game/lifeBrain.ts), [src/client/game/lifeHumans.ts](../src/client/game/lifeHumans.ts)

### [src/client/game/gameSave.ts](../src/client/game/gameSave.ts)

Save files (time machine): the whole state as a binary keyframe in base64 inside a small JSON wrapper.

- **Layer:** client/game
- **Exports:** `gameSave_FORMAT`, `gameSave_minutes`, `gameSave_write`, `gameSave_read`, `gameSave_assignSeats`, `GameSaveFile`
- **Imports:** [src/shared/config.ts](../src/shared/config.ts), [src/shared/peerProtocol.ts](../src/shared/peerProtocol.ts), [src/client/game/gameRules.ts](../src/client/game/gameRules.ts), [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameSync.ts](../src/client/game/gameSync.ts)
- **Imported by:** [src/client/app/appSave.ts](../src/client/app/appSave.ts), [src/client/app/appSession.ts](../src/client/app/appSession.ts)

### [src/client/game/gameSetup.ts](../src/client/game/gameSetup.ts)

Starts a flight's state: the world base from the seed (ground, generated types) and, for a new flight, its things and crew.

- **Layer:** client/game
- **Exports:** `gameSetup_base`, `gameSetup_new`, `GameSetupPlayer`
- **Imports:** [src/shared/peerProtocol.ts](../src/shared/peerProtocol.ts), [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameCrash.ts](../src/client/game/gameCrash.ts), [src/client/game/gameWorld.ts](../src/client/game/gameWorld.ts), [src/client/game/gameShip.ts](../src/client/game/gameShip.ts), [src/client/game/gameRobot.ts](../src/client/game/gameRobot.ts), [src/client/game/lifePlace.ts](../src/client/game/lifePlace.ts), [src/client/game/gameColony.ts](../src/client/game/gameColony.ts), [src/client/game/lifeSpecies.ts](../src/client/game/lifeSpecies.ts), [src/client/game/gamePlanets.ts](../src/client/game/gamePlanets.ts), [src/client/game/worldSystem.ts](../src/client/game/worldSystem.ts)
- **Imported by:** [src/client/app/appFlight.ts](../src/client/app/appFlight.ts), [src/client/game/gameSync.ts](../src/client/game/gameSync.ts), [src/lab/labWorld.ts](../src/lab/labWorld.ts)

### [src/client/game/gameShip.ts](../src/client/game/gameShip.ts)

Ship state: boarding and leaving, take-off, free XYZ flight pulled by every body's gravity, landing (or crashing).

- **Layer:** client/game
- **Exports:** `gameShip_TUNING`, `gameShip_PHRASE`, `gameShip_find`, `gameShip_isAboard`, `gameShip_board`, `gameShip_refuel`, `gameShip_leave`, `gameShip_control`, `gameShip_tick`, `gameShip_radius`
- **Imports:** [src/shared/peerProtocol.ts](../src/shared/peerProtocol.ts), [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameEvents.ts](../src/client/game/gameEvents.ts), [src/client/game/gameRules.ts](../src/client/game/gameRules.ts), [src/client/game/gamePlanets.ts](../src/client/game/gamePlanets.ts), [src/client/game/gameTravel.ts](../src/client/game/gameTravel.ts), [src/client/game/gameTrig.ts](../src/client/game/gameTrig.ts), [src/client/game/hexGrid.ts](../src/client/game/hexGrid.ts), [src/client/game/thingTypes.ts](../src/client/game/thingTypes.ts), [src/client/game/worldSystem.ts](../src/client/game/worldSystem.ts)
- **Imported by:** [src/client/app/appVoiceMix.ts](../src/client/app/appVoiceMix.ts), [src/client/game/gameHands.ts](../src/client/game/gameHands.ts), [src/client/game/gameSetup.ts](../src/client/game/gameSetup.ts), [src/client/game/gameStep.ts](../src/client/game/gameStep.ts)

### [src/client/game/gameState.ts](../src/client/game/gameState.ts)

The flight's game state (integers only) and the basic operations every rule uses: spawn, remove, move, stack.

- **Layer:** client/game
- **Exports:** `gameState_SLOT`, `gameState_create`, `gameState_newWorld`, `gameState_use`, `gameState_cellKey`, `gameState_spawn`, `gameState_newSuit`, `gameState_remove`, `gameState_moveTo`, `gameState_setHolder`, `gameState_at`, `gameState_heldBy`, `gameState_inSlot`, `gameState_groundAt`, `gameState_blocked`, `gameState_event`, `gameState_reindex`, `gameState_playerThing`, `GameStateThing`, `GameStateSuit`, `GameStatePlayer`, `GameStatePlanet`, `GameStateWorld`, `GameState`
- **Imports:** [src/shared/config.ts](../src/shared/config.ts), [src/shared/peerProtocol.ts](../src/shared/peerProtocol.ts), [src/client/game/hexGrid.ts](../src/client/game/hexGrid.ts), [src/client/game/worldSystem.ts](../src/client/game/worldSystem.ts), [src/client/game/lifeSpecies.ts](../src/client/game/lifeSpecies.ts), [src/client/game/thingTypes.ts](../src/client/game/thingTypes.ts)
- **Imported by:** [src/client/app/appFlight.ts](../src/client/app/appFlight.ts), [src/client/app/appHud.ts](../src/client/app/appHud.ts), [src/client/app/appLooks.ts](../src/client/app/appLooks.ts), [src/client/app/appSave.ts](../src/client/app/appSave.ts), [src/client/app/appView.ts](../src/client/app/appView.ts), [src/client/app/appVoiceMix.ts](../src/client/app/appVoiceMix.ts), [src/client/game/gameColony.ts](../src/client/game/gameColony.ts), [src/client/game/gameControls.ts](../src/client/game/gameControls.ts), [src/client/game/gameCrash.ts](../src/client/game/gameCrash.ts), [src/client/game/gameGrass.ts](../src/client/game/gameGrass.ts), [src/client/game/gameHands.ts](../src/client/game/gameHands.ts), [src/client/game/gameMove.ts](../src/client/game/gameMove.ts), [src/client/game/gamePause.ts](../src/client/game/gamePause.ts), [src/client/game/gamePlanets.ts](../src/client/game/gamePlanets.ts), [src/client/game/gameRobot.ts](../src/client/game/gameRobot.ts), [src/client/game/gameRules.ts](../src/client/game/gameRules.ts), [src/client/game/gameSave.ts](../src/client/game/gameSave.ts), [src/client/game/gameSetup.ts](../src/client/game/gameSetup.ts), [src/client/game/gameShip.ts](../src/client/game/gameShip.ts), [src/client/game/gameStep.ts](../src/client/game/gameStep.ts), [src/client/game/gameStory.ts](../src/client/game/gameStory.ts), [src/client/game/gameSuit.ts](../src/client/game/gameSuit.ts), [src/client/game/gameSurvival.ts](../src/client/game/gameSurvival.ts), [src/client/game/gameSync.ts](../src/client/game/gameSync.ts), [src/client/game/gameTravel.ts](../src/client/game/gameTravel.ts), [src/client/game/gameView.ts](../src/client/game/gameView.ts), [src/client/game/gameWorld.ts](../src/client/game/gameWorld.ts), [src/client/game/lifeBrain.ts](../src/client/game/lifeBrain.ts), [src/client/game/lifeHumans.ts](../src/client/game/lifeHumans.ts), [src/client/game/lifePlace.ts](../src/client/game/lifePlace.ts), [src/client/game/lifeRelations.ts](../src/client/game/lifeRelations.ts), [src/client/game/lifeWalk.ts](../src/client/game/lifeWalk.ts), [src/client/game/worldPlanet.ts](../src/client/game/worldPlanet.ts), [src/lab/labWorld.ts](../src/lab/labWorld.ts)

### [src/client/game/gameStep.ts](../src/client/game/gameStep.ts)

One game tick (host only): players' keys -> controls and walking, gravity, survival, then remember the keys.

- **Layer:** client/game
- **Exports:** `gameStep_tick`
- **Imports:** [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameControls.ts](../src/client/game/gameControls.ts), [src/client/game/gameEvents.ts](../src/client/game/gameEvents.ts), [src/client/game/gameMove.ts](../src/client/game/gameMove.ts), [src/client/game/gameHands.ts](../src/client/game/gameHands.ts), [src/client/game/hexGrid.ts](../src/client/game/hexGrid.ts), [src/client/game/thingTypes.ts](../src/client/game/thingTypes.ts), [src/client/game/gameRules.ts](../src/client/game/gameRules.ts), [src/client/game/gameShip.ts](../src/client/game/gameShip.ts), [src/client/game/gameRobot.ts](../src/client/game/gameRobot.ts), [src/client/game/lifeBrain.ts](../src/client/game/lifeBrain.ts), [src/client/game/lifeHumans.ts](../src/client/game/lifeHumans.ts), [src/client/game/gameStory.ts](../src/client/game/gameStory.ts), [src/client/game/gameSurvival.ts](../src/client/game/gameSurvival.ts), [src/client/game/gamePause.ts](../src/client/game/gamePause.ts), [src/client/game/gamePlanets.ts](../src/client/game/gamePlanets.ts)
- **Imported by:** [src/client/app/appFlight.ts](../src/client/app/appFlight.ts)

### [src/client/game/gameStory.ts](../src/client/game/gameStory.ts)

Story systems over time (VISION.md, ROADMAP phase 10): desperation, storms, eruptions, a planet exploding, a new crew landing.

- **Layer:** client/game
- **Exports:** `gameStory_TUNING`, `gameStory_tick`, `gameStory_interference`
- **Imports:** [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameEvents.ts](../src/client/game/gameEvents.ts), [src/client/game/gameRandom.ts](../src/client/game/gameRandom.ts), [src/client/game/gameRules.ts](../src/client/game/gameRules.ts), [src/client/game/gamePlanets.ts](../src/client/game/gamePlanets.ts), [src/client/game/hexGrid.ts](../src/client/game/hexGrid.ts), [src/client/game/lifeRelations.ts](../src/client/game/lifeRelations.ts), [src/client/game/gameColony.ts](../src/client/game/gameColony.ts), [src/client/game/thingTypes.ts](../src/client/game/thingTypes.ts)
- **Imported by:** [src/client/app/appVoiceMix.ts](../src/client/app/appVoiceMix.ts), [src/client/game/gameStep.ts](../src/client/game/gameStep.ts)

### [src/client/game/gameSuit.ts](../src/client/game/gameSuit.ts)

The suit: pack/unpack slots, helmet on/off, eating, giving/taking oxygen, recharging a tank, suit breaking.

- **Layer:** client/game
- **Exports:** `gameSuit_slotFor`, `gameSuit_pack`, `gameSuit_unpack`, `gameSuit_toggleHelmet`, `gameSuit_putOnHelmet`, `gameSuit_eat`, `gameSuit_transferOxygen`, `gameSuit_oxygenNear`, `gameSuit_nearBreathableShip`, `gameSuit_breakChance`
- **Imports:** [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameEvents.ts](../src/client/game/gameEvents.ts), [src/client/game/gameRandom.ts](../src/client/game/gameRandom.ts), [src/client/game/gameRules.ts](../src/client/game/gameRules.ts), [src/client/game/gameWorld.ts](../src/client/game/gameWorld.ts), [src/client/game/hexGrid.ts](../src/client/game/hexGrid.ts), [src/client/game/thingTypes.ts](../src/client/game/thingTypes.ts)
- **Imported by:** [src/client/game/gameControls.ts](../src/client/game/gameControls.ts), [src/client/game/gameHands.ts](../src/client/game/gameHands.ts), [src/client/game/gameSurvival.ts](../src/client/game/gameSurvival.ts), [src/client/game/lifeHumans.ts](../src/client/game/lifeHumans.ts)

### [src/client/game/gameSurvival.ts](../src/client/game/gameSurvival.ts)

Survival meters every tick for every astronaut: oxygen, feeding, battery, temperature, radiation; out of air.

- **Layer:** client/game
- **Exports:** `gameSurvival_benign`, `gameSurvival_tick`
- **Imports:** [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameEvents.ts](../src/client/game/gameEvents.ts), [src/client/game/gameRules.ts](../src/client/game/gameRules.ts), [src/client/game/gameSuit.ts](../src/client/game/gameSuit.ts), [src/client/game/thingTypes.ts](../src/client/game/thingTypes.ts)
- **Imported by:** [src/client/game/gameStep.ts](../src/client/game/gameStep.ts), [src/client/game/gameView.ts](../src/client/game/gameView.ts)

### [src/client/game/gameSync.ts](../src/client/game/gameSync.ts)

State <-> network: the host builds keyframes and motion (only what changed); a guest applies them to its copy.

- **Layer:** client/game
- **Exports:** `gameSync_tracker`, `gameSync_replica`, `gameSync_keyframe`, `gameSync_motion`, `gameSync_motionFor`, `gameSync_fromKeyframe`, `gameSync_applyMotion`, `gameSync_applyEvents`, `GameSyncTracker`, `GameSyncReplica`
- **Imports:** [src/shared/config.ts](../src/shared/config.ts), [src/shared/peerProtocol.ts](../src/shared/peerProtocol.ts), [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameEvents.ts](../src/client/game/gameEvents.ts), [src/client/game/gameSetup.ts](../src/client/game/gameSetup.ts), [src/client/game/gamePlanets.ts](../src/client/game/gamePlanets.ts)
- **Imported by:** [src/client/app/appFlight.ts](../src/client/app/appFlight.ts), [src/client/game/gameSave.ts](../src/client/game/gameSave.ts)

### [src/client/game/gameTravel.ts](../src/client/game/gameTravel.ts)

Changing planet: the ship and everything aboard move to the new planet's world, filled the first time.

- **Layer:** client/game
- **Exports:** `gameTravel_bodyPoint`, `gameTravel_land`
- **Imports:** [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gamePlanets.ts](../src/client/game/gamePlanets.ts), [src/client/game/gameCrash.ts](../src/client/game/gameCrash.ts), [src/client/game/gameTrig.ts](../src/client/game/gameTrig.ts), [src/client/game/gameWorld.ts](../src/client/game/gameWorld.ts), [src/client/game/hexGrid.ts](../src/client/game/hexGrid.ts), [src/client/game/lifePlace.ts](../src/client/game/lifePlace.ts), [src/client/game/gameColony.ts](../src/client/game/gameColony.ts), [src/client/game/worldSystem.ts](../src/client/game/worldSystem.ts)
- **Imported by:** [src/client/game/gameShip.ts](../src/client/game/gameShip.ts)

### [src/client/game/gameTrig.ts](../src/client/game/gameTrig.ts)

Integer trigonometry: a sine table of 4096 steps per turn, built with exact integer math (same in every browser).

- **Layer:** client/game
- **Exports:** `gameTrig_STEPS`, `gameTrig_ONE`, `gameTrig_sin`, `gameTrig_cos`, `gameTrig_angleAt`
- **Imports:** —
- **Imported by:** [src/client/app/appView.ts](../src/client/app/appView.ts), [src/client/game/gameMove.ts](../src/client/game/gameMove.ts), [src/client/game/gameShip.ts](../src/client/game/gameShip.ts), [src/client/game/gameTravel.ts](../src/client/game/gameTravel.ts), [src/client/game/gameView.ts](../src/client/game/gameView.ts), [src/client/game/worldSystem.ts](../src/client/game/worldSystem.ts)

### [src/client/game/gameView.ts](../src/client/game/gameView.ts)

What to draw, as plain data for the renderer: the grid once, then every visible thing each frame. No rules here.

- **Layer:** client/game
- **Exports:** `gameView_world`, `gameView_things`, `gameView_suit`, `gameView_TRANSLATOR`, `gameView_understands`, `gameView_sky`, `gameView_frameTurn`, `gameView_flight`, `GameViewWorld`, `GameViewThing`, `GameViewSuit`, `GameViewSky`, `GameViewFlight`
- **Imports:** [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/hexGrid.ts](../src/client/game/hexGrid.ts), [src/client/game/thingTypes.ts](../src/client/game/thingTypes.ts), [src/client/game/gameHands.ts](../src/client/game/gameHands.ts), [src/client/game/gameSurvival.ts](../src/client/game/gameSurvival.ts), [src/client/game/gameWorld.ts](../src/client/game/gameWorld.ts), [src/client/game/gameGrass.ts](../src/client/game/gameGrass.ts), [src/client/game/gameTrig.ts](../src/client/game/gameTrig.ts), [src/client/game/worldSystem.ts](../src/client/game/worldSystem.ts), [src/shared/config.ts](../src/shared/config.ts)
- **Imported by:** [src/client/app/appHud.ts](../src/client/app/appHud.ts), [src/client/app/appView.ts](../src/client/app/appView.ts), [src/client/game/gameCrash.ts](../src/client/game/gameCrash.ts), [src/lab/labWorld.ts](../src/lab/labWorld.ts)

### [src/client/game/gameWorld.ts](../src/client/game/gameWorld.ts)

Fills a new flight's planet from the seed (landmarks, loose things, the ship) and places astronauts with their suits.

- **Layer:** client/game
- **Exports:** `gameWorld_FULL`, `gameWorld_underSea`, `gameWorld_populate`, `gameWorld_addAstronaut`, `gameWorld_equip`
- **Imports:** [src/shared/config.ts](../src/shared/config.ts), [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameRandom.ts](../src/client/game/gameRandom.ts), [src/client/game/hexGrid.ts](../src/client/game/hexGrid.ts), [src/client/game/thingTypes.ts](../src/client/game/thingTypes.ts)
- **Imported by:** [src/client/game/gameColony.ts](../src/client/game/gameColony.ts), [src/client/game/gameSetup.ts](../src/client/game/gameSetup.ts), [src/client/game/gameSuit.ts](../src/client/game/gameSuit.ts), [src/client/game/gameTravel.ts](../src/client/game/gameTravel.ts), [src/client/game/gameView.ts](../src/client/game/gameView.ts), [src/client/game/lifeHumans.ts](../src/client/game/lifeHumans.ts), [src/client/game/lifePlace.ts](../src/client/game/lifePlace.ts)

### [src/client/game/hexGrid.ts](../src/client/game/hexGrid.ts)

The hex grid on an icosphere: cells (one per vertex), neighbor tables, 24-step directions and hops. Integer tables only.

- **Layer:** client/game
- **Exports:** `hexGrid_SCALE`, `hexGrid_STEPS`, `hexGrid_get`, `hexGrid_neighborAngle`, `hexGrid_slotOf`, `hexGrid_closestSlot`, `hexGrid_carryFacing`, `hexGrid_wrap`, `hexGrid_angleDistance`, `hexGrid_distance2`, `hexGrid_ring`, `hexGrid_nearestCell`, `HexGrid`
- **Imports:** —
- **Imported by:** [src/client/game/gameColony.ts](../src/client/game/gameColony.ts), [src/client/game/gameCrash.ts](../src/client/game/gameCrash.ts), [src/client/game/gameHands.ts](../src/client/game/gameHands.ts), [src/client/game/gameMove.ts](../src/client/game/gameMove.ts), [src/client/game/gamePlanets.ts](../src/client/game/gamePlanets.ts), [src/client/game/gameRobot.ts](../src/client/game/gameRobot.ts), [src/client/game/gameRules.ts](../src/client/game/gameRules.ts), [src/client/game/gameShip.ts](../src/client/game/gameShip.ts), [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameStep.ts](../src/client/game/gameStep.ts), [src/client/game/gameStory.ts](../src/client/game/gameStory.ts), [src/client/game/gameSuit.ts](../src/client/game/gameSuit.ts), [src/client/game/gameTravel.ts](../src/client/game/gameTravel.ts), [src/client/game/gameView.ts](../src/client/game/gameView.ts), [src/client/game/gameWorld.ts](../src/client/game/gameWorld.ts), [src/client/game/lifeBrain.ts](../src/client/game/lifeBrain.ts), [src/client/game/lifeHumans.ts](../src/client/game/lifeHumans.ts), [src/client/game/lifePlace.ts](../src/client/game/lifePlace.ts), [src/client/game/lifeRelations.ts](../src/client/game/lifeRelations.ts), [src/client/game/lifeWalk.ts](../src/client/game/lifeWalk.ts), [src/client/game/worldPlanet.ts](../src/client/game/worldPlanet.ts)

### [src/client/game/lifeBrain.ts](../src/client/game/lifeBrain.ts)

Living things each tick: plants spread; animals and intelligent beings get hungry and pick the best action.

- **Layer:** client/game
- **Exports:** `lifeBrain_ACTION`, `lifeBrain_TUNING`, `lifeBrain_hovers`, `lifeBrain_tick`, `lifeBrain_nearestCrew`, `lifeBrain_hops`
- **Imports:** [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameEvents.ts](../src/client/game/gameEvents.ts), [src/client/game/gameHands.ts](../src/client/game/gameHands.ts), [src/client/game/gameRobot.ts](../src/client/game/gameRobot.ts), [src/client/game/gameRandom.ts](../src/client/game/gameRandom.ts), [src/client/game/gameRules.ts](../src/client/game/gameRules.ts), [src/client/game/hexGrid.ts](../src/client/game/hexGrid.ts), [src/client/game/lifeSpecies.ts](../src/client/game/lifeSpecies.ts), [src/client/game/lifePlace.ts](../src/client/game/lifePlace.ts), [src/client/game/lifeRelations.ts](../src/client/game/lifeRelations.ts), [src/client/game/thingTypes.ts](../src/client/game/thingTypes.ts), [src/client/game/lifeWalk.ts](../src/client/game/lifeWalk.ts)
- **Imported by:** [src/client/game/gameStep.ts](../src/client/game/gameStep.ts), [src/client/game/lifeHumans.ts](../src/client/game/lifeHumans.ts)

### [src/client/game/lifeHumans.ts](../src/client/game/lifeHumans.ts)

NPC astronauts (colonists, other crews): breathe from their tank, stay near home, and pick an action each turn.

- **Layer:** client/game
- **Exports:** `lifeHumans_ACTION`, `lifeHumans_PHRASE`, `lifeHumans_TUNING`, `lifeHumans_tick`
- **Imports:** [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameColony.ts](../src/client/game/gameColony.ts), [src/client/game/gameEvents.ts](../src/client/game/gameEvents.ts), [src/client/game/gameHands.ts](../src/client/game/gameHands.ts), [src/client/game/gameRandom.ts](../src/client/game/gameRandom.ts), [src/client/game/gameRobot.ts](../src/client/game/gameRobot.ts), [src/client/game/gameRules.ts](../src/client/game/gameRules.ts), [src/client/game/gameSuit.ts](../src/client/game/gameSuit.ts), [src/client/game/gameWorld.ts](../src/client/game/gameWorld.ts), [src/client/game/hexGrid.ts](../src/client/game/hexGrid.ts), [src/client/game/lifeBrain.ts](../src/client/game/lifeBrain.ts), [src/client/game/lifeWalk.ts](../src/client/game/lifeWalk.ts), [src/client/game/thingTypes.ts](../src/client/game/thingTypes.ts)
- **Imported by:** [src/client/game/gameStep.ts](../src/client/game/gameStep.ts)

### [src/client/game/lifePlace.ts](../src/client/game/lifePlace.ts)

Puts the landing planet's life on it at flight start: home species where their habitat fits, plus visitors.

- **Layer:** client/game
- **Exports:** `lifePlace_FLY_HEIGHT`, `lifePlace_populate`, `lifePlace_fits`, `lifePlace_spawn`
- **Imports:** [src/shared/config.ts](../src/shared/config.ts), [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameRandom.ts](../src/client/game/gameRandom.ts), [src/client/game/lifeSpecies.ts](../src/client/game/lifeSpecies.ts), [src/client/game/gameWorld.ts](../src/client/game/gameWorld.ts), [src/client/game/hexGrid.ts](../src/client/game/hexGrid.ts), [src/client/game/thingTypes.ts](../src/client/game/thingTypes.ts)
- **Imported by:** [src/client/game/gameSetup.ts](../src/client/game/gameSetup.ts), [src/client/game/gameTravel.ts](../src/client/game/gameTravel.ts), [src/client/game/lifeBrain.ts](../src/client/game/lifeBrain.ts), [src/client/game/lifeWalk.ts](../src/client/game/lifeWalk.ts)

### [src/client/game/lifeRelations.ts](../src/client/game/lifeRelations.ts)

Relations of living things to the crew (0 enmity … 7 neutral … 14 friendship): damage worsens, sharing improves.

- **Layer:** client/game
- **Exports:** `lifeRelations_RANGE`, `lifeRelations_species`, `lifeRelations_isCrew`, `lifeRelations_hurt`, `lifeRelations_shared`
- **Imports:** [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/hexGrid.ts](../src/client/game/hexGrid.ts), [src/client/game/lifeSpecies.ts](../src/client/game/lifeSpecies.ts), [src/client/game/thingTypes.ts](../src/client/game/thingTypes.ts)
- **Imported by:** [src/client/game/gameColony.ts](../src/client/game/gameColony.ts), [src/client/game/gameRules.ts](../src/client/game/gameRules.ts), [src/client/game/gameStory.ts](../src/client/game/gameStory.ts), [src/client/game/lifeBrain.ts](../src/client/game/lifeBrain.ts)

### [src/client/game/lifeSpecies.ts](../src/client/game/lifeSpecies.ts)

The run's species from the seed: each placed on one planet, with its genome (shape, habitat, diet, anger, empathy…).

- **Layer:** client/game
- **Exports:** `lifeSpecies_TUNING`, `lifeSpecies_generate`, `lifeSpecies_register`, `lifeSpecies_type`, `LifeSpeciesHabitat`, `LifeSpeciesDiet`, `LifeSpeciesDef`
- **Imports:** [src/client/game/gameRandom.ts](../src/client/game/gameRandom.ts), [src/client/game/thingTypes.ts](../src/client/game/thingTypes.ts), [src/client/game/worldSystem.ts](../src/client/game/worldSystem.ts)
- **Imported by:** [src/client/game/gameSetup.ts](../src/client/game/gameSetup.ts), [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/lifeBrain.ts](../src/client/game/lifeBrain.ts), [src/client/game/lifePlace.ts](../src/client/game/lifePlace.ts), [src/client/game/lifeRelations.ts](../src/client/game/lifeRelations.ts), [src/client/game/lifeWalk.ts](../src/client/game/lifeWalk.ts), [src/lab/labBiota.ts](../src/lab/labBiota.ts)

### [src/client/game/lifeWalk.ts](../src/client/game/lifeWalk.ts)

How living things and NPC astronauts walk: one hop toward or away from a cell, and going around obstacles.

- **Layer:** client/game
- **Exports:** `lifeWalk_step`, `lifeWalk_faceToward`
- **Imports:** [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameEvents.ts](../src/client/game/gameEvents.ts), [src/client/game/gameMove.ts](../src/client/game/gameMove.ts), [src/client/game/hexGrid.ts](../src/client/game/hexGrid.ts), [src/client/game/lifeSpecies.ts](../src/client/game/lifeSpecies.ts), [src/client/game/lifePlace.ts](../src/client/game/lifePlace.ts)
- **Imported by:** [src/client/game/lifeBrain.ts](../src/client/game/lifeBrain.ts), [src/client/game/lifeHumans.ts](../src/client/game/lifeHumans.ts)

### [src/client/game/thingTypes.ts](../src/client/game/thingTypes.ts)

The fixed thing types (astronaut, rock, dust, tank…): one row of numbers each. Every behavior is a parameter here.

- **Layer:** client/game
- **Exports:** `thingTypes_FIXED`, `thingTypes_get`, `thingTypes_id`, `thingTypes_isGenerated`, `thingTypes_count`, `thingTypes_setGenerated`, `thingTypes_defaults`, `ThingTypesSize`, `ThingTypesHeldAction`, `ThingTypesDef`
- **Imports:** —
- **Imported by:** [src/client/app/appBubbles.ts](../src/client/app/appBubbles.ts), [src/client/app/appHud.ts](../src/client/app/appHud.ts), [src/client/game/gameColony.ts](../src/client/game/gameColony.ts), [src/client/game/gameCrash.ts](../src/client/game/gameCrash.ts), [src/client/game/gameHands.ts](../src/client/game/gameHands.ts), [src/client/game/gameMove.ts](../src/client/game/gameMove.ts), [src/client/game/gameRobot.ts](../src/client/game/gameRobot.ts), [src/client/game/gameRules.ts](../src/client/game/gameRules.ts), [src/client/game/gameShip.ts](../src/client/game/gameShip.ts), [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameStep.ts](../src/client/game/gameStep.ts), [src/client/game/gameStory.ts](../src/client/game/gameStory.ts), [src/client/game/gameSuit.ts](../src/client/game/gameSuit.ts), [src/client/game/gameSurvival.ts](../src/client/game/gameSurvival.ts), [src/client/game/gameView.ts](../src/client/game/gameView.ts), [src/client/game/gameWorld.ts](../src/client/game/gameWorld.ts), [src/client/game/lifeBrain.ts](../src/client/game/lifeBrain.ts), [src/client/game/lifeHumans.ts](../src/client/game/lifeHumans.ts), [src/client/game/lifePlace.ts](../src/client/game/lifePlace.ts), [src/client/game/lifeRelations.ts](../src/client/game/lifeRelations.ts), [src/client/game/lifeSpecies.ts](../src/client/game/lifeSpecies.ts), [src/lab/labWorld.ts](../src/lab/labWorld.ts)

### [src/client/game/worldPlanet.ts](../src/client/game/worldPlanet.ts)

A planet's surface from the seed: ground heights (mountains and valleys), sea level, materials, and its conditions.

- **Layer:** client/game
- **Exports:** `worldPlanet_MATERIAL`, `worldPlanet_SPIKES_MAX`, `worldPlanet_build`
- **Imports:** [src/shared/config.ts](../src/shared/config.ts), [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameRandom.ts](../src/client/game/gameRandom.ts), [src/client/game/hexGrid.ts](../src/client/game/hexGrid.ts), [src/client/game/worldSystem.ts](../src/client/game/worldSystem.ts)
- **Imported by:** [src/client/game/gameGrass.ts](../src/client/game/gameGrass.ts), [src/client/game/gamePlanets.ts](../src/client/game/gamePlanets.ts)

### [src/client/game/worldSystem.ts](../src/client/game/worldSystem.ts)

The run's solar system from the seed: a star, planets and moons on rails (position = function of time), and each

- **Layer:** client/game
- **Exports:** `worldSystem_generate`, `worldSystem_position`, `worldSystem_spin`, `WorldSystemAir`, `WorldSystemBody`, `WorldSystem`
- **Imports:** [src/client/game/gameRandom.ts](../src/client/game/gameRandom.ts), [src/client/game/gameTrig.ts](../src/client/game/gameTrig.ts)
- **Imported by:** [src/client/game/gameSetup.ts](../src/client/game/gameSetup.ts), [src/client/game/gameShip.ts](../src/client/game/gameShip.ts), [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameTravel.ts](../src/client/game/gameTravel.ts), [src/client/game/gameView.ts](../src/client/game/gameView.ts), [src/client/game/lifeSpecies.ts](../src/client/game/lifeSpecies.ts), [src/client/game/worldPlanet.ts](../src/client/game/worldPlanet.ts), [src/lab/labBiota.ts](../src/lab/labBiota.ts)

### [src/client/input/inputKeys.ts](../src/client/input/inputKeys.ts)

Keyboard input: tracks pressed keys and turns them into the `keys` bitmask through the player's bindings.

- **Layer:** client/input
- **Exports:** `inputKeys_DEFAULT_BINDINGS`, `inputKeys_start`, `inputKeys_setBindings`, `inputKeys_bindings`, `inputKeys_captureNext`, `inputKeys_read`, `InputKeysBindings`
- **Imports:** [src/shared/peerProtocol.ts](../src/shared/peerProtocol.ts)
- **Imported by:** [src/client/app/appFlight.ts](../src/client/app/appFlight.ts), [src/client/app/appHud.ts](../src/client/app/appHud.ts), [src/client/app/appSession.ts](../src/client/app/appSession.ts)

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

### [src/client/render/renderActor.ts](../src/client/render/renderActor.ts)

The astronaut's body (capsule torso, arms, flat-footed legs, dodecahedron head) and its animations: walk, one per action.

- **Layer:** client/render
- **Exports:** `renderActor_HELMET_RADIUS`, `renderActor_build`, `renderActor_setNight`, `renderActor_play`, `renderActor_update`, `RenderActorAction`
- **Imports:** [src/client/render/renderShapes.ts](../src/client/render/renderShapes.ts), `three`
- **Imported by:** [src/client/render/renderThings.ts](../src/client/render/renderThings.ts), [src/client/render/renderWorld.ts](../src/client/render/renderWorld.ts)

### [src/client/render/renderBatches.ts](../src/client/render/renderBatches.ts)

Draws every thing lying in the world as instanced meshes: one draw call per mesh part of a type, whatever the count.

- **Layer:** client/render
- **Exports:** `renderBatches_init`, `renderBatches_draw`
- **Imports:** [src/client/render/renderShapes.ts](../src/client/render/renderShapes.ts), `three`
- **Imported by:** [src/client/render/renderThings.ts](../src/client/render/renderThings.ts)

### [src/client/render/renderBubbles.ts](../src/client/render/renderBubbles.ts)

Text bubbles above things (NPC speech, the helper text over what a hand would act on): HTML labels placed over the 3D view each frame. Plain data in.

- **Layer:** client/render
- **Exports:** `renderBubbles_init`, `renderBubbles_update`, `RenderBubblesBubble`
- **Imports:** `three`
- **Imported by:** [src/client/app/appBubbles.ts](../src/client/app/appBubbles.ts), [src/client/render/renderWorld.ts](../src/client/render/renderWorld.ts)

### [src/client/render/renderCamera.ts](../src/client/render/renderCamera.ts)

Where the camera goes: behind the followed thing on a planet, behind the ship's nose in space, or an overview.

- **Layer:** client/render
- **Exports:** `renderCamera_worldPose`, `renderCamera_setSpace`, `renderCamera_space`, `renderCamera_follow`, `RenderCameraPose`
- **Imports:** [src/shared/config.ts](../src/shared/config.ts), `three`
- **Imported by:** [src/client/render/renderWorld.ts](../src/client/render/renderWorld.ts)

### [src/client/render/renderClouds.ts](../src/client/render/renderClouds.ts)

Clouds: clusters of flattened spheres floating over the planet, drifting and casting shadows.

- **Layer:** client/render
- **Exports:** `renderClouds_build`, `renderClouds_update`, `renderClouds_setLight`, `RenderCloudsLook`
- **Imports:** `three`
- **Imported by:** [src/client/render/renderWorld.ts](../src/client/render/renderWorld.ts)

### [src/client/render/renderGrass.ts](../src/client/render/renderGrass.ts)

The planet's grass: one instanced mesh per grass kind (blades + tip faces, two materials), bent by one global wind.

- **Layer:** client/render
- **Exports:** `renderGrass_build`, `renderGrass_field`, `renderGrass_groundTint`, `renderGrass_setWind`, `renderGrass_tick`, `RenderGrassKind`, `RenderGrassField`
- **Imports:** [src/client/render/renderGrassShape.ts](../src/client/render/renderGrassShape.ts), [src/client/render/renderTerrain.ts](../src/client/render/renderTerrain.ts), `three`
- **Imported by:** [src/client/render/renderShapes.ts](../src/client/render/renderShapes.ts), [src/client/render/renderWorld.ts](../src/client/render/renderWorld.ts)

### [src/client/render/renderGrassShape.ts](../src/client/render/renderGrassShape.ts)

One grass tuft's geometry from a kind's numbers: curved tapered blades (group 0) and flat tip faces (group 1).

- **Layer:** client/render
- **Exports:** `renderGrassShape_build`, `RenderGrassShapeKind`
- **Imports:** `three`
- **Imported by:** [src/client/render/renderGrass.ts](../src/client/render/renderGrass.ts)

### [src/client/render/renderLineup.ts](../src/client/render/renderLineup.ts)

A turntable of thing shapes side by side (used by the biota lab): plain data in, its own small Three.js scene.

- **Layer:** client/render
- **Exports:** `renderLineup_show`, `RenderLineupItem`
- **Imports:** [src/client/render/renderShapes.ts](../src/client/render/renderShapes.ts), `three`
- **Imported by:** [src/lab/labBiota.ts](../src/lab/labBiota.ts)

### [src/client/render/renderMarkers.ts](../src/client/render/renderMarkers.ts)

Space view helpers: name + distance labels on far bodies (HTML over the 3D view) and the ship's heading line.

- **Layer:** client/render
- **Exports:** `renderMarkers_init`, `renderMarkers_update`, `RenderMarkersBody`
- **Imports:** `three`
- **Imported by:** [src/client/render/renderWorld.ts](../src/client/render/renderWorld.ts)

### [src/client/render/renderShapes.ts](../src/client/render/renderShapes.ts)

Low-poly meshes for each thing type (and generated species from their look numbers). Built once per type, then cloned.

- **Layer:** client/render
- **Exports:** `renderShapes_material`, `renderShapes_smooth`, `renderShapes_build`, `RenderShapesLook`
- **Imports:** [src/client/render/renderGrass.ts](../src/client/render/renderGrass.ts), `three`, `three`, `three`
- **Imported by:** [src/client/app/appLooks.ts](../src/client/app/appLooks.ts), [src/client/render/renderActor.ts](../src/client/render/renderActor.ts), [src/client/render/renderBatches.ts](../src/client/render/renderBatches.ts), [src/client/render/renderLineup.ts](../src/client/render/renderLineup.ts), [src/client/render/renderThings.ts](../src/client/render/renderThings.ts), [src/client/render/renderWorld.ts](../src/client/render/renderWorld.ts)

### [src/client/render/renderSky.ts](../src/client/render/renderSky.ts)

Turns the game's integer sky (sun direction, bodies on rails) and a planet's hue into drawable floats and colors.

- **Layer:** client/render
- **Exports:** `renderSky_fromIntegers`, `renderSky_trueScale`, `renderSky_palette`, `renderSky_cloudCount`, `renderSky_color`, `RenderSkyInput`
- **Imports:** [src/client/render/renderWorld.ts](../src/client/render/renderWorld.ts)
- **Imported by:** [src/client/app/appView.ts](../src/client/app/appView.ts), [src/lab/labWorld.ts](../src/lab/labWorld.ts)

### [src/client/render/renderTerrain.ts](../src/client/render/renderTerrain.ts)

The planet's ground drawn from the grid: one vertex per cell, the icosphere's triangles, colors per material and height.

- **Layer:** client/render
- **Exports:** `renderTerrain_cellDirection`, `renderTerrain_build`, `RenderTerrainInput`
- **Imports:** `three`
- **Imported by:** [src/client/render/renderGrass.ts](../src/client/render/renderGrass.ts), [src/client/render/renderThings.ts](../src/client/render/renderThings.ts), [src/client/render/renderWorld.ts](../src/client/render/renderWorld.ts)

### [src/client/render/renderThings.ts](../src/client/render/renderThings.ts)

Keeps one transform per visible thing and slides it smoothly from cell to cell; lying things draw instanced, held ones and astronauts as their own objects.

- **Layer:** client/render
- **Exports:** `renderThings_init`, `renderThings_setLooks`, `renderThings_get`, `renderThings_play`, `renderThings_update`, `renderThings_transform`, `renderThings_setFirstNeighbors`, `RenderThingsThing`
- **Imports:** [src/client/render/renderActor.ts](../src/client/render/renderActor.ts), [src/client/render/renderBatches.ts](../src/client/render/renderBatches.ts), [src/client/render/renderShapes.ts](../src/client/render/renderShapes.ts), [src/client/render/renderTerrain.ts](../src/client/render/renderTerrain.ts), `three`
- **Imported by:** [src/client/render/renderWorld.ts](../src/client/render/renderWorld.ts)

### [src/client/render/renderWorld.ts](../src/client/render/renderWorld.ts)

The renderer's whole contract: set up, set the planet scene, draw a frame (things, follow camera, sky). Plain data in.

- **Layer:** client/render
- **Exports:** `renderWorld_create`, `renderWorld_setScene`, `renderWorld_draw`, `renderWorld_scale`, `RenderWorldVec3`, `RenderWorldScene`, `RenderWorldAction`, `RenderWorldSky`, `RenderWorldFrame`, `RenderWorldThing`
- **Imports:** [src/client/render/renderActor.ts](../src/client/render/renderActor.ts), [src/client/render/renderBubbles.ts](../src/client/render/renderBubbles.ts), [src/client/render/renderClouds.ts](../src/client/render/renderClouds.ts), [src/client/render/renderGrass.ts](../src/client/render/renderGrass.ts), [src/client/render/renderShapes.ts](../src/client/render/renderShapes.ts), [src/client/render/renderTerrain.ts](../src/client/render/renderTerrain.ts), [src/client/render/renderCamera.ts](../src/client/render/renderCamera.ts), [src/client/render/renderMarkers.ts](../src/client/render/renderMarkers.ts), [src/client/render/renderThings.ts](../src/client/render/renderThings.ts), `three`
- **Imported by:** [src/client/app/appActions.ts](../src/client/app/appActions.ts), [src/client/app/appSession.ts](../src/client/app/appSession.ts), [src/client/app/appView.ts](../src/client/app/appView.ts), [src/client/render/renderSky.ts](../src/client/render/renderSky.ts), [src/lab/labWorld.ts](../src/lab/labWorld.ts)

### [src/client/ui/fpsMeter.ts](../src/client/ui/fpsMeter.ts)

A small frames-per-second readout in a corner (shown with the ?fps test flag): fps, slowest frame, render scale.

- **Layer:** client/ui
- **Exports:** `fpsMeter_frame`
- **Imports:** —
- **Imported by:** [src/client/app/appSession.ts](../src/client/app/appSession.ts)

### [src/client/ui/hudScreen.ts](../src/client/ui/hudScreen.ts)

The in-flight HUD: suit meters and outside measurements in separate boxes (instruments can be broken), alerts, what each hand holds, storage, minutes, a short log.

- **Layer:** client/ui
- **Exports:** `hudScreen_mount`, `hudScreen_hide`, `hudScreen_show`, `HudScreenMeter`, `HudScreenView`
- **Imports:** [src/client/ui/uiText.ts](../src/client/ui/uiText.ts)
- **Imported by:** [src/client/app/appHud.ts](../src/client/app/appHud.ts), [src/client/app/appSession.ts](../src/client/app/appSession.ts)

### [src/client/ui/menuScreen.ts](../src/client/ui/menuScreen.ts)

The HTML overlay: start screen, crew waiting room, in-flight bar, messages. Shows what it is given; reports clicks.

- **Layer:** client/ui
- **Exports:** `menuScreen_mount`, `menuScreen_showStart`, `menuScreen_showCrew`, `menuScreen_showFlight`, `menuScreen_showMessage`, `MenuScreenActions`, `MenuScreenStartView`, `MenuScreenMember`, `MenuScreenCrewView`, `MenuScreenFlightView`
- **Imports:** [src/shared/config.ts](../src/shared/config.ts)
- **Imported by:** [src/client/app/appSession.ts](../src/client/app/appSession.ts)

### [src/client/ui/pauseScreen.ts](../src/client/ui/pauseScreen.ts)

In-flight panels: pause menu (ready list, save, controls, abort, leave), key bindings, and the game-over panel.

- **Layer:** client/ui
- **Exports:** `pauseScreen_mount`, `pauseScreen_hide`, `pauseScreen_isOpen`, `pauseScreen_showPause`, `pauseScreen_showControls`, `pauseScreen_showGameOver`, `pauseScreen_codeName`, `PauseScreenActions`, `PauseScreenPauseView`, `PauseScreenControlsView`, `PauseScreenGameOverView`
- **Imports:** [src/client/ui/uiText.ts](../src/client/ui/uiText.ts)
- **Imported by:** [src/client/app/appHud.ts](../src/client/app/appHud.ts), [src/client/app/appSession.ts](../src/client/app/appSession.ts)

### [src/client/ui/uiPhrases.ts](../src/client/ui/uiPhrases.ts)

What NPCs say in their text bubbles (robots, intelligent beings), in English and Spanish. Ids match gameRobot_PHRASE.

- **Layer:** client/ui
- **Exports:** `uiPhrases_text`, `uiPhrases_garble`
- **Imports:** [src/client/ui/uiText.ts](../src/client/ui/uiText.ts)
- **Imported by:** [src/client/app/appBubbles.ts](../src/client/app/appBubbles.ts)

### [src/client/ui/uiText.ts](../src/client/ui/uiText.ts)

UI words in English and Spanish, chosen from the browser's language. Every visible text goes through uiText_t.

- **Layer:** client/ui
- **Exports:** `uiText_language`, `uiText_setLanguage`, `uiText_t`, `uiText_thing`, `UiTextLanguage`, `UiTextId`
- **Imports:** —
- **Imported by:** [src/client/app/appBubbles.ts](../src/client/app/appBubbles.ts), [src/client/app/appHud.ts](../src/client/app/appHud.ts), [src/client/ui/hudScreen.ts](../src/client/ui/hudScreen.ts), [src/client/ui/pauseScreen.ts](../src/client/ui/pauseScreen.ts), [src/client/ui/uiPhrases.ts](../src/client/ui/uiPhrases.ts)

### [src/client/ui/voiceButton.ts](../src/client/ui/voiceButton.ts)

The small microphone button (bottom-left corner): shows mic on / muted / no mic; reports clicks.

- **Layer:** client/ui
- **Exports:** `voiceButton_mount`, `voiceButton_show`, `VoiceButtonView`
- **Imports:** —
- **Imported by:** [src/client/app/appVoice.ts](../src/client/app/appVoice.ts)

### [src/lab/labBiota.ts](../src/lab/labBiota.ts)

The biota lab (dev only): seed -> the run's species with their genome numbers, and their shapes on a turntable.

- **Layer:** lab
- **Exports:** —
- **Imports:** [src/client/game/lifeSpecies.ts](../src/client/game/lifeSpecies.ts), [src/client/game/worldSystem.ts](../src/client/game/worldSystem.ts), [src/client/render/renderLineup.ts](../src/client/render/renderLineup.ts)
- **Imported by:** —

### [src/lab/labWorld.ts](../src/lab/labWorld.ts)

The world lab (dev only): seed + difficulty -> solar system table, landing planet from orbit with its things. Drag to turn.

- **Layer:** lab
- **Exports:** —
- **Imports:** [src/shared/config.ts](../src/shared/config.ts), [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameSetup.ts](../src/client/game/gameSetup.ts), [src/client/game/gameView.ts](../src/client/game/gameView.ts), [src/client/game/thingTypes.ts](../src/client/game/thingTypes.ts), [src/client/render/renderSky.ts](../src/client/render/renderSky.ts), [src/client/render/renderWorld.ts](../src/client/render/renderWorld.ts)
- **Imported by:** —

### [src/server/lobbyRooms.ts](../src/server/lobbyRooms.ts)

Crew rooms as pure data: members, host, phase, joining, leaving, rejoining. Knows nothing about sockets or time.

- **Layer:** server
- **Exports:** `lobbyRooms_create`, `lobbyRooms_setCrew`, `lobbyRooms_get`, `lobbyRooms_join`, `lobbyRooms_setName`, `lobbyRooms_leave`, `lobbyRooms_disconnect`, `lobbyRooms_makeHost`, `lobbyRooms_takeOff`, `lobbyRooms_endFlight`, `lobbyRooms_sweep`, `lobbyRooms_toProtocol`, `LobbyRoomsMember`, `LobbyRoomsRoom`, `LobbyRoomsJoinResult`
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
- **Exports:** `config_SERVER_PORT`, `config_LOBBY_PATH`, `config_MAX_PLAYERS_PER_ROOM`, `config_ROOM_ID_LENGTH`, `config_NICKNAME_MAX_LENGTH`, `config_CREW_NAME_MAX_LENGTH`, `config_DEVELOPER_EMAIL`, `config_DEFAULT_NICKNAME`, `config_OFFLINE_GRACE_MS`, `config_TICK_RATE_HZ`, `config_PLANET_RADIUS`, `config_GRID_SUBDIVISION`, `config_Z_UNITS_PER_STEP`, `config_Z_UNITS_PER_LAYER`, `config_Z_UNIT_SIZE`, `config_HOP_TICKS`, `config_HOP_TICKS_SLOW`, `config_TURN_TICKS`, `config_FOLLOW`, `config_CAMERA`, `config_STEP_UP`, `config_JUMP_SPEED`, `config_GRAVITY`, `config_KEYFRAME_TICKS`, `config_MOTION_REPEAT_TICKS`, `config_TAP_TICKS`, `config_DROP_TICKS`, `config_UNPACK_TICKS`, `config_HELMET_TICKS`, `config_DUCK_TICKS`, `config_JUMP_CROUCH_TICKS`, `config_THROW_MAX_HOPS`, `config_STORAGE_CAPACITY`, `config_ICE_SERVERS`
- **Imports:** —
- **Imported by:** [src/client/app/appFlight.ts](../src/client/app/appFlight.ts), [src/client/app/appSave.ts](../src/client/app/appSave.ts), [src/client/app/appSession.ts](../src/client/app/appSession.ts), [src/client/app/appView.ts](../src/client/app/appView.ts), [src/client/game/gameControls.ts](../src/client/game/gameControls.ts), [src/client/game/gameHands.ts](../src/client/game/gameHands.ts), [src/client/game/gameMove.ts](../src/client/game/gameMove.ts), [src/client/game/gameSave.ts](../src/client/game/gameSave.ts), [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameSync.ts](../src/client/game/gameSync.ts), [src/client/game/gameView.ts](../src/client/game/gameView.ts), [src/client/game/gameWorld.ts](../src/client/game/gameWorld.ts), [src/client/game/lifePlace.ts](../src/client/game/lifePlace.ts), [src/client/game/worldPlanet.ts](../src/client/game/worldPlanet.ts), [src/client/net/lobbySocket.ts](../src/client/net/lobbySocket.ts), [src/client/net/peerLink.ts](../src/client/net/peerLink.ts), [src/client/net/voiceLink.ts](../src/client/net/voiceLink.ts), [src/client/render/renderCamera.ts](../src/client/render/renderCamera.ts), [src/client/ui/menuScreen.ts](../src/client/ui/menuScreen.ts), [src/lab/labWorld.ts](../src/lab/labWorld.ts), [src/server/lobbyRooms.ts](../src/server/lobbyRooms.ts), [src/server/lobbyServer.ts](../src/server/lobbyServer.ts), [src/server/main.ts](../src/server/main.ts)

### [src/shared/hallOfFame.ts](../src/shared/hallOfFame.ts)

The hall of fame shown on the start screen: the best crew so far. The developer edits this by hand.

- **Layer:** shared
- **Exports:** `hallOfFame_ENTRY`, `HallOfFameEntry`
- **Imports:** —
- **Imported by:** [src/client/app/appSession.ts](../src/client/app/appSession.ts)

### [src/shared/peerProtocol.ts](../src/shared/peerProtocol.ts)

Binary messages between the crew host and guests over WebRTC. The host is the source of truth.

- **Layer:** shared
- **Exports:** `peerProtocol_KEY`, `peerProtocol_THING_FIELDS`, `peerProtocol_SUIT_FIELDS`, `peerProtocol_HEADER_FIELDS`, `peerProtocol_encode`, `peerProtocol_decode`, `peerProtocol_blank`, `peerProtocol_writeRecord`, `peerProtocol_readRecord`, `peerProtocol_writeList`, `peerProtocol_readList`, `PeerProtocolKeyName`, `PeerProtocolThing`, `PeerProtocolSuit`, `PeerProtocolHeader`, `PeerProtocolPlayer`, `PeerProtocolEvent`, `PeerProtocolKeyframe`, `PeerProtocolMotion`, `PeerProtocolEvents`, `PeerProtocolHostMessage`, `PeerProtocolGuestMessage`
- **Imports:** [src/shared/byteBuffer.ts](../src/shared/byteBuffer.ts)
- **Imported by:** [src/client/app/appActions.ts](../src/client/app/appActions.ts), [src/client/app/appBubbles.ts](../src/client/app/appBubbles.ts), [src/client/app/appFlight.ts](../src/client/app/appFlight.ts), [src/client/app/appHud.ts](../src/client/app/appHud.ts), [src/client/game/gameControls.ts](../src/client/game/gameControls.ts), [src/client/game/gameEvents.ts](../src/client/game/gameEvents.ts), [src/client/game/gameMove.ts](../src/client/game/gameMove.ts), [src/client/game/gamePause.ts](../src/client/game/gamePause.ts), [src/client/game/gameSave.ts](../src/client/game/gameSave.ts), [src/client/game/gameSetup.ts](../src/client/game/gameSetup.ts), [src/client/game/gameShip.ts](../src/client/game/gameShip.ts), [src/client/game/gameState.ts](../src/client/game/gameState.ts), [src/client/game/gameSync.ts](../src/client/game/gameSync.ts), [src/client/input/inputKeys.ts](../src/client/input/inputKeys.ts)

### [src/shared/protocol.ts](../src/shared/protocol.ts)

Messages between browser and lobby server over WebSocket: crew rooms, host handover and WebRTC signaling.

- **Layer:** shared
- **Exports:** `protocol_encode`, `protocol_decode`, `ProtocolPhase`, `ProtocolEndReason`, `ProtocolMember`, `ProtocolRoomState`, `ProtocolSignalData`, `ProtocolClientMessage`, `ProtocolServerMessage`
- **Imports:** —
- **Imported by:** [src/client/app/appPeers.ts](../src/client/app/appPeers.ts), [src/client/app/appSession.ts](../src/client/app/appSession.ts), [src/client/app/appVoice.ts](../src/client/app/appVoice.ts), [src/client/net/lobbySocket.ts](../src/client/net/lobbySocket.ts), [src/client/net/peerLink.ts](../src/client/net/peerLink.ts), [src/client/net/voiceLink.ts](../src/client/net/voiceLink.ts), [src/server/lobbyRooms.ts](../src/server/lobbyRooms.ts), [src/server/lobbyServer.ts](../src/server/lobbyServer.ts)
