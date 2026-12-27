// @file A planet's surface from the seed: ground heights (mountains and valleys) bent round the body generator's sea,
// ice and lava cells, the caves under it (worldCave: layer 0), materials, and its conditions (worldBodyGame: air, gravity, liquid, temperature map).
//
// Heights are sums of round bumps (integer falloff by squared distance), so the whole surface follows from a few numbers.
// Static during a run, except rare planet events that regenerate a region.
import type { GameState } from './gameState';
import { gameRandom_PURPOSE, gameRandom_below, gameRandom_range } from './gameRandom';
import { hexGrid_distance2 } from './hexGrid';
import type { WorldBodyGame } from './worldBodyGame';
import { worldBodyGame_first, worldBodyGame_of } from './worldBodyGame';
import type { WorldBodyLiquid } from './worldBody';
import { worldBody_CONFIG } from './worldBody';
import { worldBodyMap_SURFACE } from './worldBodyMap';
import { worldCave_build } from './worldCave';
import type { WorldSystemBody } from './worldSystem';
import { worldTide_height, worldTide_response } from './worldTide';

/** Ground materials (color ids for drawing; also what grows where). A frozen sea is its liquid's own ice: ice<Liquid>. */
export const worldPlanet_MATERIAL = { soil: 0, sand: 1, rock: 2, snow: 3, seabed: 4, ash: 5, iceWater: 6, iceMethane: 7, iceAmmonia: 8 } as const;
/** Each sea liquid's ice. */
export const worldPlanet_ICE: Record<WorldBodyLiquid, number> = { water: worldPlanet_MATERIAL.iceWater, methane: worldPlanet_MATERIAL.iceMethane, ammonia: worldPlanet_MATERIAL.iceAmmonia };

/** How far ice, moving or not, stands over the highest tide (z units). */
export const worldPlanet_ICE_OVER_TIDE = 2;

const LOWEST = -90;
const HIGHEST = 170;
/** Strongest per-cell spike (z units, ±). Kept under half the step-up and rock limits so spiky ground stays walkable. */
export const worldPlanet_SPIKES_MAX = 12;

/** Fills state.ground, state.material and state.planet for this body (state.system set). */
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
    heights[c] += noise + spike;
  }

  // Ground and materials formed under the first air; only `air` is today's.
  const game = worldBodyGame_first(state.system, body.index);
  const seaLevel = game ? worldPlanet_shape(state, game, heights) : null;
  if (seaLevel === null) for (let c = 0; c < cells; c++) state.ground[c] = worldPlanet_clamp(heights[c]);
  // Caves under it (layer 0): holes drop to their floor, the roof pinches round them (worldCave).
  state.cave = game ? worldCave_build(state.system.seed, game.values, game.map, state.ground, worldBody_CONFIG) : null;
  if (state.cave) state.ground.set(state.cave.surface);
  const temperatures = game?.map.temperature ?? new Int16Array(cells).fill(15);
  state.material = new Uint8Array(cells);
  for (let c = 0; c < cells; c++) state.material[c] = worldPlanet_material(state, c, game, seaLevel, temperatures[c]);

  state.planet = {
    gravity: game?.gravity ?? 1,
    gravityEvery: game?.gravityEvery ?? 1,
    temperature: game?.temperature ?? 15,
    temperatures,
    radiation: body.radiation,
    seaLevel: seaLevel ?? -1,
    hasSea: seaLevel !== null && game?.liquid != null,
    liquid: game?.liquid ?? '',
    liquidPreset: game?.liquidPreset ?? 'seaWater',
    dayTicks: body.dayTicks,
    interference: body.interference,
    caves: !!game && (game.values.caves || game.values.lavaWorld),
    caveZones: game?.caves ?? [],
    cloudShell: !!game && game.values.airBase >= CLOUD_SHELL_AIR_HEIGHT,
    hue: body.hue,
    air: worldBodyGame_of(state.system, body.index)?.air ?? 'none',
    bodyIndex: body.index,
  };
}

function worldPlanet_clamp(h: number): number {
  return Math.max(LOWEST, Math.min(HIGHEST, h));
}

/**
 * Bends the ground round the generator's map (worldBodyMap): sea and lava cells sink under the liquid, deeper away from
 * the shore; land rises out of it, its own bumps coming back away from the shore; sea that never melts is solid ice, flat above
 * the highest tide (ice that comes and goes is no ground: gameIce). Returns the liquid's level (z units), null when the map has neither liquid nor ice.
 * Caves are laid under it afterwards (worldCave_build), which also cuts the holes and pinches their rims.
 */
function worldPlanet_shape(state: GameState, game: WorldBodyGame, heights: Int32Array): number | null {
  const grid = state.grid;
  const surface = game.map.surface;
  const S = worldBodyMap_SURFACE;
  const n = grid.cellCount;
  const worldPlanet_wet = (c: number) => surface[c] !== S.ground;
  let any = false;
  for (let c = 0; c < n && !any; c++) any = worldPlanet_wet(c);
  if (!any) return null;
  // Hops to the nearest cell of the other kind (land ↔ sea, ice or lava), breadth first from both shores.
  const hops = new Int16Array(n).fill(-1);
  const queue: number[] = [];
  for (let c = 0; c < n; c++) {
    for (let k = 0; k < grid.neighborCount[c]; k++) {
      if (worldPlanet_wet(grid.neighbors[c * 6 + k]) !== worldPlanet_wet(c)) {
        hops[c] = 0;
        queue.push(c);
        break;
      }
    }
  }
  for (let i = 0; i < queue.length; i++) {
    const c = queue[i];
    for (let k = 0; k < grid.neighborCount[c]; k++) {
      const next = grid.neighbors[c * 6 + k];
      if (hops[next] < 0 && worldPlanet_wet(next) === worldPlanet_wet(c)) {
        hops[next] = hops[c] + 1;
        queue.push(next);
      }
    }
  }
  const worldPlanet_far = (c: number) => (hops[c] < 0 ? 99 : hops[c]); // no shore at all (a world all sea or all land)
  const level = SEA_LEVEL;
  const tide = game.liquid ? Math.trunc((worldTide_height(state.system, game.values.index) * worldTide_response(game.liquid)) / 100) : 0;
  const iceTop = level + tide + worldPlanet_ICE_OVER_TIDE;
  for (let c = 0; c < n; c++) {
    if (surface[c] === S.ice) state.ground[c] = iceTop;
    else if (worldPlanet_wet(c)) state.ground[c] = worldPlanet_clamp(level - 3 - Math.min(SEA_DEPTH, worldPlanet_far(c) * 12) + (heights[c] % 5));
    else state.ground[c] = worldPlanet_clamp(level + 3 + Math.min(Math.max(0, ((heights[c] - LOWEST) * 2) / 3) | 0, worldPlanet_far(c) * 16));
  }
  return level;
}

/** Drawn atmosphere height (r10, worldBody airBase) from which the cloud floor's shell is drawn (the old 3-layer planets). */
const CLOUD_SHELL_AIR_HEIGHT = 20;

/** The liquid's level (z units) and how deep the sea floor gets away from the shore. */
const SEA_LEVEL = 0;
const SEA_DEPTH = 80;

function worldPlanet_material(state: GameState, cell: number, game: WorldBodyGame | null, seaLevel: number | null, temperature: number): number {
  const M = worldPlanet_MATERIAL;
  const h = state.ground[cell];
  const surface = game?.map.surface[cell] ?? worldBodyMap_SURFACE.ground;
  if (surface === worldBodyMap_SURFACE.ice) return worldPlanet_ICE[game?.values.ocean ?? 'water'];
  if (surface !== worldBodyMap_SURFACE.ground) return surface === worldBodyMap_SURFACE.lava ? M.ash : M.seabed;
  if (seaLevel !== null && h < seaLevel + 8) return game?.liquid === 'lava' ? M.ash : M.sand;
  if (h > 120 || temperature < -40) return M.snow;
  if (!game || game.air === 'none') return h > 40 ? M.rock : M.ash;
  // Steep cells (a neighbor much higher or lower) are bare rock.
  const grid = state.grid;
  for (let k = 0; k < grid.neighborCount[cell]; k++) {
    if (Math.abs(state.ground[grid.neighbors[cell * 6 + k]] - h) > 24) return M.rock;
  }
  if (temperature > 45) return M.sand;
  return M.soil;
}
