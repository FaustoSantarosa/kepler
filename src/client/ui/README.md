# client/ui — the HTML overlay

**What lives here:** `menuScreen.ts` builds the start screen (nickname, Flight solo, Wait for crew), the crew waiting room (member list, copy link, launch button), the in-flight bar (Abort mission, Leave) and the message toast. `voiceButton.ts` is the small mic button (on / muted / no mic) shown while in a crew.

**May import:** `shared`.
**Used by:** `client/app`.

**Rules**
- Decides nothing. `appSession` hands it a ready-made view (who is listed, which buttons, labels, enabled or not); clicks go back through callbacks.
- Never talks to the network.
- Text typed by other players (nicknames) is set with `textContent`, never `innerHTML`.
- Styles live in `src/client/app/style.css`.

**Start reading:** the `MenuScreen*` interfaces at the top of `menuScreen.ts`.
