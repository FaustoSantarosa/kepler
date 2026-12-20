# client/app — entry point and glue

**What lives here:**
- `main.ts` — the page starts here.
- `appSession.ts` — the conductor: reads the link, handles menu clicks and server messages, picks the mode (start / solo / crew) and the screen.
- `appFlight.ts` — the running flight in this browser: host tick or guest tick, host handover mid-flight, idle members.
- `appPeers.ts` — keeps WebRTC links matching the crew (host ↔ each online member).
- `urlFlags.ts` — the address bar: `?room=<id>`, `&seat=<token>` (a saved game's seat), test flags like `?solo`.
- `appHud.ts` — in-flight overlays glue (HUD, pause, keys, game over, log). `appView.ts` — state → renderer frame. `appLooks.ts` — species looks. `appBubbles.ts` — NPC speech bubbles. `appActions.ts` — game events → one-shot body animations.
- `appSave.ts` — save download, end-of-game mail, the loaded game waiting to take off and its seat links.
- `appVoice.ts` — the crew voice call: links follow the crew, microphone, mute, effect updates. `appVoiceMix.ts` — how one member's voice sounds to this listener (helmets, comm health, distance, interference).
- `localMemory.ts` — what the browser remembers: nickname, rejoin tokens.
- `style.css` — looks of the HTML overlay.

**May import:** every client layer and `shared`.
**Used by:** `index.html` only.

**Rules**
- This is the **only** client folder allowed to know about more than one other layer. Other layers talk to each other through here.
- Keep it glue: if a function here starts doing real game, network or drawing work, move that work into the right layer and call it.
- Solo must keep working without any server: never make the solo path wait for the WebSocket.

**Start reading:** `appSession.ts` (the comment at the top shows the modes).
