# client/app — entry point and glue

**What lives here:** `main.ts` (the page starts here) and `appSession.ts`, which connects every other client layer: it receives server messages, decides whether this browser is host or guest, runs the tick loop and the frame loop.

**May import:** every client layer and `shared`.
**Used by:** `index.html` only.

**Rules**
- This is the **only** client folder allowed to know about more than one other layer. Other layers talk to each other through here.
- Keep it glue: if a function here starts doing real game, network or drawing work, move that work into the right layer and call it.

**Start reading:** `appSession.ts` (the comment at the top shows the whole loop).
