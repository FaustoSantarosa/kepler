# Glossary

| Word | Meaning in this project |
|---|---|
| **Solo / flight solo** | Flying alone. Runs entirely in the browser, no server. Link: `?solo`. |
| **Crew** | A private group of up to 4 players, joined only through its link `?room=<id>`. Kept by the server. |
| **Member** | A player in a crew. Has a stable id, a nickname (locked once confirmed) and is online or offline. |
| **Waiting room** | The crew screen before (and between) flights: member list, crew link, the host's launch button. |
| **Take off** | The host starts a flight for the whole crew. Needs every member's nickname confirmed. |
| **Flight** | A running game. While flying, nobody new can join; members can rejoin. |
| **Abort mission** | The host ends the flight; everyone returns to the waiting room. |
| **Game over** | (Coming) The flight ends because a member ran out of health; everyone returns to the waiting room. |
| **Host** | The member whose browser runs the game and holds the truth. Can take off, abort, and make someone else host. |
| **Host handover** | The host role moves to another member: by the host's choice in the waiting room, or automatically if the host goes offline (in flight the new host continues from its last snapshot). |
| **Guest** | Any member who is not host. Sends input, draws what the host sends. |
| **Idle character** | The character of a member who left or dropped during a flight: still in the game, not moving. |
| **Rejoin token** | A secret the server gives each member, saved by the browser, used to take back the same seat after a disconnect. |
| **Test flag** | A word in the page address that puts the game in a given state, e.g. `?solo`. Works locally and online. |
| **Intent** | What a player wants to do this moment: `{ move, turn }`, each from -1 to 1. |
| **Tick** | One step of the game on the host (20 per second, `config_TICK_RATE_HZ`). |
| **Frame** | One drawing of the screen. Several frames can show the same tick, smoothed. |
| **Snapshot** | The whole game state the host sends each tick (`state` message). Must contain everything, for host handover. |
| **Signal / signaling** | The WebRTC handshake (offer, answer, ice). Passed through the server, which does not read it. |
| **Peer link** | A direct WebRTC data channel between the host and one member. |
| **Layer** | A folder in `src/` with one job and a fixed list of what it may import (`scripts/layers.json`). |
| **File prefix** | The `<fileName>_` every function name starts with. |
| **Seed** | (Coming) The random number a flight is generated from. Same seed = same solar system, planets and life on every browser. |
| **Surface state / ship state** | (Coming) On foot on a planet (gravity toward its center) / flying the ship through space (orbital physics, far bodies drawn very simple). |
| **On rails** | (Coming) A celestial body whose position is a fixed function of time: no simulation, nothing sent over the network. |
| **LOD** | Level of detail: far things are drawn with fewer polygons. |
| **Position / forward** | Unit vectors: from the planet center to the player's feet / the direction the player faces along the surface. |
