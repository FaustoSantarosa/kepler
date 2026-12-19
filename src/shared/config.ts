// @file Tunable numbers shared by client and server: ports, room size, planet size, speeds.

/** Lobby server port during development (in production the host may choose another via $PORT). */
export const config_SERVER_PORT = 8787;
/** URL path of the lobby WebSocket. The browser connects to the same address the page came from + this path. */
export const config_LOBBY_PATH = '/ws';

export const config_MAX_PLAYERS_PER_ROOM = 4;
export const config_ROOM_CODE_LENGTH = 4;
export const config_NICKNAME_MAX_LENGTH = 16;
export const config_ROOM_NAME_MAX_LENGTH = 24;

/** How many times per second the host advances the game and sends the state to guests. */
export const config_TICK_RATE_HZ = 20;

export const config_PLANET_RADIUS = 10;
/** World units per second, measured along the planet surface. */
export const config_WALK_SPEED = 5;
/** Radians per second. */
export const config_TURN_SPEED = 2.5;

/** Public STUN server: lets WebRTC find each player's public address so browsers can talk directly. */
export const config_ICE_SERVERS: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }];
