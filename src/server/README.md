# server — page + crews (Node)

**What lives here:** one Node program, the same locally and online. It serves the built game page (`dist/`) and, at `/ws`, keeps track of crews: who is in which crew, their nicknames, who is online, who is host, waiting or flying. It forwards WebRTC handshake messages so crew members can connect directly.

**May import:** `shared`, packages `ws` and `node:*`.
**Used by:** nobody (it is a program; browsers talk to it over the network).

**Rules**
- The server **never runs the game**. Game traffic goes peer-to-peer. See `docs/decisions/0001` and `0004`.
- `lobbyRooms.ts` holds every crew rule (join, leave, rejoin, host handover, take off) as pure data, no sockets.
- `lobbyServer.ts` is the only file touching WebSockets. After any change it sends the whole crew to all its online members.
- `staticFiles.ts` only serves files from `dist/`.

**Start reading:** `main.ts` → the rules comment at the top of `lobbyRooms.ts`.
