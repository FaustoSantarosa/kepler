# client/game — rules of the game

**What lives here:** the game state (players, positions) and the rules that change it (`gameState.ts`), vector math for walking on a sphere (`planetMath.ts`), and fixed world content such as where landmarks stand (`worldLayout.ts`, same seed in every browser).

**May import:** `shared`.
**Used by:** `client/app`.

**Rules**
- Pure logic: no DOM, no network, no Three.js, no timers. Given a state and an input, return or change the state. This keeps it easy to test and reason about.
- Only the **host** runs `gameState_step`. Guests never simulate; they draw what the host sends.
- The snapshot (`gameState_toSnapshot`) must carry the whole state: a guest that becomes host rebuilds everything from it (`gameState_fromSnapshot`).
- Players are never removed during a flight; absent players are just idle.

**Start reading:** `gameState.ts`.
