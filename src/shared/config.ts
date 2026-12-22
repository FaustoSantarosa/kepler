// @file Tunable numbers shared by client and server: ports, room size, planet size, speeds.

/** Lobby server port during development (in production the host may choose another via $PORT). */
export const config_SERVER_PORT = 8787;
/** URL path of the lobby WebSocket. The browser connects to the same address the page came from + this path. */
export const config_LOBBY_PATH = '/ws';

/** Counts offline members too: their seat is kept so they can rejoin. */
export const config_MAX_PLAYERS_PER_ROOM = 5;
/** Room ids are long and random: the link is the only way in, so it must not be guessable. */
export const config_ROOM_ID_LENGTH = 10;
export const config_NICKNAME_MAX_LENGTH = 16;

/** Longest crew name the host can type in the waiting room. */
export const config_CREW_NAME_MAX_LENGTH = 24;

/** Where the "mail" button at the end of a game sends the score. Empty = the player's mail app asks for an address. */
export const config_DEVELOPER_EMAIL = '';
/** Name used in solo flight when the nickname field is empty. */
export const config_DEFAULT_NICKNAME = 'Pilot';
/** How long a disconnected member keeps their seat in the waiting room, and an empty room stays alive. */
export const config_OFFLINE_GRACE_MS = 60_000;

/** How many times per second the host advances the game and sends the state to guests. */
export const config_TICK_RATE_HZ = 20;

/**
 * Jetpack. A full jetpack fires for `flightSeconds` (one fuel per tick). Worn by an astronaut standing on the
 * ground it refills from the planet's air: `refillSeconds` from empty to full per atmosphere; 0 = never refills.
 * Caves: last stood on a cave layer, a full jetpack fires `caveFlightPercent` % as long (200 = twice); standing on
 * a cave layer it refills `caveRefillPercent` % as fast (150 = 1.5×).
 */
export const config_JETPACK = {
  flightSeconds: 6,
  caveFlightPercent: 200,
  caveRefillPercent: 150,
  refillSeconds: { oxygen: 60, co2: 30, methane: 20, nitrogen: 8, helium: 12, none: 0 } as Record<string, number>,
};

/**
 * The help out of a cave (gameCaveExit): an astronaut who last stood in a cave, once above a hole's roof, is lifted by
 * `lift` z units per tick per tick (over gravity) up to `speed`, until `clearance` z units over the ground round the
 * hole (more than config_GROUND_SNAP, or it lands at once), and pushed forward one cell every `hopTicks` ticks until
 * more than `beyondCells` cells past the rim.
 */
export const config_CAVE_EXIT = { lift: 2, speed: 6, clearance: 72, hopTicks: 3, beyondCells: 2 };

export const config_PLANET_RADIUS = 10;
/** Icosphere subdivision of a radius-10 planet: 10*n*n+2 hex cells. 20 -> 4002 cells of ~0.55 units (a bit smaller than an astronaut). */
export const config_GRID_SUBDIVISION = 20;
/** Height inside a layer is counted in z units: 32 per Z step, 8 Z steps (3 bits) per layer = 256. */
export const config_Z_UNITS_PER_STEP = 32;
export const config_Z_UNITS_PER_LAYER = 256;
/** World units per z unit, for drawing only (a layer is 4 units tall). */
export const config_Z_UNIT_SIZE = 1 / 64;

/**
 * Ticks between hops, played in turn (20 ticks/s, cell ~0.55): forward (up to 45° off the facing) 5 ticks a hop,
 * ~2.2 units/s; back or sideways 7.5 ticks, ~1.45 units/s. One number = always that many.
 */
export const config_HOP_TICKS = { ahead: [5], slow: [8, 7] };
/** Ticks without walking after a bump or a push (the lunge). */
export const config_BUMP_TICKS = 6;
/** Ticks between rotation steps while Q/E are held (24 steps -> a full turn in 2.4 s). */
export const config_TURN_TICKS = 2;
/**
 * Heading follow (src/client/game/gameMove.ts). W/A/S/D walk the way they show on screen (from the camera); keys held
 * keep walking the same way in the world while the camera turns. The camera turns toward the recent walking averaged
 * (the intent): a short step back or aside turns nothing or a little, walking one way for a while turns it fully.
 * Times in ticks (20 per second).
 * - memoryTicks: how much recent walking the average remembers (lower = turns sooner; S held turns after ~0.75 s at 12).
 * - minSteadyPercent: how steady (0..100) the walking must have been before the camera turns at all.
 * - turnTicks: the turn closes 1/turnTicks of the gap each tick (scaled by steadiness; lower = snappier).
 * - maxDegreesPerSecond: fastest turn (180 → a full about-face takes a bit over a second).
 * - idleDegrees: keys released while the camera is still this far off the walking (a big swing): it finishes the
 *   turn; closer (a small bend), it stops there.
 */
export const config_FOLLOW = {
  memoryTicks: 12,
  minSteadyPercent: 40,
  turnTicks: 5,
  maxDegreesPerSecond: 180,
  idleDegrees: 45,
};
/**
 * Walking camera (src/client/render/renderCamera.ts): where it sits behind the astronaut standing, ducked (L held)
 * and in the air (jumping, falling, jetpack; in a cave the air uses the duck pose); caveGround stands in for stand
 * while on a cave's ground (closer, wider; duck and jump unchanged). World units (an astronaut is about 1.5 tall), degrees.
 * - height: camera above the feet. back: camera behind the astronaut.
 * - lookUp / lookAhead: the point it looks at, above the feet and ahead of the astronaut (higher lookUp = looks up).
 * - fov: vertical field of view (wider = more around, things smaller).
 * poseRate: how fast it eases between poses, per second (4 ≈ half a second; higher = snappier, never a jump).
 * Smoothness (per second; lower = smoother but lags more; each is a critically damped spring or an easing):
 * - followRate: the point the camera hangs from follows the astronaut (the hops' small jerks stay out).
 * - offsetRate: the camera's place around that point (turns, pose changes, stepping in past things glide in).
 * - lookRate: the point it looks at. headingRate: how fast it swings round behind a turning astronaut.
 * - pullInRate / pullOutRate: stepping in front of something big / back out when it is gone.
 * Height over rough ground: the camera follows a smoothed ground height, not every step up and down.
 * - heightRate: how fast that smoothed height follows the astronaut (per second; lower = smoother, lags more).
 * - liftRate / dropRate: how fast the camera itself rises (out of the ground, over a rock) and sinks back.
 * The camera has its own cell (the one under it): it sits at least `clearance` above the ground or the top of what
 * lies there. Going out from the astronaut cell by cell, the first cell whose top pokes more than `slack` above the
 * line from the astronaut's head to the camera (a tree, the ship, a cliff) stops the camera just before it, never
 * closer than `minDistance`.
 */
export const config_CAMERA = {
  stand: { height: 2.6, back: 4.4, lookUp: 0.8, lookAhead: 3, fov: 60 },
  duck: { height: 0.4, back: 1.7, lookUp: 3.9, lookAhead: 4, fov: 88 },
  jump: { height: 9.0, back: 1.5, lookUp: 0.2, lookAhead: 2, fov: 47 },
  caveGround: { height: 1.8, back: 2.8, lookUp: 0.8, lookAhead: 3, fov: 75 },
  poseRate: 3,
  followRate: 10,
  offsetRate: 5,
  lookRate: 5,
  headingRate: 14,
  pullInRate: 8,
  pullOutRate: 2,
  heightRate: 2.5,
  liftRate: 10,
  dropRate: 2.5,
  clearance: 0.6,
  slack: 0.2,
  minDistance: 1.2,
};
/** Highest thing (z units) a walker steps onto without jumping. A rock (16) yes, a boulder (48) no. Terrain never limits. */
export const config_STEP_UP = 20;
/** Not going up and this close above the ground (z units, 64 = 1 world unit): it lands at once instead of falling,
 * so walking down steps and slopes stays on the ground (no jump camera, no air lean). */
export const config_GROUND_SNAP = 48;
/** Upward speed of a jump, z units per tick. Apex = v(v+1)/2 / gravity. */
export const config_JUMP_SPEED = 12;
/** Default gravity: z units per tick per tick (each planet sets its own). */
export const config_GRAVITY = 1;
/** The host sends a full keyframe this often (ticks), so guests never drift for long. */
export const config_KEYFRAME_TICKS = 60;
/** Motion packets repeat things changed in the last few ticks, so a lost packet costs nothing. */
export const config_MOTION_REPEAT_TICKS = 3;

/** Gestures (ticks, 20 per second). A hand key released within TAP is a tap (use/grab/punch); held longer and
 * released before DROP is a throw (longer = farther); held to DROP drops what it holds. */
export const config_TAP_TICKS = 4;
export const config_DROP_TICKS = 16;
/** Holding an EMPTY hand this long unpacks: J = oxygen tank, K = storage backpack. */
export const config_UNPACK_TICKS = 12;
/** J + K held together this long takes the helmet off / puts it on. */
export const config_HELMET_TICKS = 16;
/** L held this long while standing = duck (released earlier = jump). */
export const config_DUCK_TICKS = 6;
/** A jump crouches at least this long first (a quick tap keeps crouching until then, then jumps). */
export const config_JUMP_CROUCH_TICKS = 3;
export const config_THROW_MAX_HOPS = 6;
/** How many small things the storage backpack holds. */
export const config_STORAGE_CAPACITY = 8;

/** Public STUN server: lets WebRTC find each player's public address so browsers can talk directly. */
export const config_ICE_SERVERS: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }];
