# client/net — talking to others

**What lives here:**
- `lobbySocket.ts` — the WebSocket to the server, opened only when needed (never for solo).
- `peerLink.ts` — WebRTC data channels to other crew members (opened using the server only as a messenger).

**May import:** `shared`.
**Used by:** `client/app`.

**Rules**
- Moves text and typed messages; does not interpret game content. `appSession.ts` decides what a message means.
- Message shapes are defined in `src/shared/`, never here.

**Start reading:** `lobbySocket.ts`, then the comment at the top of `peerLink.ts`.
