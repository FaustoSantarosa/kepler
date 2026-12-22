// @file What keeps a body's need possible while it is rolled (notes WORLD.md §11): the suns' heat factor, the
// temperate band an orbit is narrowed into, gravity that fits a need, the cells' directions and the count of mild
// cells a sea must leave dry. Pure checks and lists: worldBodyRoll and worldBodyMap narrow their ranges with them.
// Integers only.
import type { HexGrid } from './hexGrid';
import { hexGrid_get } from './hexGrid';
import type { WorldBodyConfig, WorldBodyNeed, WorldBodyValues } from './worldBody';
import { worldBodyCaves_half } from './worldBodyCaves';
import { worldBodyHeat_at } from './worldBodyHeat';
import type { WorldSystem, WorldSystemBody, WorldSystemConfig } from './worldSystem';
import { worldSystemSuns_COLORS } from './worldSystemSuns';

/** Every integer from min to max (both included). */
export function worldBodyFit_list(min: number, max: number): number[] {
  const out: number[] = [];
  for (let v = min; v <= max; v++) out.push(v);
  return out;
}

/** One of `list` by one draw (a narrowed range: with the whole range it is a plain roll). Empty lists give `fallback`. */
export function worldBodyFit_pick<T>(below: (n: number) => number, list: readonly T[], fallback: T): T {
  if (list.length === 0) {
    below(1);
    return fallback;
  }
  return list[below(list.length)];
}

/** A sum mapped to a factor (percent): least → factorPercent[0], average → 100, most → factorPercent[1], linear between. */
function worldBodyFit_factor(sum: number, [least, average, most]: number[], [low, high]: number[]): number {
  if (sum <= average) return low + Math.trunc(((100 - low) * Math.max(0, sum - least)) / Math.max(1, average - least));
  return Math.min(high, 100 + Math.trunc(((high - 100) * (sum - average)) / Math.max(1, most - average)));
}

/** The suns' heat factor (percent): their summed sizes × their summed color heats, each about 50–150, average 100. */
export function worldBodyFit_sunHeat(suns: readonly WorldSystemBody[], settings: WorldBodyConfig): number {
  const T = settings.temperature;
  let size = 0;
  let heat = 0;
  for (const sun of suns) {
    size += sun.size;
    heat += T.colorHeat[Math.max(0, worldSystemSuns_COLORS.indexOf(sun.color))] ?? 100;
  }
  return Math.trunc((worldBodyFit_factor(size, T.sizeSum, T.factorPercent) * worldBodyFit_factor(heat, T.heatSum, T.factorPercent)) / 100);
}

/** Temperature from distance before pressure (°C): the suns' heat at the first orbit, colder further out, plus jitter. */
export function worldBodyFit_fromDistance(system: WorldSystem, orbitRadius: number, jitter: number, settings: WorldBodyConfig, systemSettings: WorldSystemConfig): number {
  const T = settings.temperature;
  const out = orbitRadius - system.push - systemSettings.planets.firstOrbit;
  return Math.trunc((T.sunHeat * system.heat) / 100) - Math.trunc((out * T.coolPer100) / 100) + jitter;
}

/**
 * The band a habitable body's temperature from distance is narrowed into. Pressure only pulls it toward denseMean (inside
 * the habitable range) and a locked body's middle stays as it is, so cells near the equator end up mild.
 */
export function worldBodyFit_band(settings: WorldBodyConfig): [number, number] {
  const H = settings.habitable.temperature;
  const T = settings.temperature;
  return [H[0] + T.bandMargin + T.swingCap, H[1] - T.swingCap];
}

/** How much of the swings a larger, denser air leaves (percent): halves when pressure × air height reaches dampPressure. */
export function worldBodyFit_swingDamp(pressure: number, airBase: number, settings: WorldBodyConfig): number {
  const T = settings.temperature;
  const column = Math.floor((pressure * airBase) / Math.max(1, settings.atmosphere.height[1]));
  return Math.floor((100 * T.dampPressure) / (T.dampPressure + column));
}

/** The day/night swing (± °C): none on a body locked to the sun (its faces stay as they are). */
export function worldBodyFit_swingDay(damp: number, hotSide: number, settings: WorldBodyConfig): number {
  return hotSide !== 0 ? 0 : Math.trunc((settings.temperature.dayNight * damp) / 100);
}

/** A cell's swing (± °C) at latitude y (permille): day/night plus the season's share, nothing at the equator. */
export function worldBodyFit_swing(values: WorldBodyValues, y: number): number {
  return values.swingDay + Math.trunc((values.swingSeason * Math.abs(y)) / 1000);
}

/** The orbit jitters of a planet's slot that keep a temperature jitter able to land in the band (all of them when free). */
export function worldBodyFit_orbitJitters(system: WorldSystem, planet: WorldSystemBody, need: WorldBodyNeed, settings: WorldBodyConfig, systemSettings: WorldSystemConfig): number[] {
  const P = systemSettings.planets;
  const all = worldBodyFit_list(P.orbitJitter[0], P.orbitJitter[1]);
  if (need !== 'habitable') return all;
  const base = system.push + P.firstOrbit + planet.slot * P.orbitStep;
  return all.filter((j) => worldBodyFit_heatJitters(system, base + j, need, settings, systemSettings).length > 0);
}

/** The temperature jitters that put a habitable body's temperature from distance in the band (all when free). */
export function worldBodyFit_heatJitters(system: WorldSystem, orbitRadius: number, need: WorldBodyNeed, settings: WorldBodyConfig, systemSettings: WorldSystemConfig): number[] {
  const J = settings.temperature.jitter;
  const all = worldBodyFit_list(J[0], J[1]);
  if (need !== 'habitable') return all;
  const [low, high] = worldBodyFit_band(settings);
  return all.filter((j) => {
    const t = worldBodyFit_fromDistance(system, orbitRadius, j, settings, systemSettings);
    return t >= low && t <= high;
  });
}

/** Whether a body could still be habitable from its slot (a moon: its planet's): some orbit reaches the band. */
export function worldBodyFit_slotReaches(system: WorldSystem, body: WorldSystemBody, settings: WorldBodyConfig, systemSettings: WorldSystemConfig): boolean {
  const planet = body.kind === 'moon' ? system.bodies[body.parent] : body;
  return worldBodyFit_orbitJitters(system, planet, 'habitable', settings, systemSettings).length > 0;
}

/** Gravity-magnetism from radii and core density. */
export function worldBodyFit_gravity(surfaceRadius: number, coreRadius: number, density: number, settings: WorldBodyConfig): number {
  return surfaceRadius + Math.floor((coreRadius * density) / Math.max(1, settings.core.divisor));
}

/** Whether core and surface radii suit a need: air needs gravity for an atmosphere; habitable also the habitable range and no lava world. */
export function worldBodyFit_radii(need: WorldBodyNeed, surfaceRadius: number, coreRadius: number, density: number, settings: WorldBodyConfig): boolean {
  if (!need) return true;
  const g = worldBodyFit_gravity(surfaceRadius, coreRadius, density, settings);
  if (g < settings.atmosphere.minGravity) return false;
  if (need === 'air') return true;
  const H = settings.habitable.gravity;
  return g >= H[0] && g <= H[1] && surfaceRadius >= coreRadius;
}

export interface WorldBodyFitCells {
  grid: HexGrid;
  /** Each cell's direction, permille of a unit vector (the body's own frame). */
  x: Int16Array;
  y: Int16Array;
  z: Int16Array;
  /** 1 on surface cells right over a cave cell (where a pocket's center can be). */
  overCave: Uint8Array;
}

const cellsCache = new Map<number, WorldBodyFitCells>();

/** A body grid's cell directions and cave-grid cells, cached per size. */
export function worldBodyFit_cells(size: number): WorldBodyFitCells {
  let made = cellsCache.get(size);
  if (made) return made;
  const grid = hexGrid_get(size);
  const n = grid.cellCount;
  const x = new Int16Array(n);
  const y = new Int16Array(n);
  const z = new Int16Array(n);
  for (let c = 0; c < n; c++) {
    x[c] = Math.trunc((grid.positions[c * 3] * 1000) / 65536);
    y[c] = Math.trunc((grid.positions[c * 3 + 1] * 1000) / 65536);
    z[c] = Math.trunc((grid.positions[c * 3 + 2] * 1000) / 65536);
  }
  const overCave = new Uint8Array(n);
  for (const f of worldBodyCaves_half(grid).fineOf) overCave[f] = 1;
  made = { grid, x, y, z, overCave };
  cellsCache.set(size, made);
  return made;
}

/** A temperature, swinging ± `swing`, that stays in the habitable range at both ends. */
export function worldBodyFit_mild(temperature: number, settings: WorldBodyConfig, swing = 0): boolean {
  const H = settings.habitable.temperature;
  return temperature - swing >= H[0] && temperature + swing <= H[1];
}

/**
 * Mild cells of a body whose temperature is settled (temperature does not depend on the sea), mild at both ends of their
 * swing; with caves those over a cave cell whose cave would be mild, where a forced cave can start. A sea of fewer cells always leaves one of them dry.
 */
export function worldBodyFit_mildCells(values: WorldBodyValues, size: number, settings: WorldBodyConfig): number {
  const cells = worldBodyFit_cells(size);
  let count = 0;
  for (let c = 0; c < cells.grid.cellCount; c++) {
    if (values.caves && !cells.overCave[c]) continue;
    const t = worldBodyHeat_at(values, cells.x[c], cells.y[c], settings);
    const swing = worldBodyFit_swing(values, cells.y[c]);
    const mild = values.caves
      ? worldBodyFit_mild(worldBodyFit_caveTemperature(t, settings), settings, worldBodyFit_caveSwing(swing, settings))
      : worldBodyFit_mild(t, settings, swing);
    if (mild) count++;
  }
  return count;
}

/** A non-lava cave's swing: the rock keeps out the same share as of the temperature. */
export function worldBodyFit_caveSwing(swing: number, settings: WorldBodyConfig): number {
  return Math.trunc((swing * (100 - settings.temperature.caveInsulation)) / 100);
}

/** A non-lava cave's temperature from the surface over its center: between the optimal temperature and that one. */
export function worldBodyFit_caveTemperature(above: number, settings: WorldBodyConfig): number {
  const T = settings.temperature;
  return T.habitable + Math.trunc(((above - T.habitable) * (100 - T.caveInsulation)) / 100);
}
