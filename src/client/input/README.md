# client/input — what the player wants to do

**What lives here:** `inputKeys.ts` turns pressed keys into an *intent*: `{ move, turn }`, each from -1 to 1.

**May import:** `shared`.
**Used by:** `client/app`.

**Rules**
- Produce intents, not movement. Deciding what an intent does is `client/game`'s job.
- New input devices (touch, gamepad) go in new files here and return the same intent shape.

**Start reading:** `inputKeys.ts`.
