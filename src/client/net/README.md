# client/net — talking to others

**What lives here:**
- `lobbySocket.ts` — the WebSocket to the server, opened only when needed (never for solo).
- `peerLink.ts` — WebRTC data channels to other crew members (opened using the server only as a messenger).
- `voiceLink.ts` — the voice call: audio-only WebRTC links between every pair of crew members ([decision 0009](../../../docs/decisions/0009-voice-mesh.md)).
- `voiceMic.ts` — this browser's microphone, asked once, mutable; missing = quiet null.
- `voiceEffects.ts` — Web Audio chain per remote speaker (distortion, lowpass, jitter, volume). Gets numbers, decides nothing.

**May import:** `shared`.
**Used by:** `client/app`.

**Rules**
- Moves text and typed messages; does not interpret game content. `appSession.ts` decides what a message means.
- Message shapes are defined in `src/shared/`, never here.

**Start reading:** `lobbySocket.ts`, then the comment at the top of `peerLink.ts`.
