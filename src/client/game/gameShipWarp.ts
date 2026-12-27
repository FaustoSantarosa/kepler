// @file The ship's warp jump (WORLD.md §1): its target and stop point, loading, the jump, when it ends.
//
// The nose points within a fixed small angle of a body's center (its aim disc: the same size on screen for every body,
// near or far; drawn as a hexagon contour) or its line meets the body's bounding sphere, and the battery is at least
// half full → loading (the ship brakes to a stop and turns its nose to the target), then a jump (ease-out cubic) to the
// point a gap short of the bounding sphere where the body will be on arrival (it moves on its orbit meanwhile), on the
// straight line to its center, fixed when J was pressed; the whole battery is used. The sky clock runs
// for the first and the last 2 s and stands still between.
//
// On the music (user 2026-12-24): a warp always ends as a bar of the score starts, the first one at least `minSeconds` after
// the press, moved by `endOffsetMs` (gameShipWarp.config.json, score lab). About half of it is loading; the jump begins on a step.
import { config_TICK_RATE_HZ } from '../../shared/config';
import type { PeerProtocolHeader } from '../../shared/peerProtocol';
import type { GameState } from './gameState';
import { gameState_skyTick } from './gameState';
import type { GameMusic } from './gameMusic';
import { gameMusic_ticksToBar, gameMusic_ticksToStep } from './gameMusic';
import file from './gameShipWarp.config.json';
import type { GameQuatVec } from './gameQuat';
import { gameQuat_nose } from './gameQuat';
import { gameShipFlight_TUNING, gameShipFlight_bound, gameShipFlight_move, gameShipFlight_orient, gameShipFlight_turn } from './gameShipFlight';
import { gameShipLights_full } from './gameShipLights';
import { gameTrig_ONE } from './gameTrig';
import { worldSystem_position } from './worldSystem';

/** `endOffsetMs`: it ends this much after the bar starts (negative: before). `minSeconds`: no warp is shorter; it waits for the first bar after that. */
export const gameShipWarp_CONFIG: { endOffsetMs: number; minSeconds: number } = file;

const T = gameShipFlight_TUNING;
const ONE = gameTrig_ONE;
const Z = 64; // z units per world unit

/** Shorter than this (ticks) no warp can be. */
const SHORTEST = 20;

function gameShipWarp_least(): number {
  return Math.max(SHORTEST, Math.round(gameShipWarp_CONFIG.minSeconds * config_TICK_RATE_HZ));
}

/** The sky tick at which a warp ends: the one under way, or one started now (whichever bar it ends on: the sky stands still for the rest). */
export function gameShipWarp_arrivalTick(state: GameState): number {
  if (state.header.shipWarp > 0 && state.header.shipWarpEnd > 0) return state.header.shipWarpSky;
  return gameState_skyTick(state) + Math.min(T.warpSkyFirst + T.warpSkyLast, gameShipWarp_least()) - 2; // a press runs its first tick at once
}

/**
 * Where a warp would go now: the body the nose points at, the stop point (z units) and the length; null = no target.
 * The nose aims at the body where it is seen; the stop point is always the same distance from its center on arrival.
 */
export function gameShipWarp_target(state: GameState): { body: number; point: GameQuatVec; length: number } | null {
  const h = state.header;
  const nose = gameQuat_nose(gameShipFlight_turn(h));
  const tick = gameState_skyTick(state);
  const arrival = gameShipWarp_arrivalTick(state);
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
    if (miss2 > r * r && Math.floor(Math.sqrt(miss2)) * T.aimDen > along * T.aimNum) continue; // off its sphere and its disc
    const a = worldSystem_position(state.system, body.index, arrival);
    const way = [a[0] - h.shipX, a[1] - h.shipY, a[2] - h.shipZ];
    const l = Math.floor(Math.sqrt(way[0] * way[0] + way[1] * way[1] + way[2] * way[2]));
    const length = l - r - T.warpGap * Z;
    if (length < T.warpMin * Z || (best && length >= best.length)) continue;
    const point: GameQuatVec = [
      h.shipX + Math.trunc((way[0] * length) / l),
      h.shipY + Math.trunc((way[1] * length) / l),
      h.shipZ + Math.trunc((way[2] * length) / l),
    ];
    best = { body: body.index, point, length };
  }
  return best;
}

/** In a warp: the body it goes to (on arrival, the one whose bounding sphere is a warp's gap from the stop point); -1 when not warping. */
export function gameShipWarp_body(state: GameState): number {
  const h = state.header;
  if (h.shipWarp <= 0) return -1;
  const tick = gameShipWarp_arrivalTick(state);
  let best = -1;
  let bestGap = Infinity;
  for (const body of state.system.bodies) {
    if (h.destroyed & (1 << body.index)) continue;
    const c = worldSystem_position(state.system, body.index, tick);
    const away = Math.floor(Math.sqrt((c[0] - h.shipWarpX) ** 2 + (c[1] - h.shipWarpY) ** 2 + (c[2] - h.shipWarpZ) ** 2)) - gameShipFlight_bound(body.kind, body.size);
    const gap = Math.abs(away - T.warpGap * Z);
    if (gap < bestGap) {
      bestGap = gap;
      best = body.index;
    }
  }
  return best;
}

/** In a warp, still loading (the ship brakes and turns; the jump and its star trails have not started). */
export function gameShipWarp_loading(h: PeerProtocolHeader): boolean {
  return h.shipWarp > 0 && h.shipWarp - 1 < h.shipWarpLoad;
}

/** In a warp, from the start of the jump (the view starts widening) to trailsEndEarly ticks before its end: star trails. */
export function gameShipWarp_trails(h: PeerProtocolHeader): boolean {
  const k = h.shipWarp - 1;
  return h.shipWarp > 0 && k >= h.shipWarpLoad && k < h.shipWarpEnd - T.trailsEndEarly;
}

/** The battery is charged enough for a warp. */
export function gameShipWarp_charged(h: PeerProtocolHeader): boolean {
  return h.shipBattery * 2 >= gameShipLights_full('battery');
}

export function gameShipWarp_start(state: GameState): void {
  const h = state.header;
  if (h.shipWarp > 0 || !gameShipWarp_charged(h)) return;
  const target = gameShipWarp_target(state);
  if (!target) return;
  [h.shipWarpX, h.shipWarpY, h.shipWarpZ] = target.point;
  h.shipBattery = Math.max(0, h.shipBattery - gameShipLights_full('battery')); // what loose batteries put over it stays
  h.shipWarp = 0;
  gameShipWarp_plan(state, 1);
  h.shipWarp = 1; // 1 + ticks since the press
}

/** Its length, as the music goes now: tick `k` of it comes next. */
function gameShipWarp_plan(state: GameState, k: number): void {
  const h = state.header;
  h.shipWarpEnd = 0;
  h.shipWarpSky = gameShipWarp_arrivalTick(state);
  const least = gameShipWarp_least();
  const music = gameShipWarp_music(state);
  h.shipWarpEnd = k + Math.max(least, music ? gameMusic_ticksToBar(music, least, gameShipWarp_CONFIG.endOffsetMs, 'after') : least);
  h.shipWarpLoad = k + Math.round((h.shipWarpEnd - k) / 2);
}

/** The music, when it is where a tick's rules expect it. */
function gameShipWarp_music(state: GameState): GameMusic | null {
  return state.music?.tick === state.header.tick - 1 ? state.music : null;
}

/**
 * Every tick, with the tempo as it is now: when it ends (its bar's start as heard) and, while loading, when the jump begins
 * (the nearest step). The ship moves by the ticks left, so a change of tempo spreads over them.
 */
function gameShipWarp_follow(state: GameState, k: number): void {
  const h = state.header;
  const music = gameShipWarp_music(state);
  if (!music) return;
  const { endOffsetMs } = gameShipWarp_CONFIG;
  const about = h.shipWarpEnd - k;
  let left = gameMusic_ticksToBar(music, about, endOffsetMs, 'nearest');
  // The music went on during a pause, or (while loading) the tempo rose so much that it would be too short: the next bar.
  if (left < about * 0.9 - 2) left = gameMusic_ticksToBar(music, about, endOffsetMs, 'after');
  const least = gameShipWarp_least();
  if (k < h.shipWarpLoad && k + left < least) left = gameMusic_ticksToBar(music, least - k, endOffsetMs, 'after');
  h.shipWarpEnd = k + Math.max(1, left);
  if (k < h.shipWarpLoad) h.shipWarpLoad = Math.min(h.shipWarpEnd - 1, k + Math.max(1, gameMusic_ticksToStep(music, h.shipWarpLoad - k)));
}

/** The sky's clock: runs first, stands still, and runs again so that it reaches the arrival's tick just as the ship does. */
function gameShipWarp_sky(state: GameState, k: number): void {
  const h = state.header;
  const before = h.shipWarpSky - gameState_skyTick(state) + 1; // sky ticks left before this tick (the clock has already moved)
  const after = Math.min(before - (k < T.warpSkyFirst ? 1 : 0), h.shipWarpEnd - k - 1);
  h.skyFrozen += Math.max(after, before - 2) - (before - 1);
  if (h.shipWarpEnd - k <= 1) h.skyFrozen = h.tick - h.shipWarpSky;
}

/** One tick of a warp (instead of gravity and touch-down): brake while loading, then ease out to the target point. */
export function gameShipWarp_tick(state: GameState): void {
  const h = state.header;
  const k = h.shipWarp++; // ticks since the press, before this one
  if (h.shipWarpEnd <= 0) gameShipWarp_plan(state, k); // a save from before warps followed the music
  gameShipWarp_follow(state, k);
  gameShipWarp_sky(state, k);
  if (k < h.shipWarpLoad) {
    const left = h.shipWarpLoad - k;
    gameShipFlight_orient(h, [h.shipWarpX - h.shipX, h.shipWarpY - h.shipY, h.shipWarpZ - h.shipZ]); // nose to the target
    // The speed reaches 0 on the last loading tick.
    h.shipVX -= Math.trunc(h.shipVX / left);
    h.shipVY -= Math.trunc(h.shipVY / left);
    h.shipVZ -= Math.trunc(h.shipVZ / left);
    gameShipFlight_move(h);
    return;
  }
  // Ease-out cubic: what is left of the way shrinks by ((n − 1) / n)³ each tick, n = jump ticks left.
  const n = h.shipWarpEnd - k;
  const gameShipWarp_keep = (rest: number) => Math.trunc((rest * (n - 1) * (n - 1) * (n - 1)) / (n * n * n));
  h.shipX = h.shipWarpX - gameShipWarp_keep(h.shipWarpX - h.shipX);
  h.shipY = h.shipWarpY - gameShipWarp_keep(h.shipWarpY - h.shipY);
  h.shipZ = h.shipWarpZ - gameShipWarp_keep(h.shipWarpZ - h.shipZ);
  h.shipFX = h.shipFY = h.shipFZ = 0;
  h.shipVX = h.shipVY = h.shipVZ = 0;
  if (n <= 1) h.shipWarp = 0;
}
