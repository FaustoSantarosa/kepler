// @file A planet's surface from the seed: ground heights (mountains and valleys), sea level, materials, and its conditions.
//
// Heights are sums of round bumps (integer falloff by squared distance), so the whole surface follows from a few numbers.
// Static during a run, except rare planet events that regenerate a region.
import { config_Z_UNITS_PER_LAYER } from '../../shared/config';
import type { GameState } from './gameState';
import { gameRandom_PURPOSE, gameRandom_below, gameRandom_range } from './gameRandom';
import { hexGrid_distance2 } from './hexGrid';
import type { WorldSystemBody } from './worldSystem';

/** Ground materials (color ids for drawing; also what grows where). */
export const worldPlanet_MATERIAL = { soil: 0, sand: 1, rock: 2, snow: 3, seabed: 4, ash: 5 } as const;

const LOWEST = -90;
const HIGHEST = 170;
/** Strongest per-cell spike (z units, ±). Kept under half the step-up and rock limits so spiky ground stays walkable. */
export const worldPlanet_SPIKES_MAX = 12;

/** Fills state.ground, state.material and state.planet for this body. */
export function worldPlanet_build(state: GameState, body: WorldSystemBody): void {
  const grid = state.grid;
  const seed = state.header.seed;
  const cells = grid.cellCount;
  const heights = new Int32Array(cells);
  const bumps = 10 + gameRandom_below(14, seed, body.index, 0, gameRandom_PURPOSE.terrain);
  for (let b = 0; b < bumps; b++) {
    const id = 1000 + b * 4;
    const center = gameRandom_below(cells, seed, body.index, id, gameRandom_PURPOSE.terrain);
    const height = gameRandom_range(-80, 150, seed, body.index, id + 1, gameRandom_PURPOSE.terrain);
    // Radius as a squared distance (adjacent cells are ~256 apart at subdivision 20).
    const reach = gameRandom_range(256 * 9, 256 * 120, seed, body.index, id + 2, gameRandom_PURPOSE.terrain);
    for (let c = 0; c < cells; c++) {
      const d2 = hexGrid_distance2(grid, c, center);
      if (d2 < reach) heights[c] += Math.floor((height * (reach - d2)) / reach);
    }
  }
  // Per-cell spikes with a per-planet intensity (0 = smooth, worldPlanet_SPIKES_MAX = jagged; assumption #30).
  const spikes = gameRandom_range(0, worldPlanet_SPIKES_MAX, seed, body.index, 3, gameRandom_PURPOSE.terrain);
  for (let c = 0; c < cells; c++) {
    const noise = gameRandom_range(-4, 4, seed, body.index, 50000 + c, gameRandom_PURPOSE.terrain);
    const spike = spikes > 0 ? gameRandom_range(-spikes, spikes, seed, body.index, 400000 + c, gameRandom_PURPOSE.terrain) : 0;
    state.ground[c] = Math.max(LOWEST, Math.min(HIGHEST, heights[c] + noise + spike));
  }

  const seaLevel = worldPlanet_seaLevel(state.ground, body.seaPercent);
  state.material = new Uint8Array(cells);
  for (let c = 0; c < cells; c++) state.material[c] = worldPlanet_material(state, c, body, seaLevel);

  state.planet = {
    gravity: body.gravity,
    gravityEvery: body.gravityEvery,
    breathable: body.breathable,
    oxygen: body.oxygen,
    temperature: body.temperature,
    radiation: body.radiation,
    seaLevel: seaLevel ?? -1,
    hasSea: seaLevel !== null,
    dayTicks: body.dayTicks,
    interference: body.interference,
    layers: body.layers,
    hue: body.hue,
    air: body.air,
    name: body.name,
    bodyIndex: body.index,
  };
}

/** The height under which `percent` of the cells lie (null = no sea). */
function worldPlanet_seaLevel(ground: Int16Array, percent: number): number | null {
  if (percent <= 0) return null;
  const sorted = [...ground].sort((a, b) => a - b);
  return Math.min(config_Z_UNITS_PER_LAYER - 1, sorted[Math.floor((sorted.length * percent) / 100)] + 2);
}

function worldPlanet_material(state: GameState, cell: number, body: WorldSystemBody, seaLevel: number | null): number {
  const M = worldPlanet_MATERIAL;
  const h = state.ground[cell];
  if (seaLevel !== null && h < seaLevel) return M.seabed;
  if (seaLevel !== null && h < seaLevel + 8) return M.sand;
  if (h > 120 || body.temperature < -40) return M.snow;
  if (body.air === 'none') return h > 40 ? M.rock : M.ash;
  // Steep cells (a neighbor much higher or lower) are bare rock.
  const grid = state.grid;
  for (let k = 0; k < grid.neighborCount[cell]; k++) {
    if (Math.abs(state.ground[grid.neighbors[cell * 6 + k]] - h) > 24) return M.rock;
  }
  if (body.temperature > 45) return M.sand;
  return M.soil;
}
