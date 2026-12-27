// @file The heights the HUD's ambient sensor marks, from the CB's center in world units: the top of its air, its sea, its ground on the mean and its lowest cave floor; and the farthest any air of the game reaches.
import type { GameState } from './gameState';
import { worldBody_CONFIG } from './worldBody';
import { worldCave_KIND } from './worldCave';
import { worldSystem_CONFIG, worldSystem_Z_PER_UNIT } from './worldSystem';

export interface GameViewHeights {
  most: number;
  atmosphere: number | null;
  sea: number | null;
  surface: number;
  cave: number | null;
}

const A = worldBody_CONFIG.atmosphere;
/** The largest planet under the tallest air. */
const MOST = worldSystem_CONFIG.planets.size[1] / 2 + (A.height[1] * A.heightScale + A.heightLift) / 10;
/** The ground is averaged again after this long (ticks): an eruption may have changed it. */
const AGAIN = 200;

let last: { ground: Int16Array | null; until: number; from: number; surface: number; cave: number | null } = { ground: null, until: 0, from: 0, surface: 0, cave: null };

export function gameViewHeights_of(state: GameState): GameViewHeights {
  const { planet, ground, cave } = state;
  const { tick } = state.header;
  if (last.ground !== ground || tick >= last.until || tick < last.from) {
    const K = worldCave_KIND;
    let [sum, count, low] = [0, 0, Infinity];
    for (let c = 0; c < ground.length; c++) {
      const kind = cave?.kind[c] ?? K.rock;
      if (kind !== K.hole && !cave?.rim[c]) {
        sum += ground[c];
        count++;
      }
      if (cave && (kind === K.open || kind === K.hole)) low = Math.min(low, cave.floor[c]);
    }
    last = { ground, from: tick, until: tick + AGAIN, surface: count ? sum / count : 0, cave: low < Infinity ? low : null };
  }
  const radius = (state.system.bodies[planet.bodyIndex]?.size ?? 0) / 2;
  const values = state.system.values[planet.bodyIndex];
  const gameViewHeights_at = (z: number): number => radius + z / worldSystem_Z_PER_UNIT;
  return {
    most: MOST,
    atmosphere: planet.air !== 'none' && values?.airHeight ? radius + values.airHeight / 10 : null,
    sea: planet.hasSea ? gameViewHeights_at(planet.seaLevel) : null,
    surface: gameViewHeights_at(last.surface),
    cave: last.cave === null ? null : gameViewHeights_at(last.cave),
  };
}
