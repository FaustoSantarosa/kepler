# Code map

How the project is organized, what depends on what, and why. This file is written by hand.
Its partner, [CODEMAP.generated.md](CODEMAP.generated.md), lists every file and every import and is rebuilt by `npm run codemap`, so it is always exact.

## 1. The big picture

```mermaid
flowchart LR
  S["Server<br/>src/server<br/>page + crews"]
  H["Host browser<br/>runs the game"]
  G1["Guest browser"]
  G2["Guest browser"]
  H <-- "WebSocket /ws: crew + handshake" --> S
  G1 <-- "WebSocket /ws" --> S
  G2 <-- "WebSocket /ws" --> S
  H <== "WebRTC: state / input" ==> G1
  H <== "WebRTC: state / input" ==> G2
```

| Connection | Carries | Message shapes defined in |
|---|---|---|
| Browser ↔ server (WebSocket `/ws`) | create/join crew, nicknames, make host, take off, end flight, WebRTC handshake | [src/shared/protocol.ts](../src/shared/protocol.ts) |
| Host ↔ guest (WebRTC data channel) | guest → host: input. host → guests: the whole game state (snapshot) | [src/shared/peerProtocol.ts](../src/shared/peerProtocol.ts) |
| Every member ↔ every member (WebRTC audio only) | microphones (voice call); effects applied by the listener from the game state ([0010](decisions/0010-voice-mesh.md)) | handshake: `signal` with `voice: true` in [protocol.ts](../src/shared/protocol.ts) |

**One server, one address.** The same Node program serves the game page (from `dist/`) and the WebSocket at `/ws`, locally (`npm run dev`) and online. The browser connects to `/ws` on whatever address the page came from. [decisions/0005](decisions/0005-local-equals-deployed.md)

**The host holds the truth.** Only the host simulates. Guests send what they *want* (keys) and draw what the host *says*. The server never sees game traffic and never runs the game. [decisions/0001](decisions/0001-host-authority-and-p2p.md)

**The server holds the crew.** Who is in a crew, their names, who is online, who is host, and whether the crew is waiting or flying. It sends the whole crew to every member after each change. [decisions/0004](decisions/0004-crews-and-host-handover.md)

**Solo needs no server.** A solo flight runs the same host code with one player and never opens the WebSocket.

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
| `server` | Serve page, keep crews, forward handshake | Run the game |
| `client/app` | Entry, link/flags, screens, flight loop, peer links | Real game/network/drawing work |
| `client/net` | WebSocket + WebRTC plumbing | Interpret game content |
| `client/game` | State + rules (pure) | DOM, network, Three.js, timers |
| `client/input` | Keys → intent | Move anything |
| `client/render` | Three.js drawing from plain data ([0006](decisions/0006-renderer-behind-a-plain-data-contract.md)) | Change state; know network or game types |
| `client/ui` | HTML overlay | Decide anything; network |

Inside `client/app`: `appSession` (modes, screens, server messages) uses `appFlight` (the running flight), `appPeers` (which WebRTC links should exist), `urlFlags` (the address bar) and `localMemory` (what the browser remembers).

## 3. What happens, step by step (with the files involved)

**Start screen** (`menuScreen_showStart`): nickname + **Flight solo** + **Wait for crew** (disabled without a nickname). The page reads the address first (`urlFlags_read`): `?solo` jumps to solo, `?room=<id>` joins that crew.

**Solo** → `appSession_flySolo` → `appFlight_startAsHost` with one player. Address becomes `?solo`. No server.

**Crew**
1. **Wait for crew** → WebSocket opens (`lobbySocket_connect`) → `createRoom` → server `lobbyRooms_create` → `joined` (your member id, a rejoin token, the crew). Address becomes `?room=<id>`; "Copy crew link" copies it.
2. **Friend opens the link** → `joinRoom` (+ rejoin token if this browser was in that crew) → listed with an empty slot until they confirm a nickname (`setName`).
3. Every change → server sends `room` (the whole crew) → `appSession_applyRoom` updates the screen and `appPeers_sync` opens/closes WebRTC links (host ↔ each online member).
4. Host's button: **Flight solo** when alone (closes the crew, then solo) or **Take off** (enabled when every slot has a name). Host can **Make host** someone else.
5. **Take off** → server sets phase `flying` → everyone's `appSession_applyRoom` starts `appFlight` as host or guest. Nobody new can join now.
6. **Every tick (20/s)**: guest sends `input` to host; host steps every planet with a crew member on it (`gameStep_tick`, `gamePlanets`), sends each guest the motion of its own planet, events to all, and a keyframe of everything every few seconds.
7. **Every frame**: `renderWorld_draw(appFlight_players())`. Drawing runs on animation frames, the game on its own timer: a slow frame never slows the game.
8. **Someone leaves or drops** in flight → their character stays, idle (`appFlight_setIdle`). If it was the host, the server names the next online member host and that browser rebuilds the game from its last snapshot (`gameState_fromSnapshot`). Reopening the link rejoins the flight (not as host).
9. **Abort mission** (host) or, later, game over → `endFlight` → phase `waiting` → everyone back in the waiting room, new friends can join.

## 4. Where do I change…

| I want to… | Go to |
|---|---|
| Change speed, planet size, crew size, tick rate, offline grace time | `src/shared/config.ts` |
| Change how players move | `src/client/game/gameMove.ts` (hop, heading follow: turning toward the averaged walk direction, tuning in `config_FOLLOW` in `src/shared/config.ts`, what is too high to step onto (`gameMove_tooHigh`; terrain never is), bump into obstacles, jump, fall); speeds in `src/shared/config.ts`; animals/NPCs going around obstacles: `lifeWalk_step` / `lifeWalk_follow` in `src/client/game/lifeWalk.ts`; the bump's lunge: `renderActor.ts` (astronauts), `renderThings.ts` (others) |
| Change hand keys and gestures | `src/client/game/gameControls.ts`, `gameHands.ts`, `gameSuit.ts` |
| Change meters (oxygen, food, battery…) | `src/client/game/gameSurvival.ts` |
| Add a thing type | `src/client/game/thingTypes.ts` + a shape in `src/client/render/renderShapes.ts` + names in `src/client/ui/uiText.ts` |
| Add a recipe (fusion / crafting) | `src/client/game/gameRecipes.ts` |
| Add a field to things/suits/header | `gameState.ts` + append to the `*_FIELDS` list in `src/shared/peerProtocol.ts` (keyframe must carry the whole state) |
| Change planets, the solar system, terrain | `src/client/game/worldSystem.ts`, `worldPlanet.ts`; view them in the world lab (`npm run lab`) |
| Change the crash and difficulty | `src/client/game/gameCrash.ts` |
| Change save files / loading | `src/client/game/gameSave.ts` (format), `src/client/app/appSave.ts` (download, mail, seats) |
| Change species generation / behavior / relations | `src/client/game/lifeSpecies.ts`, `lifeBrain.ts`, `lifeRelations.ts`; view them in the biota lab (`npm run lab` → `/biota.html`) |
| Change other humans: the colony and other crews by arrival time, the new crew landing, NPC astronauts' behavior | `src/client/game/gameColony.ts` (plan from the seed, placement, gifts; tunables `gameColony_TUNING`), `lifeHumans.ts` (behavior, phrases 20+); story timing in `gameStory.ts`; texts `src/client/ui/uiPhrases.ts`, `uiText.ts` |
| Change the robot / NPC speech | `src/client/game/gameRobot.ts` (rules, phrase ids), `src/client/ui/uiPhrases.ts` (texts), `src/client/app/appBubbles.ts` |
| Change ship flight, boarding, landing, travel, refuelling | `src/client/game/gameShip.ts`, `gameTravel.ts`; ship numbers are header fields in `src/shared/peerProtocol.ts` |
| Change the space view (flying aboard) | frame and sky: `appView_frame` in `src/client/app/appView.ts`, `gameView_sky` / `gameView_frameTurn`; true-scale bodies `renderSky_trueScale`; camera `src/client/render/renderCamera.ts`; labels and heading line `renderMarkers.ts` |
| Change which planets are simulated (split crew) or what each guest receives | `src/client/game/gamePlanets.ts`, `gameSync_motionFor` in `gameSync.ts` ([0011](decisions/0011-split-crew-worlds.md)) |
| Change the hall of fame | `src/shared/hallOfFame.ts` |
| Add a test flag (`?something`) | `src/client/app/urlFlags.ts` (instructions at the top) + `docs/TESTING.md` |
| Change crew rules (joining, host, offline) | `src/server/lobbyRooms.ts` |
| Add a crew/server message | `src/shared/protocol.ts`, `src/server/lobbyServer.ts`, `appSession_onServerMessage` |
| Change the menus | `src/client/ui/menuScreen.ts` (looks) + `appSession_crewView` (what is shown) + `src/client/app/style.css` |
| Change the walking camera (distance, height, duck / jump poses, field of view) | values in `config_CAMERA` in `src/shared/config.ts`; code in `renderCamera_follow` in `src/client/render/renderCamera.ts`; the duck/air flags come from `gameView_things` (`crouch`, `airborne`) |
| Change how things look in 3D | `src/client/render/renderWorld.ts` (lights, shadows, camera), `renderShapes.ts` (meshes) |
| Change the astronaut's body or its animations | `src/client/render/renderActor.ts`; which event plays which animation: `src/client/app/appActions.ts` |
| Change grass or clouds | Which grass kinds a planet gets (archetypes, ranges, colors, tips) and where they grow: `src/client/game/gameGrass.ts`. How a kind is built (blades, bending, tip shapes): `src/client/render/renderGrassShape.ts`; wind, materials and ground tint: `renderGrass.ts`. Clouds: `renderClouds.ts`, cloud counts per planet in `renderSky.ts` |
| Change what is scattered on a new planet | `src/client/game/gameWorld.ts` |
| Change the HUD / pause / game-over panels | `src/client/ui/hudScreen.ts`, `pauseScreen.ts`, glue in `src/client/app/appHud.ts` |
| Change the helper text over the thing in front ("J Grab") | what a tap would do: `gameHands_preview` in `src/client/game/gameHands.ts` (keep in step with `gameHands_tap`); texts `verb_*` in `uiText.ts`; layout `appHud_handHints`; label drawn by `renderBubbles.ts` |
| Change when the outside box says "benign ambient" | `gameSurvival_benign` in `src/client/game/gameSurvival.ts` |
| Change the translator (who is understood) | `gameView_understands` in `src/client/game/gameView.ts`; broken on arrival in `gameCrash.ts`; gibberish `uiPhrases_garble` |
| Swap the drawing library | `src/client/render/` only; keep `renderWorld_create`/`renderWorld_draw` and their types |
| Add a control (key, touch) | `src/client/input/` |
| Change how voices sound (damage, helmet off distance, interference) | `src/client/app/appVoiceMix.ts` (numbers), `src/client/net/voiceEffects.ts` (sound) |
| Change the voice call links / microphone | `src/client/net/voiceLink.ts`, `voiceMic.ts`, glue `src/client/app/appVoice.ts` |
| Change how it is hosted online | `render.yaml`, `src/server/main.ts`, `src/server/staticFiles.ts` |

## 5. Conventions that make the code easy to navigate

- **Every function name starts with its file name**: `gameState_step` lives in `gameState.ts`. Seeing a call tells you which file to open; searching `gameState_` finds every use.
- **Exported types start with the file name in PascalCase**: `GameStatePlayer` lives in `gameState.ts`.
- **Every file starts with `// @file <purpose>`**, which feeds the generated map.
- **Every layer folder has a README** with its job, what it may import and its rules.

All of these are checked by `npm run check`. Full rules and update checklist: [CONTRIBUTING.md](../CONTRIBUTING.md).

## 6. Known limits of this version

- Only the surface layer is walkable (no holes, core or cloud floor yet).
- A saved game lives only in the loader's browser until take-off.
- Only planets with a crew member on them are simulated; the others wait unchanged (no coarse simulation yet).
- No client-side prediction: a guest's own movement shows after a round trip to the host.
- A background tab runs timers slowly, so a host in a hidden tab ticks slowly for everyone.
- Players on very strict networks may fail to connect peer-to-peer (would need a TURN server).
- Restarting the server forgets all crews (they live in memory).
- The free hosting plan sleeps after ~15 minutes without visitors; the next visit takes about a minute.
