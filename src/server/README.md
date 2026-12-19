# server — the lobby (Node)

**What lives here:** a small WebSocket server. It lets players pick a nickname, list/create/join rooms, and it forwards WebRTC handshake messages so players in a room can connect to each other directly.

**May import:** `shared`, packages `ws` and `node:*`.
**Used by:** nobody (it is a program; browsers talk to it over the network).

**Rules**
- The server **never runs the game**. Game traffic goes peer-to-peer. See `docs/decisions/0001-host-authority-and-p2p.md`.
- `lobbyRooms.ts` is pure data (no sockets). `lobbyServer.ts` is the only file that touches sockets.

**Start reading:** `main.ts` → `lobbyServer.ts`.
