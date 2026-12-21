// @file Sea tides: a planet with a tide-locked moon (worldSystem lockedMoon) gets two water bulges, one under the moon
// and one opposite, that sweep round the planet as it spins and the moon orbits. Integers only.
//
// Height at a cell = amplitude × (3cos²θ − 1) / 2, θ the angle between the cell and the moon seen from the planet's
// center: +amplitude under and opposite the moon, −amplitude / 2 on the ring between. Planets with no locked moon
// have a still sea. Rules use worldTide_seaLevel (the water at a cell now); placement at build time uses
// worldTide_lowest (always wet) or worldTide_highest (ever wet).
import type { GameState } from './gameState';
import { gameState_skyTick } from './gameState';
import { gameTrig_ONE } from './gameTrig';
import type { WorldSystem } from './worldSystem';
import { worldSystem_CONFIG, worldSystem_position, worldSystem_spin } from './worldSystem';
import { worldSystemFrame_toBody } from './worldSystemFrame';

export interface WorldTideNow {
  /** Unit direction × gameTrig_ONE from the planet's center to its locked moon, in the planet's own frame. */
  dir: [number, number, number];
  /** Bulge height (z units). */
  height: number;
}

/** Last answer, by system, planet and sky tick (rules ask once per cell many times a tick). */
let cache: { system: WorldSystem | null; planet: number; tick: number; now: WorldTideNow | null } = { system: null, planet: -1, tick: 0, now: null };

/**
 * Bulge height (z units) of a planet's tide, 0 when it has no tide-locked moon. A moon pulls by its mass over the cube
 * of its distance: the biggest moon at the first moon orbit gives tideZ's top, smaller and further ones less, never
 * below its bottom; then every tide is scaled by the one global knob, `tides.scalePercent`.
 */
export function worldTide_height(system: WorldSystem, planet: number): number {
  const body = system.bodies[planet];
  if (!body || body.kind !== 'planet' || body.lockedMoon < 0) return 0;
  const moon = system.bodies[body.lockedMoon];
  const M = worldSystem_CONFIG.moons;
  const [low, high] = M.tideZ ?? [8, 32];
  const size = moon.size ** 3 * M.firstOrbit ** 3;
  const reach = M.size[1] ** 3 * Math.max(1, moon.orbitRadius) ** 3;
  const scale = worldSystem_CONFIG.tides?.scalePercent ?? 100;
  return Math.floor((Math.max(low, Math.min(high, Math.floor((high * size) / reach))) * scale) / 100);
}

/** Where the locked moon stands over the planet and how high the bulges are, at a sky tick; null: no tide. */
export function worldTide_at(system: WorldSystem, planet: number, tick: number): WorldTideNow | null {
  if (cache.system === system && cache.planet === planet && cache.tick === tick) return cache.now;
  const height = worldTide_height(system, planet);
  let now: WorldTideNow | null = null;
  if (height > 0) {
    const p = worldSystem_position(system, planet, tick);
    const m = worldSystem_position(system, system.bodies[planet].lockedMoon, tick);
    const rel = [m[0] - p[0], m[1] - p[1], m[2] - p[2]];
    const length = Math.max(1, Math.floor(Math.sqrt(rel[0] * rel[0] + rel[1] * rel[1] + rel[2] * rel[2])));
    const unit: [number, number, number] = [Math.trunc((rel[0] * gameTrig_ONE) / length), Math.trunc((rel[1] * gameTrig_ONE) / length), Math.trunc((rel[2] * gameTrig_ONE) / length)];
    now = { dir: worldSystemFrame_toBody(system.bodies[planet], worldSystem_spin(system, planet, tick), unit), height };
  }
  cache = { system, planet, tick, now };
  return now;
}

/** The tide's own share at a cell now (z units, + high, − low). */
export function worldTide_offset(state: GameState, cell: number): number {
  const now = worldTide_at(state.system, state.planet.bodyIndex, gameState_skyTick(state));
  if (!now) return 0;
  // Cell positions are unit vectors × 65536 (hexGrid_SCALE): / 4 gives × gameTrig_ONE.
  const p = state.grid.positions;
  const ONE = gameTrig_ONE;
  const dot = Math.trunc(((p[cell * 3] >> 2) * now.dir[0] + (p[cell * 3 + 1] >> 2) * now.dir[1] + (p[cell * 3 + 2] >> 2) * now.dir[2]) / ONE);
  const shape = Math.trunc((Math.trunc((3 * dot * dot) / ONE) - ONE) / 2); // (3cos²θ − 1) / 2 × ONE
  return Math.trunc((now.height * shape) / ONE);
}

/** The water surface over a cell now (z units). Meaningless without a sea (state.planet.hasSea). */
export function worldTide_seaLevel(state: GameState, cell: number): number {
  return state.planet.seaLevel + worldTide_offset(state, cell);
}

/** Lowest the water ever gets (low tide): below it a cell is always under the sea. */
export function worldTide_lowest(state: GameState): number {
  return state.planet.seaLevel - (worldTide_height(state.system, state.planet.bodyIndex) >> 1);
}

/** Highest the water ever gets (high tide): below it a cell is under the sea at least sometimes. */
export function worldTide_highest(state: GameState): number {
  return state.planet.seaLevel + worldTide_height(state.system, state.planet.bodyIndex);
}
