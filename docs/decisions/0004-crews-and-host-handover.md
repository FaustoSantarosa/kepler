# 0004 — Crews joined by link, host handover, idle members, rejoin

**Date:** 2026-12-19 · **Status:** accepted (replaces the "room ends when host leaves" part of 0001)

## Context
Rooms are private groups of friends. Joining should be one click on a link. A flight should survive anyone dropping, including the host, and people should be able to come back.

## Decision
- **No public room list, no codes.** "Wait for crew" creates a crew with a long random id; the only way in is the link `?room=<id>`.
- **Waiting room → flight → waiting room.** Only the host can take off, and only when every member has confirmed a (then locked) nickname. Alone, the host's button is "Flight solo", which closes the crew and flies solo without the server.
- **No new members during a flight.** They can join once the crew is back in the waiting room (abort, later game over).
- **Host handover.** In the waiting room the host can make anyone host. If the host goes offline, the earliest online member becomes host automatically. In flight, that browser rebuilds the game from its last snapshot, so **the snapshot must always carry the whole game state**.
- **Nobody vanishes mid-flight.** A member who leaves or drops stays in the game as an idle character (can still be hurt, once health exists).
- **Rejoin.** The server gives each member a secret rejoin token, kept by the browser. Opening the link again takes back the seat (never the host role). In the waiting room an offline member's seat is kept for 60 s (`config_OFFLINE_GRACE_MS`); an explicit "leave" frees it immediately. A crew with nobody online for that long is deleted.
- The server knows crews and phases, but still never runs the game.

## Consequences
- One message (`room`, the whole crew) drives every client screen; no partial updates to get wrong.
- A host handover pauses the flight for a moment while links are rebuilt.
- Anything a future feature puts in the game state must also go into the snapshot, or it is lost on handover.
