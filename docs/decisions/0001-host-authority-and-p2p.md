# 0001 — The host's browser runs the game; players talk peer-to-peer

**Date:** 2026-12-19 · **Status:** accepted

## Context
We want the server to cost almost nothing once players are in a room. Rooms are small (max 4) and the game is casual.

## Decision
- The player who creates a room is the **host**. Only the host simulates; its state is the truth.
- Inside a room, browsers connect with **WebRTC data channels**. The server only forwards the handshake (`signal` messages).
- Guests send only intent (`input`); the host sends full `state` snapshots.
- If the host leaves, the room **ends** (no host migration).
- No anti-cheat: the host could cheat. Acceptable for a casual game.
- Stack: TypeScript, Vite, Three.js, Node + `ws`.

## Consequences
- Server load is just lobby traffic and handshakes.
- Host's connection quality and tab activity affect everyone in the room.
- Some strict networks block peer-to-peer; a TURN server would be needed for them.
- Adding host migration later means: guests must keep enough state to take over, and the server must pick a new host.
