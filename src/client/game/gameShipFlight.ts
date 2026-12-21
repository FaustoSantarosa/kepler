// @file Flying the ship (WORLD.md §1 "Space navigation"): 3D turns, thrust, gravity's reach and nose-up pull, the warp jump.
//
// Keys (pilot, flying): W/S pitch (W nose down), A/D yaw, Q/E roll, L thrust forward, K thrust back (K wins), J warp.
// Devices (gameShipDevices, checked by gameShip): turning needs maneuvering and burns fuel, thrust needs propulsion,
// J needs the warp drive.
// Turning never changes the motion: speed changes only by thrust and gravity. Inside a body's reach gravity pulls the
// ship and turns its nose away from the body's center. Warp: the nose points within a fixed small angle of a body's
// center (its aim disc: the same size on screen for every body, near or far; drawn as a hexagon contour) or its line
// meets the body's bounding sphere, and the battery is at least half
// full → 3 s loading (the ship brakes to a stop and turns its nose to the target), 3 s jump (ease-out cubic) to the
// point a gap short of the bounding sphere (along the nose if its line meets the sphere, else toward the body's center),
// fixed when J was pressed; the whole battery is used. The sky clock stands still from
// second 2 to 4. Integers only (gameQuat); speeds in 1/64 z unit per tick (FINE) so weak far gravity still counts.
import type { PeerProtocolHeader } from '../../shared/peerProtocol';
import { peerProtocol_KEY } from '../../shared/peerProtocol';
import type { GameState } from './gameState';
import { gameState_skyTick } from './gameState';
import type { GameQuat, GameQuatVec } from './gameQuat';
import { gameQuat_axisAngle, gameQuat_between, gameQuat_cross, gameQuat_dot, gameQuat_multiply, gameQuat_nose, gameQuat_normalize, gameQuat_rotate, gameQuat_unit } from './gameQuat';
import { gameTrig_ONE, gameTrig_cos } from './gameTrig';
import { worldSystem_position } from './worldSystem';

/** Speeds are in 1/FINE z unit per tick. */
export const gameShipFlight_FINE = 64;
const Z = 64; // z units per world unit

export const gameShipFlight_TUNING = {
  /** Half-turn steps (1/4096 turns) per tick: 17 → ~3°/tick (60°/s) for pitch and yaw, 26 → ~4.6°/tick (90°/s) for roll. */
  pitchHalf: 17,
  yawHalf: 17,
  rollHalf: 26,
  /** How fast gravity turns the nose away from a body (half steps per tick; 26 ≈ 90°/s, more than the keys can turn). */
  gravityHalf: 26,
  /** Bounding sphere of every planet and moon (world units; the largest planet's radius is 12). The star: radius × 13/10. */
  boundRadius: 16,
  /** Gravity's reach beyond the bounding sphere, and the warp's stop short of it (world units; gap < reach). */
  reachGap: 60,
  warpGap: 30,
  /** The warp's aim disc: the nose within aimNum / aimDen (the tangent, 7/100 ≈ 4°) of a body's center. */
  aimNum: 7,
  aimDen: 100,
  /** Shortest warp worth doing (world units). */
  warpMin: 10,
  /** Ticks of loading, then of jumping (20 ticks = 1 s), and the sky's still ticks (from, to) counted from the press. */
  warpLoad: 60,
  warpJump: 60,
  freezeFrom: 40,
  freezeTo: 80,
  /** Star trails (drawing only) end this many ticks before the jump does. */
  trailsEndEarly: 20,
  /** Turning burns 1 fuel every this many ticks while a turn key is held (thrust burns 1 every tick). */
  turnFuelEvery: 4,
  /** Battery: full charge (ticks to refill from empty, +1 per tick while the reactor works). */
  battery: 3600,
} as const;

const T = gameShipFlight_TUNING;
const ONE = gameTrig_ONE;

/** The ship's turn from the header (all zeros, e.g. an old save, = no turn). */
export function gameShipFlight_turn(h: PeerProtocolHeader): GameQuat {
  return gameQuat_normalize([h.shipQW, h.shipQX, h.shipQY, h.shipQZ]);
}

export function gameShipFlight_setTurn(h: PeerProtocolHeader, q: GameQuat): void {
  [h.shipQW, h.shipQX, h.shipQY, h.shipQZ] = q;
}

/** Turn the ship so its nose points along `up` (unit × ONE), e.g. at take-off. */
export function gameShipFlight_pointNose(h: PeerProtocolHeader, up: GameQuatVec): void {
  gameShipFlight_setTurn(h, gameQuat_between([ONE, 0, 0], gameQuat_unit(up), [0, ONE, 0]));
}

/** Bounding sphere radius of a body (z units). */
export function gameShipFlight_bound(kind: string, size: number): number {
  return kind === 'star' ? Math.floor((size * Z * 13) / 10) : T.boundRadius * Z;
}

/** Gravity's reach from a body's center (z units). */
export function gameShipFlight_reach(kind: string, size: number): number {
  return gameShipFlight_bound(kind, size) + T.reachGap * Z;
}

/** Which ship devices work now (gameShipDevices), for the pilot's keys. */
export interface GameShipFlightCan {
  turn: boolean;
  thrust: boolean;
  warp: boolean;
}

/** Any of W/S/A/D/Q/E. */
export const gameShipFlight_TURN_KEYS = peerProtocol_KEY.forward | peerProtocol_KEY.back | peerProtocol_KEY.left | peerProtocol_KEY.right
  | peerProtocol_KEY.turnLeft | peerProtocol_KEY.turnRight;

/** The pilot's keys while flying (not during a warp): turns, thrust, J starts a warp; each only if its device works. */
export function gameShipFlight_steer(state: GameState, keys: number, pressed: number, can: GameShipFlightCan): void {
  const h = state.header;
  const K = peerProtocol_KEY;
  if (can.turn && h.shipFuel > 0 && keys & gameShipFlight_TURN_KEYS) {
    gameShipFlight_turnKeys(h, keys);
    if (h.tick % T.turnFuelEvery === 0) h.shipFuel--;
  }
  if (pressed & K.leftHand && can.warp) gameShipFlight_warpStart(state);
  if (!can.thrust || h.shipWarp > 0 || h.shipFuel <= 0) return;
  const sign = keys & K.rightHand ? -1 : keys & K.jump ? 1 : 0;
  if (!sign) return;
  const nose = gameQuat_nose(gameShipFlight_turn(h));
  const t = 4 * gameShipFlight_FINE * sign; // 4 z units / tick²
  h.shipVX += Math.trunc((nose[0] * t) / ONE);
  h.shipVY += Math.trunc((nose[1] * t) / ONE);
  h.shipVZ += Math.trunc((nose[2] * t) / ONE);
  h.shipFuel--;
}

function gameShipFlight_turnKeys(h: PeerProtocolHeader, keys: number): void {
  const K = peerProtocol_KEY;
  let q = gameShipFlight_turn(h);
  const gameShipFlight_local = (axis: GameQuatVec, half: number) => (q = gameQuat_multiply(q, gameQuat_axisAngle(axis, half)));
  // Ship axes: +X nose, +Y top, +Z right. W = nose down (about +Z, negative); A = yaw left (about +Y); Q = roll left.
  if (keys & K.forward) gameShipFlight_local([0, 0, ONE], -T.pitchHalf);
  if (keys & K.back) gameShipFlight_local([0, 0, ONE], T.pitchHalf);
  if (keys & K.left) gameShipFlight_local([0, ONE, 0], T.yawHalf);
  if (keys & K.right) gameShipFlight_local([0, ONE, 0], -T.yawHalf);
  if (keys & K.turnLeft) gameShipFlight_local([ONE, 0, 0], -T.rollHalf);
  if (keys & K.turnRight) gameShipFlight_local([ONE, 0, 0], T.rollHalf);
  gameShipFlight_setTurn(h, q);
}

/** Gravity of one body in reach: d = distance (z units) from the ship to it, (dx, dy, dz) toward it. */
export function gameShipFlight_pull(h: PeerProtocolHeader, dx: number, dy: number, dz: number, d: number, size: number, strength: number): void {
  const k = strength * size * size; // FINE speed: accel × FINE = strength × size² / d², along (dx, dy, dz) / d
  const d3 = d * d * d;
  h.shipVX += Math.trunc((dx * k) / d3);
  h.shipVY += Math.trunc((dy * k) / d3);
  h.shipVZ += Math.trunc((dz * k) / d3);
}

/** Inside a body's reach: the nose turns away from its center (toward `away`), at most gravityHalf × 2 steps a tick. */
export function gameShipFlight_orient(h: PeerProtocolHeader, away: GameQuatVec): void {
  const a = gameQuat_unit(away);
  if (a[0] === 0 && a[1] === 0 && a[2] === 0) return;
  const q = gameShipFlight_turn(h);
  const nose = gameQuat_nose(q);
  const top = gameQuat_rotate(q, [0, ONE, 0]);
  if (gameQuat_dot(nose, a) >= gameTrig_cos(T.gravityHalf * 2)) {
    gameShipFlight_setTurn(h, gameQuat_multiply(gameQuat_between(nose, a, top), q));
    return;
  }
  let axis = gameQuat_unit(gameQuat_cross(nose, a));
  if (axis[0] === 0 && axis[1] === 0 && axis[2] === 0) axis = top; // nose straight down: tip over the top
  gameShipFlight_setTurn(h, gameQuat_multiply(gameQuat_axisAngle(axis, T.gravityHalf), q));
}

/** Speed → position (the fraction of a z unit kept in shipFX…). */
export function gameShipFlight_move(h: PeerProtocolHeader): void {
  const F = gameShipFlight_FINE;
  const gameShipFlight_step = (fraction: number, speed: number): [number, number] => {
    const total = fraction + speed;
    const whole = Math.floor(total / F);
    return [whole, total - whole * F];
  };
  let whole: number;
  [whole, h.shipFX] = gameShipFlight_step(h.shipFX, h.shipVX);
  h.shipX += whole;
  [whole, h.shipFY] = gameShipFlight_step(h.shipFY, h.shipVY);
  h.shipY += whole;
  [whole, h.shipFZ] = gameShipFlight_step(h.shipFZ, h.shipVZ);
  h.shipZ += whole;
}

/** Where a warp would go now: the body the nose points at, the stop point (z units) and the length; null = no target. */
export function gameShipFlight_warpTarget(state: GameState): { body: number; point: GameQuatVec; length: number } | null {
  const h = state.header;
  const nose = gameQuat_nose(gameShipFlight_turn(h));
  const tick = gameState_skyTick(state);
  let best: { body: number; point: GameQuatVec; length: number } | null = null;
  for (const body of state.system.bodies) {
    if (h.destroyed & (1 << body.index)) continue;
    const c = worldSystem_position(state.system, body.index, tick);
    const lx = c[0] - h.shipX;
    const ly = c[1] - h.shipY;
    const lz = c[2] - h.shipZ;
    const r = gameShipFlight_bound(body.kind, body.size);
    const l2 = lx * lx + ly * ly + lz * lz;
    if (l2 <= r * r) continue; // inside its sphere: no target
    const along = Math.trunc((lx * nose[0] + ly * nose[1] + lz * nose[2]) / ONE);
    if (along <= 0) continue;
    const miss2 = l2 - along * along;
    const l = Math.floor(Math.sqrt(l2));
    const toCenter = miss2 > r * r; // the disc, not the sphere: go toward the body's center
    if (toCenter && Math.floor(Math.sqrt(miss2)) * T.aimDen > along * T.aimNum) continue;
    const length = (toCenter ? l - r : along - Math.floor(Math.sqrt(r * r - miss2))) - T.warpGap * Z;
    if (length < T.warpMin * Z || (best && length >= best.length)) continue;
    const dir: GameQuatVec = toCenter ? [Math.trunc((lx * ONE) / l), Math.trunc((ly * ONE) / l), Math.trunc((lz * ONE) / l)] : nose;
    const point: GameQuatVec = [
      h.shipX + Math.trunc((dir[0] * length) / ONE),
      h.shipY + Math.trunc((dir[1] * length) / ONE),
      h.shipZ + Math.trunc((dir[2] * length) / ONE),
    ];
    best = { body: body.index, point, length };
  }
  return best;
}

/** In a warp: the body it goes to (the one whose bounding sphere lies nearest its target point); -1 when not warping. */
export function gameShipFlight_warpBody(state: GameState): number {
  const h = state.header;
  if (h.shipWarp <= 0) return -1;
  const tick = gameState_skyTick(state);
  let best = -1;
  let bestGap = Infinity;
  for (const body of state.system.bodies) {
    if (h.destroyed & (1 << body.index)) continue;
    const c = worldSystem_position(state.system, body.index, tick);
    const gap = Math.floor(Math.sqrt((c[0] - h.shipWarpX) ** 2 + (c[1] - h.shipWarpY) ** 2 + (c[2] - h.shipWarpZ) ** 2)) - gameShipFlight_bound(body.kind, body.size);
    if (gap < bestGap) {
      bestGap = gap;
      best = body.index;
    }
  }
  return best;
}

/** In a warp, still loading (the ship brakes and turns; the jump and its star trails have not started). */
export function gameShipFlight_warpLoading(h: PeerProtocolHeader): boolean {
  return h.shipWarp > 0 && h.shipWarp - 1 < T.warpLoad;
}

/** Inside some body's gravity reach now (its pull turns the nose away from it), not warping. */
export function gameShipFlight_pulled(state: GameState): boolean {
  return gameShipFlight_puller(state) >= 0;
}

/** The body whose gravity holds the ship now (the nearest center when reaches overlap), -1 when none or warping. */
export function gameShipFlight_puller(state: GameState): number {
  const h = state.header;
  if (h.shipMode !== 1 || h.shipWarp > 0) return -1;
  const tick = gameState_skyTick(state);
  let best = -1;
  let bestD2 = Infinity;
  for (const body of state.system.bodies) {
    if (h.destroyed & (1 << body.index)) continue;
    const p = worldSystem_position(state.system, body.index, tick);
    const reach = gameShipFlight_reach(body.kind, body.size);
    const d2 = (p[0] - h.shipX) ** 2 + (p[1] - h.shipY) ** 2 + (p[2] - h.shipZ) ** 2;
    if (d2 <= reach * reach && d2 < bestD2) {
      best = body.index;
      bestD2 = d2;
    }
  }
  return best;
}

/** In a warp, from the start of the jump (the view starts widening) to trailsEndEarly ticks before its end: star trails. */
export function gameShipFlight_trails(h: PeerProtocolHeader): boolean {
  const k = h.shipWarp - 1;
  return h.shipWarp > 0 && k >= T.warpLoad && k < T.warpLoad + T.warpJump - T.trailsEndEarly;
}

/** The battery is charged enough for a warp. */
export function gameShipFlight_warpCharged(h: PeerProtocolHeader): boolean {
  return h.shipBattery * 2 >= T.battery;
}

function gameShipFlight_warpStart(state: GameState): void {
  const h = state.header;
  if (h.shipWarp > 0 || !gameShipFlight_warpCharged(h)) return;
  const target = gameShipFlight_warpTarget(state);
  if (!target) return;
  [h.shipWarpX, h.shipWarpY, h.shipWarpZ] = target.point;
  h.shipBattery = 0;
  h.shipWarp = 1; // 1 + ticks since the press
}

/** One tick of a warp (instead of gravity and touch-down): brake while loading, then ease out to the target point. */
export function gameShipFlight_warpTick(h: PeerProtocolHeader): void {
  const k = h.shipWarp++; // ticks since the press, before this one
  if (k >= T.freezeFrom && k < T.freezeTo) h.skyFrozen++;
  if (k < T.warpLoad) {
    gameShipFlight_orient(h, [h.shipWarpX - h.shipX, h.shipWarpY - h.shipY, h.shipWarpZ - h.shipZ]); // nose to the target
    const left = T.warpLoad - k; // the speed reaches 0 on the last loading tick
    h.shipVX -= Math.trunc(h.shipVX / left);
    h.shipVY -= Math.trunc(h.shipVY / left);
    h.shipVZ -= Math.trunc(h.shipVZ / left);
    gameShipFlight_move(h);
    return;
  }
  // Ease-out cubic: what is left of the way shrinks by ((n − 1) / n)³ each tick, n = jump ticks left.
  const n = T.warpLoad + T.warpJump - k;
  const gameShipFlight_keep = (rest: number) => Math.trunc((rest * (n - 1) * (n - 1) * (n - 1)) / (n * n * n));
  h.shipX = h.shipWarpX - gameShipFlight_keep(h.shipWarpX - h.shipX);
  h.shipY = h.shipWarpY - gameShipFlight_keep(h.shipWarpY - h.shipY);
  h.shipZ = h.shipWarpZ - gameShipFlight_keep(h.shipWarpZ - h.shipZ);
  h.shipFX = h.shipFY = h.shipFZ = 0;
  h.shipVX = h.shipVY = h.shipVZ = 0;
  if (n <= 1) h.shipWarp = 0;
}
