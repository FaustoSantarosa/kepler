# client/net — talking to others

**What lives here:**
- `lobbySocket.ts` — the WebSocket to the lobby server.
- `peerLink.ts` — WebRTC data channels to the other players in the room (opened using the server only as a messenger).

**May import:** `shared`.
**Used by:** `client/app`.

**Rules**
- Moves text and typed messages; does not interpret game content. `appSession.ts` decides what a message means.
- Message shapes are defined in `src/shared/`, never here.

**Start reading:** `lobbySocket.ts`, then the comment at the top of `peerLink.ts`.
