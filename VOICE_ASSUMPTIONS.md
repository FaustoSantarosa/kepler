# Voice (phase 6): choices I was unsure about

For the main session to move into `dev/notes/` (then delete this file).

1. **Separate audio connections for every pair, host↔guest included.** I did not add audio tracks to the existing
   host↔guest data connections: separate audio-only `RTCPeerConnection`s keep `peerLink`/`appPeers` untouched and
   avoid renegotiation. Cost: one extra ICE handshake per pair. Signals are told apart by `voice: true` inside
   `ProtocolSignalData` (the server forwards `data` blind, so `lobbyServer.ts` did not change).
2. **Decision number 0009** (`docs/decisions/0009-voice-mesh.md`). If main already used 0009, renumber.
3. **Helmet off = no radio at all between that player and others.** If either side has `helmetOn === 0`, the voice is
   plain (no damage distortion, no interference jitter: it is "through the air"), volume by distance only.
   When both helmets are on, only the comm devices count: players standing side by side still hear each other
   through the radio (with its damage), not through the air.
4. **Helmet worn but no helmet thing in the helmet slot** → treated as a broken device (health 0 → silent by radio).
5. **Astronaut missing from the state** (not spawned, removed, maybe dead later) → plain full voice, like the waiting
   room, so a state bug never mutes the call. Revisit when death exists (should the dead hear/speak?).
6. **Damage formula:** `damage = 1 - emit*receive/225` (both 0..15). Silent when emit or receive is 0. Damage drives
   WaveShaper hardness (16 steps) and a lowpass from 20 kHz down to 900 Hz.
7. **Distance:** straight-line distance between the two astronauts' cells divided by the average hexagon neighbor
   spacing (≈ hops; diagonals count a bit less). Full volume ≤ 3 cells, linear fade, silent ≥ 10. Different layers → silent.
   Floats are used: they are only for sound (client side), never game state.
8. **Interference:** one listener-side level 0..1 (`appVoice_setInterference`), applied to every radio voice the
   listener hears (not to helmet-off "air" voices). The spec says "interference at either end": when the world
   generator exists, add the speaker's level too (`appVoiceMix_params` takes the number; compute it there).
   Jitter: gain jumps between 1 and `1 - level` at random 20–200 ms intervals; stronger level → gaps more often.
9. **Microphone asked on joining a crew** (the `joined` message), never in solo. Refused/absent → button shows
   "no mic", the player still hears everyone. The mic is kept after leaving the crew (not asked again).
10. **Mute:** key M (separate from the game key bindings, not rebindable yet) and a small button bottom-left,
    shown in the waiting room and in flight. Muting disables the track (sends silence), no renegotiation.
11. **Waiting room:** voice works there too, plain (no effects).
12. **Paused game / game over:** not considered; voice keeps working.
13. **Hidden tab:** the effect update runs on a 100 ms `setInterval` (slowed in hidden tabs); audio itself keeps playing.
14. The mute key/button live in new files (`input/inputVoiceKey.ts`, `ui/voiceButton.ts`) rather than in `inputKeys`
    / `menuScreen`, to avoid merge conflicts with the main session. Feel free to fold them in later.
