// @file Tunable numbers shared by client and server: ports, room size, planet size, speeds.

/** Lobby server port during development (in production the host may choose another via $PORT). */
export const config_SERVER_PORT = 8787;
/** URL path of the lobby WebSocket. The browser connects to the same address the page came from + this path. */
export const config_LOBBY_PATH = '/ws';

/** Counts offline members too: their seat is kept so they can rejoin. */
export const config_MAX_PLAYERS_PER_ROOM = 4;
/** Room ids are long and random: the link is the only way in, so it must not be guessable. */
export const config_ROOM_ID_LENGTH = 10;
export const config_NICKNAME_MAX_LENGTH = 16;
/** Name used in solo flight when the nickname field is empty. */
export const config_DEFAULT_NICKNAME = 'Pilot';
/** How long a disconnected member keeps their seat in the waiting room, and an empty room stays alive. */
export const config_OFFLINE_GRACE_MS = 60_000;

/** How many times per second the host advances the game and sends the state to guests. */
export const config_TICK_RATE_HZ = 20;

export const config_PLANET_RADIUS = 10;
/** World units per second, measured along the planet surface. */
export const config_WALK_SPEED = 5;
/** Radians per second. */
export const config_TURN_SPEED = 2.5;

/** Public STUN server: lets WebRTC find each player's public address so browsers can talk directly. */
export const config_ICE_SERVERS: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }];
