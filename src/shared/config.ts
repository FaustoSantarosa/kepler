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

/** Longest list of start parameters ("seed=3&inmortal") a crew keeps. */
export const config_START_PARAMS_MAX_LENGTH = 200;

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
 * and high in the air (jetpack, long falls; in a cave the duck pose instead); caveGround stands in for stand
 * while on a cave's ground (closer, wider; duck and jump unchanged). World units (an astronaut is about 1.5 tall), degrees.
 * - height: camera above the feet. back: camera behind the astronaut.
 * - lookUp / lookAhead: the point it looks at, above the feet and ahead of the astronaut (higher lookUp = looks up).
 * - fov: vertical field of view (wider = more around, things smaller).
 * Smoothness, one critically damped spring per axis (per second; lower = smoother, trails more: by 2 / rate seconds):
 * - heightRate: the height it all hangs from, following the averaged ground: the slowest. Left more than heightLag
 *   behind (world units) it speeds up, to heightMost at the most (slopes, falls).
 * - followRate: which way is up. headingRate: swinging round behind a turning astronaut.
 * - poseRate: between poses. riseRate: the camera's own height over that (a cave's ceiling pushes it down).
 * - pullInRate / pullOutRate: coming in before a cliff or a cave's rock / back out when it is gone.
 *   caveInRate: in a cave, quicker: rock soon hides the astronaut.
 * highFrom / highTo: height over the ground (world units) where the camera starts to go up with the astronaut and
 * where it does so fully; a jump (1.2) stays under it.
 * Trees, rocks and ships do not move it: they turn see-through (renderSeeThrough). Ground more than `slack` above the
 * line from the head to the camera brings it in, never closer than `minDistance`; it stays `clearance` over the ground.
 */
export const config_CAMERA = {
  stand: { height: 2.6, back: 4.4, lookUp: 0.8, lookAhead: 3, fov: 60 },
  duck: { height: 0.4, back: 1.7, lookUp: 3.9, lookAhead: 4, fov: 88 },
  jump: { height: 9.0, back: 1.5, lookUp: 0.2, lookAhead: 2, fov: 47 },
  caveGround: { height: 1.8, back: 2.8, lookUp: 0.8, lookAhead: 3, fov: 75 },
  heightRate: 3,
  heightLag: 1,
  heightMost: 9,
  followRate: 10,
  headingRate: 4,
  poseRate: 4,
  riseRate: 4,
  pullInRate: 4,
  caveInRate: 9,
  pullOutRate: 1.5,
  highFrom: 1.4,
  highTo: 3.5,
  clearance: 0.6,
  slack: 0.2,
  minDistance: 1.2,
};
/**
 * The camera in a conversation (renderCameraTalk): `degrees` round the player from right behind it (0) toward behind the
 * speaker (180); `pose` in place of config_CAMERA.stand; `apart` changes it for who is higher or lower than usual; rate: how fast it goes over and back (per second).
 */
export const config_CAMERA_TALK = {
  degrees: 60, rate: 4, pose: { height: 1.7, back: 3, lookUp: 0.35, lookAhead: 0, fov: 55 },
  // A speaker whose top (its speech too) is higher over the player's feet than `usual`, as a flyer, or lower, as down a slope: each unit of that moves the pose by these, for at most `most` units.
  apart: { usual: 1.5, most: 4, lookUp: 0.5, back: 0.9, height: 0.25 },
  // So that the whole speech is in the picture it turns and steps back, at most `most` units; the player's point `player` units over its feet stays over `lowest` and within `side` (-1 … 1 of the picture; the keys are under it).
  fit: { most: 10, player: 0.8, lowest: -0.6, side: 0.7 },
};
/**
 * The camera when the player is hit (renderCameraHit): `strength` scales it all (0 = off). A hit of 1 point throws the
 * view `degrees`, each other point `pointDegrees` more, at most `mostDegrees`. First, for windSeconds, it turns `wind`
 * (share of that) the other way; the throw takes throwSeconds; then it comes back (backRate per second) rattling
 * from side to side (backSwing, radians per second). pitch, roll: how much of the turn also tips the view up and to the side.
 */
export const config_CAMERA_HIT = {
  strength: 1, degrees: 1.75, pointDegrees: 1, mostDegrees: 6.5, wind: 0.25, windSeconds: 0.03, throwSeconds: 0.025, backRate: 15, backSwing: 40, pitch: 0.25, roll: 0.5,
};
/** Highest thing (z units) a walker steps onto without jumping: knee high. Two rocks (32) yes, a boulder (48) no. Terrain never limits. */
export const config_STEP_UP = 36;
/** Highest thing a walker climbs over when it cannot push it: a boulder, not two. */
export const config_CLIMB_UP = 50;
/** How much a pushed thing may rise (a small step): a pusher cannot lift. */
export const config_PUSH_UP = 20;
/** Walkers wade through (z units; an astronaut is 102): plants up to waist high, and animals up to knee high when they are taller themselves (thingTypes_wades). */
export const config_WADE = { plant: 51, animal: 36 };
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

/** Gestures (ticks, 20 per second). A hand key released within TAP is a quick press (the
 * action with the highest rank, gameActions); held longer it is a hold: loading, then done on letting go. */
export const config_TAP_TICKS = 4;
/** From there, how long a hold loads until letting go throws the held thing; how far it flies (cells). */
export const config_THROW = { loadTicks: 12, hops: 5 };
/** A swing: it hits when this is over, and the next one of a fast series begins then. */
export const config_SWING_TICKS = 10;
/** Two quick presses drop the held thing: the second must begin this soon after the first (a swing), and then waits this long for a third. */
export const config_DOUBLE_TICKS = 6;
/** Three quick presses or more: the key only swings, and two presses do not drop, until this long without a press. */
export const config_MANY_TICKS = 40;
/** How long after its last bite a creature is still answered first (gameDefend). */
export const config_DEFEND_TICKS = 100;
/** Holding an empty J loads this long (after TAP) until letting go takes the worn oxygen tank into the hand. */
export const config_UNPACK_TICKS = 12;
/** What a dome's storage holds in all: levels, of every material together (gameDome). */
export const config_DOME_CAPACITY = 40;
/** J + K held together this long, then letting go of either, takes the helmet off / puts it on. */
export const config_HELMET_TICKS = 16;
/** L held this long while standing = duck (released earlier = jump). */
export const config_DUCK_TICKS = 6;
/** A jump crouches at least this long first (a quick tap keeps crouching until then, then jumps). */
export const config_JUMP_CROUCH_TICKS = 3;

/** Public STUN server: lets WebRTC find each player's public address so browsers can talk directly. */
export const config_ICE_SERVERS: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }];

/** A robot crafting (ticks): the laser aims, rises along the piece (drawn eased out), then the red glow fades. Rules and drawing share it. */
export const config_ROBOT_CRAFT = { aimTicks: 14, riseTicks: 80, coolTicks: 26 };
/** A robot cutting a rock too big to load (ticks): the laser aims, then burns down it until it breaks (gameRobotCut, renderRobotCut). */
export const config_ROBOT_CUT = { aimTicks: 14, burnTicks: 32 };
/** A robot repairing a system of a ship (ticks): the laser aims at the part, then burns along it (gameRobotMend, renderRobotMend). */
export const config_ROBOT_MEND = { aimTicks: 14, burnTicks: 80 };
/** Kinds of robot parts. Append only: a crafted part's `value` is config_ROBOT_MADE + its place here × config_ROBOT_MADE_LEVELS + its level (smaller values: a part a robot was built with). */
export const config_ROBOT_KINDS = ['battery', 'wheels', 'helix', 'light', 'magnetism', 'radiation', 'storage', 'grabbing', 'laser', 'computation'] as const;
export const config_ROBOT_MADE = 200;
export const config_ROBOT_MADE_LEVELS = 100;
/**
 * How the game and the renderer name a robot's parts (gameRobotKit). Which = `n` for a part it was built with, this + the
 * thing's id for a fitted one. A fitted part's place: 1 + n = it stands in for built part n; from this on, the joint it
 * hangs on: this + 16 × which part + which of its half joints.
 */
export const config_ROBOT_REF = 1000;
/** A part as one number: whose design × species + levels upgrades added to it × extra + its value. */
export const config_ROBOT_CODE = { species: 65536, extra: 4096 } as const;

/**
 * The crew ship's door (ticks; rules in gameShipDoor, drawing in renderShipDoorGame and renderThingsDoorway). It opens in
 * `openTicks` when someone is within `nearRings` of the ship or on the way in or out, and shuts as slowly. Out: a leap of
 * `leapTicks`, then `lockTicks` standing still. In: `walkTicks` per cell along to the door, then `climbTicks` of climbing.
 * A robot floats in or out in `hoverTicks` (renderThingsHover; as long as in the waiting room).
 */
export const config_SHIP_DOOR = { openTicks: 36, nearRings: 5, leapTicks: 14, lockTicks: 6, walkTicks: 4, climbTicks: 40, hoverTicks: 72 };

/** Game units are lights (user 2026-12-27, decision 0118): what one holds, in oxygen (a tank has `tank` of them; the ship, its cyan ones) and in the ship's battery (its yellow ones). */
export const config_LIGHT = { oxygen: 600, battery: 100, tank: 5 } as const;
