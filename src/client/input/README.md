# client/input — what the player presses

**What lives here:** `inputKeys.ts` turns pressed keys into the `keys` bitmask (`peerProtocol_KEY`: forward, back, left, right, turnLeft, turnRight, jump, leftHand, rightHand, pause) through the player's **bindings** (editable, remembered by the browser). `inputVoiceKey.ts` reports the mic mute key (M), which never reaches the game.

**May import:** `shared`.
**Used by:** `client/app`.

**Rules**
- Produce key bits, not actions. Gestures (tap / throw / drop) are decided by `client/game` from how long a bit stays on, so they work the same for host and guests.
- A tap shorter than a tick still counts once (keys are latched until read).

**Start reading:** `inputKeys.ts`.
