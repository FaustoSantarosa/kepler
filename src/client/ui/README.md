# client/ui — the HTML overlay

**What lives here:**
- `menuScreen.ts` — start screen (nickname, Flight solo, Wait for crew, Load saved game, hall of fame), crew waiting room (members, crew name + difficulty, copy link / seat links, launch), in-flight bar, message toast.
- `hudScreen.ts` — meters, alerts, hands, event log. `pauseScreen.ts` — pause / controls / game-over panels. `fpsMeter.ts` — frame-rate readout for the `?fps` test flag.
- `uiText.ts` — UI words EN/ES (browser language) and thing names. `uiPhrases.ts` — NPC bubble phrases EN/ES.
- `voiceButton.ts` — the small mic button (on / muted / no mic) shown while in a crew.

**May import:** `shared`.
**Used by:** `client/app`.

**Rules**
- Decides nothing. `appSession` hands it a ready-made view (who is listed, which buttons, labels, enabled or not); clicks go back through callbacks.
- Never talks to the network.
- Text typed by other players (nicknames) is set with `textContent`, never `innerHTML`.
- Styles live in `src/client/app/style.css`.

**Start reading:** the `MenuScreen*` interfaces at the top of `menuScreen.ts`.
