# shared — words both sides speak

**What lives here:** numbers both client and server agree on (`config.ts`), the hand-edited hall of fame (`hallOfFame.ts`, read by the client; it lives here so it sits next to the other hand-edited settings) and the exact shape of every message they exchange (`protocol.ts` for browser ↔ server, `peerProtocol.ts` for host ↔ guests).

**May import:** nothing outside this folder.
**Used by:** everyone.

**Rules**
- No logic that belongs to only one side. If only the client needs it, it does not go here.
- Changing a message here is a contract change: run `npm run check` and fix every place TypeScript points at.

**Start reading:** `protocol.ts`.
