// @file Lightning: each weather step, every storm cloud (worldWeatherClouds_storm; blizzards only with blizzardLightning) may throw a strike. A strike starts at
// a tick inside the step, comes out of one of the cloud's puffs and ends on 1…n ground cells (diced at its start; n ends
// = n − 1 bifurcations in the drawn bolt). Integers only, a pure function of the weather's params and the step: every
// browser sees the same strikes with nothing stored or sent. The bolt's zigzag is drawing (renderWeatherBolt).
import { gameRandom_PURPOSE, gameRandom_range } from './gameRandom';
import type { HexGrid } from './hexGrid';
import { hexGrid_nearestCell } from './hexGrid';
import type { WorldWeatherParams, WorldWeatherVec } from './worldWeather';
import { worldWeatherClouds_at, worldWeatherClouds_SCALE, worldWeatherClouds_snow, worldWeatherClouds_storm } from './worldWeatherClouds';

export interface WorldWeatherStormStrike {
  /** Unique per body (from the step and the cloud). */
  id: number;
  cloud: number;
  /** The tick it strikes at (inside its step). */
  tick: number;
  /** Which of the cloud's puffs it comes out of: 0…999 (drawing picks puff = this × puffs / 1000). */
  puff: number;
  /** Ground cells it ends on (distinct; one or more). */
  cells: number[];
}

const P = worldWeatherClouds_SCALE;

/** Strikes per params, by step (only the last few steps are kept). */
const cache = new WeakMap<WorldWeatherParams, Map<number, WorldWeatherStormStrike[]>>();

/** The strikes thrown during one weather step (empty for a step before tick 0's warm-up start). */
export function worldWeatherStorm_strikes(p: WorldWeatherParams, grid: HexGrid, step: number): WorldWeatherStormStrike[] {
  let byStep = cache.get(p);
  if (!byStep) cache.set(p, (byStep = new Map()));
  const known = byStep.get(step);
  if (known) return known;
  const s = p.settings;
  const strikes: WorldWeatherStormStrike[] = [];
  if (s.strikePercent > 0) {
    const worldWeatherStorm_roll = (min: number, max: number, thing: number) => gameRandom_range(min, max, p.seed ^ (p.body * 7919), step, thing, gameRandom_PURPOSE.weather);
    for (const cloud of worldWeatherClouds_at(p, step * s.stepTicks).now) {
      if (!worldWeatherClouds_storm(p, cloud) || (!s.blizzardLightning && worldWeatherClouds_snow(p, cloud, step))) continue;
      const base = 1_000_000 + cloud.id * 64;
      if (worldWeatherStorm_roll(0, 99, base) >= s.strikePercent) continue;
      const ends = worldWeatherStorm_roll(s.strikeEnds[0], s.strikeEnds[1], base + 1);
      // Ends land within reach of the cloud's foot: reach in shell units (× P), from the cloud's size.
      const reach = Math.floor((((cloud.size * s.strikeSpreadPercent) / 100) * P) / Math.max(1, p.radius));
      const cells: number[] = [];
      for (let k = 0; cells.length < ends && k < ends * 4; k++) {
        const point = [0, 1, 2].map((axis) => cloud.at[axis] + Math.trunc((worldWeatherStorm_roll(-1024, 1024, base + 8 + k * 3 + axis) * reach) / 1024)) as WorldWeatherVec;
        const cell = hexGrid_nearestCell(grid, point[0], point[1], point[2]);
        if (!cells.includes(cell)) cells.push(cell);
      }
      strikes.push({ id: step * 1024 + (cloud.id % 1024), cloud: cloud.id, tick: step * s.stepTicks + worldWeatherStorm_roll(0, s.stepTicks - 1, base + 2), puff: worldWeatherStorm_roll(0, 999, base + 3), cells });
    }
  }
  byStep.set(step, strikes);
  for (const k of byStep.keys()) if (k < step - 4 || k > step + 4) byStep.delete(k);
  return strikes;
}

/** The strikes whose tick falls in [fromTick, toTick] (the steps holding them). */
export function worldWeatherStorm_between(p: WorldWeatherParams, grid: HexGrid, fromTick: number, toTick: number): WorldWeatherStormStrike[] {
  const out: WorldWeatherStormStrike[] = [];
  const st = p.settings.stepTicks;
  for (let step = Math.floor(fromTick / st); step <= Math.floor(toTick / st); step++) {
    for (const strike of worldWeatherStorm_strikes(p, grid, step)) if (strike.tick >= fromTick && strike.tick <= toTick) out.push(strike);
  }
  return out;
}
