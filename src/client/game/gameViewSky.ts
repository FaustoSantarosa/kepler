// @file The solar system as the renderer needs it: each body's orbit numbers (integers), so it can draw them smoothly.
//
// The renderer computes positions between ticks in floats from these (render may use floats; the rules keep using
// worldSystem_position). Plain data, no rules.
import type { GameState } from './gameState';
import { worldSystem_tilt } from './worldSystem';

export interface GameViewSkyBody {
  index: number;
  /** The body it orbits (-1 for the star). */
  parent: number;
  /** Orbit radius (world units), ticks per orbit, start angle and ticks per day (1/4096 turns), y tilt (× z / 12). */
  orbitRadius: number;
  orbitTicks: number;
  orbitPhase: number;
  dayTicks: number;
  tilt: number;
  size: number;
  color: number;
  isStar: boolean;
  name: string;
  /** Destroyed (exploded): not drawn. */
  gone: boolean;
}

export interface GameViewSkyOrbits {
  /** The body the crew is on (its frame is the one drawn). */
  here: number;
  bodies: GameViewSkyBody[];
}

export function gameViewSky_orbits(state: GameState): GameViewSkyOrbits {
  const destroyed = state.header.destroyed;
  return {
    here: state.planet.bodyIndex,
    bodies: state.system.bodies.map((b) => ({
      index: b.index,
      parent: b.parent,
      orbitRadius: b.orbitRadius,
      orbitTicks: b.orbitTicks,
      orbitPhase: b.orbitPhase,
      dayTicks: b.dayTicks,
      tilt: worldSystem_tilt(b.index),
      size: b.size,
      color: b.color,
      isStar: b.kind === 'star',
      name: b.name,
      gone: !!(destroyed & (1 << b.index)),
    })),
  };
}
