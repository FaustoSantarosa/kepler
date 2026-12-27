// @file The solar system as the renderer needs it: each body's orbit numbers (integers), so it can draw them smoothly.
//
// The renderer computes positions between ticks in floats from these (render may use floats; the rules keep using
// worldSystem_position). Plain data, no rules.
import type { GameState } from './gameState';
import type { WorldSystem } from './worldSystem';
import type { WorldRing } from './worldRing';
import { worldRing_of } from './worldRing';
import { worldSystem_tag } from './worldSystem';

export interface GameViewSkyBody {
  index: number;
  /** The body it orbits (-1 for a star; a star parent means the system's center). */
  parent: number;
  /** Orbit radius (world units), ticks per orbit, start angle and ticks per day (1/4096 turns), y tilt (× z / 12). */
  orbitRadius: number;
  orbitTicks: number;
  orbitPhase: number;
  dayTicks: number;
  tilt: number;
  /** Suns: center of their orbit (world units). */
  centerX: number;
  centerZ: number;
  /** Axial tilt (1/4096 turns, about the system's X axis). */
  axisTilt: number;
  /** Spin angle at tick 0 (1/4096 turns); tide-locked: one turn per orbit, +X facing what it orbits. */
  spinPhase: number;
  tideLocked: boolean;
  size: number;
  color: number;
  isStar: boolean;
  /** worldSystem_tag: the body's kind sign and index (bodies have no names). */
  label: string;
  /** Destroyed (exploded): not drawn. */
  gone: boolean;
  /** Its ring (tenths of a world unit), kept when the body is destroyed. */
  ring: WorldRing | null;
}

export interface GameViewSkyOrbits {
  /** The body the crew is on (its frame is the one drawn). */
  here: number;
  bodies: GameViewSkyBody[];
}

export function gameViewSky_orbits(state: GameState): GameViewSkyOrbits {
  return gameViewSky_fromSystem(state.system, state.planet.bodyIndex, state.header.destroyed);
}

/** The same orbit data straight from a solar system (the orbits lab has no game). `destroyed`: bit per body index. */
export function gameViewSky_fromSystem(system: WorldSystem, here: number, destroyed: number): GameViewSkyOrbits {
  return {
    here,
    bodies: system.bodies.map((b) => ({
      index: b.index,
      parent: b.parent,
      orbitRadius: b.orbitRadius,
      orbitTicks: b.orbitTicks,
      orbitPhase: b.orbitPhase,
      dayTicks: b.dayTicks,
      tilt: b.orbitTilt,
      centerX: b.centerX,
      centerZ: b.centerZ,
      axisTilt: b.axisTilt,
      spinPhase: b.spinPhase,
      tideLocked: b.tideLocked,
      size: b.size,
      color: b.color,
      isStar: b.kind === 'star',
      label: worldSystem_tag(b),
      gone: !!(destroyed & (1 << b.index)),
      ring: worldRing_of(system, b.index),
    })),
  };
}
