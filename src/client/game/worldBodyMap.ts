// @file A body's per-cell maps from its values (notes WORLD.md §7, §11), on its own hex grid, in this order:
// depressions holding the ocean (never on a locked body's hot face) or lava-world islands, the temperature map, the ice
// pass, then cave holes with their pockets joined into cave systems (worldBodyCaves). Each pocket has its own floor
// (below the core: lava) and temperature; each system its ambient: flooded by a liquid sea through a hole, else its own
// air (none where gravity is too low to hold one). A habitable body still missing its zone narrows its holes, first pocket and last
// air so one cave gets it. Cells only: the cave heights are worldCave's.
import type { HexGrid } from './hexGrid';
import type { WorldBodyAir, WorldBodyConfig, WorldBodyLiquid, WorldBodyRng, WorldBodyValues } from './worldBody';
import { worldBody_AIRS, worldBody_CONFIG, worldBody_LIQUIDS, worldBody_rng } from './worldBody';
import type { WorldBodyCavesRule } from './worldBodyCaves';
import { worldBodyCaves_build } from './worldBodyCaves';
import { worldBodyFit_caveSwing, worldBodyFit_caveTemperature, worldBodyFit_cells, worldBodyFit_mild, worldBodyFit_pick, worldBodyFit_swing } from './worldBodyFit';
import { worldBodyHeat_at, worldBodyHeat_onHotFace } from './worldBodyHeat';
import { worldIce_KIND, worldIce_climate, worldIce_kind } from './worldIce';

/** What lies on the outside at a cell. Ice: the sea that never melts; ice that comes and goes lies over sea cells (WorldBodyMap.ice). */
export const worldBodyMap_SURFACE = { ground: 0, sea: 1, ice: 2, lava: 3 } as const;

/** A cave system: connected pockets sharing one ambient. */
export interface WorldBodyMapCaves {
  id: number;
  /** Its pockets (ids in `pockets`; one per hole): more than 1 = passages. */
  pockets: number[];
  /** Hole cells (surface cells, grown round). */
  holes: number[];
  cells: number;
  /** A hole lies in a sea that is ever open (not in ice that never melts): every connected cave is filled with the sea's liquid. */
  underwater: boolean;
  /** The liquid in its non-lava pockets: the sea's when underwater, else its own sea or none. */
  sea: WorldBodyLiquid | null;
  /** Its air when not underwater; null where gravity is too low for one (and when underwater). */
  air: WorldBodyAir | null;
}

/** One cave (pocket): its own floor, lava and temperature. */
export interface WorldBodyMapPocket {
  id: number;
  system: number;
  /** Floor radius (r10); below the core: a lava cave. */
  floor: number;
  hot: boolean;
  /** The surface cell over its center (its seed). */
  center: number;
  /** °C: lava caves `hotCave`; others between `habitable` and the surface over the center (`caveInsulation`). */
  temperature: number;
  /** ± °C around it (a share of the surface's swing over the center; 0 in lava). */
  swing: number;
  /** The liquid in its low parts: lava in a lava cave (unless flooded), else its system's. */
  sea: WorldBodyLiquid | 'lava' | null;
}

export interface WorldBodyMap {
  grid: HexGrid;
  /** worldBodyMap_SURFACE per cell. */
  surface: Uint8Array;
  /** What the seasons do to the sea there (worldIce_KIND). */
  ice: Uint8Array;
  /** Surface temperature per cell: the middle of its range. */
  temperature: Int16Array;
  /** ± °C each cell swings (day/night and seasons, notes WORLD.md §12). */
  swing: Int16Array;
  /** 1 on hole cells (a hole in the liquid sea floods its caves; one through ice does not). */
  hole: Uint8Array;
  /** Cave system id under each cell (open cave or hole), -1 none (rock). */
  cave: Int16Array;
  /** Pocket id under each cell, -1 none. */
  pocket: Int16Array;
  pockets: WorldBodyMapPocket[];
  /** How open the cave is under each cell: 100 in a pocket, falling to 0 at the joining silhouette (worldBodyCaves). */
  open: Uint8Array;
  caves: WorldBodyMapCaves[];
  /** 1 inside a locked body's hot face, 2 inside its cold face, 0 elsewhere. */
  face: Uint8Array;
}

export function worldBodyMap_build(seed: number, values: WorldBodyValues, size: number, settings: WorldBodyConfig = worldBody_CONFIG): WorldBodyMap {
  const { grid, x, y } = worldBodyFit_cells(size);
  const n = grid.cellCount;
  const rng = worldBody_rng(seed, values.index, 1);
  const S = worldBodyMap_SURFACE;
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
  const swing = new Int16Array(n);
  for (let c = 0; c < n; c++) {
    temperature[c] = worldBodyHeat_at(values, x[c], y[c], settings);
    swing[c] = worldBodyFit_swing(values, y[c]);
  }

  // The ice pass, before the holes: only a hole through ice that never melts floods nothing.
  const ice = new Uint8Array(n);
  const climate = worldIce_climate(values);
  for (let c = 0; c < n; c++) {
    if (surface[c] !== S.sea) continue;
    ice[c] = worldIce_kind(climate, temperature[c], y[c], settings);
    if (ice[c] === worldIce_KIND.always) surface[c] = S.ice;
  }

  const hole = new Uint8Array(n);
  const cave = new Int16Array(n).fill(-1);
  const pocket = new Int16Array(n).fill(-1);
  const open = new Uint8Array(n);
  const made = values.caves ? worldBodyMap_caves(grid, rng, values, settings, surface, temperature, swing, hole, cave, pocket, open) : { caves: [], pockets: [] };
  return { grid, surface, ice, temperature, swing, hole, cave, pocket, pockets: made.pockets, open, caves: made.caves, face };
}

/**
 * Holes, pockets and wall bands (worldBodyCaves), then each pocket's floor and temperature and each system's sea and
 * air. Every body keeps an accessible (unflooded) cave system: its last hole is narrowed onto worldBodyMap_dry cells away from
 * flooded systems. A habitable
 * body whose outside is not oxygen ("pending") keeps every hole worldBodyMap_dry, starts its first one over a cell whose cave would be
 * mild, lifts that pocket's floor over the core, and forces oxygen on the last system that could hold its zone.
 */
function worldBodyMap_caves(
  grid: HexGrid, rng: WorldBodyRng, values: WorldBodyValues, settings: WorldBodyConfig, surface: Uint8Array, temperature: Int16Array, swing: Int16Array,
  hole: Uint8Array, cave: Int16Array, pocket: Int16Array, open: Uint8Array,
): { caves: WorldBodyMapCaves[]; pockets: WorldBodyMapPocket[] } {
  const C = settings.caves;
  const T = settings.temperature;
  const worldBodyMap_wet = (c: number) => surface[c] === worldBodyMap_SURFACE.sea;
  const worldBodyMap_dry = (c: number) => !worldBodyMap_wet(c);
  // Pending: a habitable body whose outside holds no zone (not oxygen, or no dry cell mild at both ends of its swing).
  let outside = 0;
  if (values.air === 'oxygen') {
    for (let c = 0; c < surface.length; c++) if (surface[c] !== worldBodyMap_SURFACE.sea && surface[c] !== worldBodyMap_SURFACE.lava && worldBodyFit_mild(temperature[c], settings, swing[c])) outside++;
  }
  const pending = values.need === 'habitable' && outside === 0;
  const worldBodyMap_mildCave = (c: number) => worldBodyFit_mild(worldBodyFit_caveTemperature(temperature[c], settings), settings, worldBodyFit_caveSwing(swing[c], settings));
  const worldBodyMap_rule = (h: number): WorldBodyCavesRule => {
    const forced = pending && h === 0;
    // The last hole lies on worldBodyMap_dry ground, apart from flooded systems: it floods nothing and joins no flood, so its system stays worldBodyMap_dry.
    const last = h === values.holes - 1;
    const keepDry = pending || last;
    return { start: keepDry ? worldBodyMap_dry : null, grow: keepDry ? worldBodyMap_dry : null, center: forced ? worldBodyMap_mildCave : null, apart: last };
  };
  const cells = worldBodyCaves_build(grid, rng, values, settings, worldBodyMap_rule, worldBodyMap_wet);
  hole.set(cells.hole);
  cave.set(cells.cave);
  pocket.set(cells.pocket);
  open.set(cells.open);

  const highest = values.surfaceRadius - C.roofGap;
  const pockets: WorldBodyMapPocket[] = cells.centers.map((center, id) => {
    const lowest = pending && id === 0 ? values.coreRadius : Math.max(1, values.coreRadius - C.floorBelowCore);
    const floor = rng.range(Math.min(lowest, highest), highest);
    const hot = floor < values.coreRadius;
    const own = hot ? { temperature: T.hotCave, swing: 0 } : { temperature: worldBodyFit_caveTemperature(temperature[center], settings), swing: worldBodyFit_caveSwing(swing[center], settings) };
    return { id, system: 0, floor, hot, center, ...own, sea: null };
  });
  const systems: WorldBodyMapCaves[] = cells.systems.map((s, id) => {
    for (const p of s.pockets) pockets[p].system = id;
    return { id, pockets: s.pockets, holes: s.holes, cells: s.cells, underwater: s.holes.some(worldBodyMap_wet), sea: null, air: null };
  });
  for (const system of systems) {
    if (system.underwater) system.sea = values.ocean;
    else if (rng.below(100) < C.seaPercent) system.sea = worldBody_LIQUIDS[rng.below(worldBody_LIQUIDS.length)];
  }
  // Cave air needs the gravity an atmosphere needs, not an atmosphere: a body that rolled none can still hold air underground.
  const holdsAir = values.gravityMagnetism >= settings.atmosphere.minGravity;
  // Airs last, systems of lava caves only first. A system "could hold the zone": worldBodyMap_dry, with a mild non-lava cave.
  const worldBodyMap_lavaOnly = (s: WorldBodyMapCaves) => s.pockets.every((p) => pockets[p].hot);
  const order = [...systems.filter(worldBodyMap_lavaOnly), ...systems.filter((s) => !worldBodyMap_lavaOnly(s))];
  const worldBodyMap_couldHold = (s: WorldBodyMapCaves) => !s.underwater && s.pockets.some((p) => !pockets[p].hot && worldBodyFit_mild(pockets[p].temperature, settings, pockets[p].swing));
  const last = order.filter(worldBodyMap_couldHold).pop();
  let held = false;
  for (const system of order) {
    if (system.underwater || !holdsAir) continue;
    const forced = pending && system === last && !held;
    system.air = worldBodyFit_pick(rng.below, forced ? (['oxygen'] as const) : worldBody_AIRS, 'oxygen');
    if (system.air === 'oxygen' && worldBodyMap_couldHold(system)) held = true;
  }
  for (const p of pockets) p.sea = p.hot && !systems[p.system].underwater ? 'lava' : systems[p.system].sea;
  return { caves: systems, pockets };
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
  /** Caves (pockets) not of lava, in a worldBodyMap_dry system with oxygen air, at a habitable temperature. */
  caves: number;
}

/** Whether a body is habitable (worldBody.config.json `habitable`: a gravity range and a temperature range). */
export function worldBodyMap_habitable(values: WorldBodyValues, map: WorldBodyMap, settings: WorldBodyConfig = worldBody_CONFIG): WorldBodyMapHabitable {
  const H = settings.habitable;
  const gravityOk = values.gravityMagnetism >= H.gravity[0] && values.gravityMagnetism <= H.gravity[1];
  let cells = 0;
  if (values.air === 'oxygen') {
    for (let c = 0; c < map.grid.cellCount; c++) {
      const s = map.surface[c];
      if ((s === worldBodyMap_SURFACE.ground || s === worldBodyMap_SURFACE.ice) && worldBodyFit_mild(map.temperature[c], settings, map.swing[c])) cells++;
    }
  }
  const caves = map.pockets.filter((p) => {
    const system = map.caves[p.system];
    return !p.hot && !system.underwater && system.air === 'oxygen' && worldBodyFit_mild(p.temperature, settings, p.swing);
  }).length;
  return { habitable: gravityOk && cells + caves > 0, gravityOk, cells, caves };
}
