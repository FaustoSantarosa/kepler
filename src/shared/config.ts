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

export const config_PLANET_RADIUS = 10;
/** Icosphere subdivision of a radius-10 planet: 10*n*n+2 hex cells. 20 -> 4002 cells of ~0.55 units (a bit smaller than an astronaut). */
export const config_GRID_SUBDIVISION = 20;
/** Height inside a layer is counted in z units: 32 per Z step, 8 Z steps (3 bits) per layer = 256. */
export const config_Z_UNITS_PER_STEP = 32;
export const config_Z_UNITS_PER_LAYER = 256;
/** World units per z unit, for drawing only (a layer is 4 units tall). */
export const config_Z_UNIT_SIZE = 1 / 64;

/** Ticks between hops while walking forward (20 ticks/s, cell ~0.55 -> ~5.5 units/s). */
export const config_HOP_TICKS = 2;
/** Ticks between hops walking back or sideways. */
export const config_HOP_TICKS_SLOW = 3;
/** Ticks between rotation steps while Q/E are held (24 steps -> a full turn in 2.4 s). */
export const config_TURN_TICKS = 2;
/**
 * Heading follow (src/client/game/gameMove.ts): walking one way for a while turns the astronaut and the camera to face
 * it. Times in ticks (20 per second). Each walk kind has its own values: `ahead` = W and W+A/W+D, `side` = A or D,
 * `back` = S and S+A/S+D.
 * - memoryTicks: how much recent walking the average remembers. Lower = reacts sooner (a turn starts after roughly
 *   half of it walking sideways, a little more than all of it walking back from straight ahead).
 * - stepTicks: once turning, ticks per 15° step. Lower = faster turn (1 = 90° in 0.3 s, 3 = 90° in 0.9 s).
 * - startSteps: how far off (15° steps) the average must point to start a turn (3 = 45°).
 * - minSteadyPercent: how steady the walking must have been to start a turn (0..100); stopSteadyPercent ends it.
 */
export const config_FOLLOW = {
  memoryTicks: { ahead: 64, side: 20, back: 16 },
  stepTicks: { ahead: 3, side: 1, back: 1 },
  startSteps: 3,
  minSteadyPercent: 40,
  stopSteadyPercent: 20,
};
/**
 * Walking camera (src/client/render/renderCamera.ts): where it sits behind the astronaut standing, ducked (L held)
 * and in the air (jumping, falling, jetpack). World units (an astronaut is about 1.5 tall), degrees.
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
  poseRate: 3,
  followRate: 10,
  offsetRate: 5,
  lookRate: 5,
  headingRate: 5,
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
