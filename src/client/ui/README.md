# client/ui — the HTML overlay

**What lives here:** `lobbyScreen.ts` builds the nickname form, room list, create/join forms, in-room bar and error toast.

**May import:** `shared`.
**Used by:** `client/app`.

**Rules**
- Shows things and reports clicks through the callbacks it was given. Never talks to the network itself.
- Text typed by other players (names, room names) is set with `textContent`, never `innerHTML`.
- Styles live in `src/client/app/style.css`.

**Start reading:** `lobbyScreen_mount` in `lobbyScreen.ts`.
