// @file A body's per-cell maps from its values (notes WORLD.md §7), on its own hex grid: depressions holding the ocean
// (never on a locked body's hot face), lava-world islands, cave holes with their pockets joined into cave systems
// (worldBodyCaves; hot with lava, underwater, or with their own sea and air), the temperature map, and the ice pass.
// Cells only: the cave heights are worldCave's.
import type { HexGrid } from './hexGrid';
import { hexGrid_get } from './hexGrid';
import type { WorldBodyAir, WorldBodyConfig, WorldBodyLiquid, WorldBodyRng, WorldBodyValues } from './worldBody';
import { worldBody_AIRS, worldBody_CONFIG, worldBody_LIQUIDS, worldBody_rng } from './worldBody';
import { worldBodyCaves_build } from './worldBodyCaves';
import { worldBodyHeat_at, worldBodyHeat_frozen, worldBodyHeat_onHotFace } from './worldBodyHeat';

/** What lies on the outside at a cell. */
export const worldBodyMap_SURFACE = { ground: 0, sea: 1, ice: 2, lava: 3 } as const;

export interface WorldBodyMapCaves {
  id: number;
  /** Pockets (one per hole) joined into this system: more than 1 = passages. */
  pockets: number;
  /** Hole cells (surface cells, grown round). */
  holes: number[];
  cells: number;
  /** Floor below the core: lava seas, too hot. */
  hot: boolean;
  /** A hole lies under the ocean: the caves are filled with the ocean's liquid (even under ice). */
  underwater: boolean;
  sea: WorldBodyLiquid | 'lava' | null;
  /** Its own air when it is not joined to the ocean (null when underwater). */
  air: WorldBodyAir | null;
  /** Its own temperature (°C): hot caves `hotCave`, others near `habitable`, following the surface above a little. */
  temperature: number;
}

export interface WorldBodyMap {
  grid: HexGrid;
  /** worldBodyMap_SURFACE per cell. */
  surface: Uint8Array;
  /** Surface temperature per cell (kept for later rules). */
  temperature: Int16Array;
  /** 1 on hole cells (a hole under the sea makes no hole in the sea; a frozen sea keeps its holes open). */
  hole: Uint8Array;
  /** Cave system id under each cell (open cave or hole), -1 none (rock). */
  cave: Int16Array;
  /** How open the cave is under each cell: 100 in a pocket, falling to 0 at the joining silhouette (worldBodyCaves). */
  open: Uint8Array;
  caves: WorldBodyMapCaves[];
  /** 1 inside a locked body's hot face, 2 inside its cold face, 0 elsewhere. */
  face: Uint8Array;
}

export function worldBodyMap_build(seed: number, values: WorldBodyValues, size: number, settings: WorldBodyConfig = worldBody_CONFIG): WorldBodyMap {
  const grid = hexGrid_get(size);
  const n = grid.cellCount;
  const rng = worldBody_rng(seed, values.index, 1);
  const S = worldBodyMap_SURFACE;
  const x = new Int16Array(n);
  const y = new Int16Array(n);
  for (let c = 0; c < n; c++) {
    x[c] = Math.trunc((grid.positions[c * 3] * 1000) / 65536);
    y[c] = Math.trunc((grid.positions[c * 3 + 1] * 1000) / 65536);
  }
  const face = new Uint8Array(n);
  for (let c = 0; c < n; c++) face[c] = worldBodyHeat_onHotFace(values, x[c]) ? 1 : values.hotSide !== 0 && x[c] * values.hotSide < -200 ? 2 : 0;

  const surface = new Uint8Array(n);
  if (values.lavaWorld) {
    surface.fill(S.lava);
    worldBodyMap_blobs(grid, rng, 3, Math.floor((n * values.islandPercent) / 100), (c) => surface[c] === S.lava, (c) => (surface[c] = S.ground));
  } else if (values.ocean) {
    const worldBodyMap_allowed = (c: number) => face[c] !== 1 && surface[c] === S.ground;
    if (values.oceanLevelPercent >= 100) for (let c = 0; c < n; c++) surface[c] = worldBodyMap_allowed(c) ? S.sea : surface[c];
    else {
      const [few, many] = settings.ocean.depressions;
      worldBodyMap_blobs(grid, rng, rng.range(few, many), Math.floor((n * values.oceanLevelPercent) / 100), worldBodyMap_allowed, (c) => (surface[c] = S.sea));
    }
  }

  const temperature = new Int16Array(n);
  for (let c = 0; c < n; c++) temperature[c] = worldBodyHeat_at(values, x[c], y[c], settings);

  const hole = new Uint8Array(n);
  const cave = new Int16Array(n).fill(-1);
  const open = new Uint8Array(n);
  const caves = values.caves ? worldBodyMap_caves(grid, rng, values, settings, surface, temperature, hole, cave, open) : [];

  // The ice pass: once, fixed for the run. Holes stay open through a frozen sea.
  for (let c = 0; c < n; c++) {
    if (surface[c] === S.sea && !hole[c] && values.ocean && worldBodyHeat_frozen(values.ocean, temperature[c], settings)) surface[c] = S.ice;
  }
  return { grid, surface, temperature, hole, cave, open, caves, face };
}

/** Holes, pockets and wall bands (worldBodyCaves), then each cave system's sea and air. */
function worldBodyMap_caves(grid: HexGrid, rng: WorldBodyRng, values: WorldBodyValues, settings: WorldBodyConfig, surface: Uint8Array, temperature: Int16Array, hole: Uint8Array, cave: Int16Array, open: Uint8Array): WorldBodyMapCaves[] {
  const C = settings.caves;
  const cells = worldBodyCaves_build(grid, rng, values, settings);
  hole.set(cells.hole);
  cave.set(cells.cave);
  open.set(cells.open);
  const systems: WorldBodyMapCaves[] = cells.systems.map((s, id) => ({
    id, pockets: s.pockets, holes: s.holes, cells: s.cells, hot: values.caveHot,
    underwater: !values.caveHot && s.holes.some((c) => surface[c] === worldBodyMap_SURFACE.sea), sea: null, air: null, temperature: 0,
  }));
  for (const system of systems) {
    if (system.hot) system.sea = 'lava';
    else if (system.underwater) system.sea = values.ocean;
    else if (rng.below(100) < C.seaPercent) system.sea = worldBody_LIQUIDS[rng.below(worldBody_LIQUIDS.length)];
    if (!system.underwater) system.air = worldBody_AIRS[rng.below(worldBody_AIRS.length)];
  }
  // Temperature: hot caves are hot; the others sit between the steady rock's `habitable` and the mean of the surface
  // over them, the rock keeping `caveInsulation` percent of the difference out (a cave under a frozen or a scorched
  // surface follows it a little).
  const T = settings.temperature;
  const sum = new Array<number>(systems.length).fill(0);
  const count = new Array<number>(systems.length).fill(0);
  for (let c = 0; c < grid.cellCount; c++) {
    if (cave[c] < 0) continue;
    sum[cave[c]] += temperature[c];
    count[cave[c]]++;
  }
  for (const system of systems) {
    const above = Math.trunc(sum[system.id] / Math.max(1, count[system.id]));
    system.temperature = system.hot ? T.hotCave : T.habitable + Math.trunc(((above - T.habitable) * (100 - T.caveInsulation)) / 100);
  }
  return systems;
}

/** `count` blobs sharing `target` cells; stuck blobs leave room to new ones (a few extra tries). */
function worldBodyMap_blobs(grid: HexGrid, rng: WorldBodyRng, count: number, target: number, allowed: (c: number) => boolean, mark: (c: number) => void): void {
  let left = target;
  for (let b = 0; b < count + 8 && left > 0; b++) {
    let start = -1;
    for (let tries = 0; tries < 64 && start < 0; tries++) {
      const c = rng.below(grid.cellCount);
      if (allowed(c)) start = c;
    }
    if (start < 0) return;
    const share = b < count ? Math.ceil(left / (count - b)) : left;
    const cells = worldBodyMap_grow(grid, rng, start, share, allowed);
    for (const c of cells) mark(c);
    left -= cells.length;
  }
}

/** One random-edged blob of up to `size` cells grown from `start` through allowed cells. */
function worldBodyMap_grow(grid: HexGrid, rng: WorldBodyRng, start: number, size: number, allowed: (c: number) => boolean): number[] {
  const seen = new Set<number>([start]);
  const frontier = [start];
  const cells: number[] = [];
  while (frontier.length > 0 && cells.length < size) {
    const i = rng.below(frontier.length);
    const c = frontier[i];
    frontier[i] = frontier[frontier.length - 1];
    frontier.pop();
    if (!allowed(c)) continue;
    cells.push(c);
    for (let k = 0; k < grid.neighborCount[c]; k++) {
      const next = grid.neighbors[c * 6 + k];
      if (!seen.has(next)) {
        seen.add(next);
        frontier.push(next);
      }
    }
  }
  return cells;
}

export interface WorldBodyMapHabitable {
  /** Gravity in the habitable range and at least one zone (outside cell or cave system) with oxygen air at a habitable temperature. */
  habitable: boolean;
  gravityOk: boolean;
  /** Outside cells (ground or ice, not under liquid) with oxygen air at a habitable temperature. */
  cells: number;
  /** Cave systems with their own oxygen air at a habitable temperature. */
  caves: number;
}

/** Whether a body is habitable (worldBody.config.json `habitable`: a gravity range and a temperature range). */
export function worldBodyMap_habitable(values: WorldBodyValues, map: WorldBodyMap, settings: WorldBodyConfig = worldBody_CONFIG): WorldBodyMapHabitable {
  const H = settings.habitable;
  const gravityOk = values.gravityMagnetism >= H.gravity[0] && values.gravityMagnetism <= H.gravity[1];
  const worldBodyMap_mild = (t: number) => t >= H.temperature[0] && t <= H.temperature[1];
  let cells = 0;
  if (values.air === 'oxygen') {
    for (let c = 0; c < map.grid.cellCount; c++) {
      const s = map.surface[c];
      if ((s === worldBodyMap_SURFACE.ground || s === worldBodyMap_SURFACE.ice) && worldBodyMap_mild(map.temperature[c])) cells++;
    }
  }
  const caves = map.caves.filter((c) => c.air === 'oxygen' && !c.hot && worldBodyMap_mild(c.temperature)).length;
  return { habitable: gravityOk && cells + caves > 0, gravityOk, cells, caves };
}
