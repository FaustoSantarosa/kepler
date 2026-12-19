# Glossary

| Word | Meaning in this project |
|---|---|
| **Lobby** | Where players are before joining a room: they see the room list. Run by the server. |
| **Room** | A small game session (max 4 players), identified by a 4-letter **code**. |
| **Host** | The player who created the room. Their browser runs the game and is the source of truth. If they leave, the room closes. |
| **Guest** | Any other player in the room. Sends input, draws what the host sends. |
| **Intent** | What a player wants to do this moment: `{ move, turn }`, each from -1 to 1. |
| **Tick** | One step of the game on the host (20 per second, `config_TICK_RATE_HZ`). |
| **Frame** | One drawing of the screen (as fast as the display allows). Several frames can show the same tick, smoothed. |
| **Snapshot** | The full list of players' positions the host sends each tick (`state` message). |
| **Signal / signaling** | The WebRTC handshake (offer, answer, ice). Passed through the server, which does not read it. |
| **Peer link** | A direct WebRTC data channel between host and one guest. |
| **Layer** | A folder in `src/` with one job and a fixed list of what it may import (`scripts/layers.json`). |
| **File prefix** | The `<fileName>_` every function name starts with. |
| **Position / forward** | Unit vectors: from the planet center to the player's feet / the direction the player faces along the surface. |
