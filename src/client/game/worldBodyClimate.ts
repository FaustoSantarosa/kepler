// @file The temperature right now (notes WORLD.md §12): a cell's middle temperature plus its day/night swing (by how high
// the sun stands over it) and its season swing (by latitude; a planet's from where the sun stands over its tilted axis,
// once per year; a moon's once per orbit round its planet). A cave follows its surface cell over the center, by the
// share the rock lets in. Integers only.
import type { WorldBodyConfig, WorldBodyValues } from './worldBody';
import { worldBody_CONFIG } from './worldBody';
import { worldBodyFit_caveSwing, worldBodyFit_cells } from './worldBodyFit';
import { gameTrig_ONE, gameTrig_angleAtFine, gameTrig_sinFine } from './gameTrig';
import type { WorldSystem } from './worldSystem';
import { worldSystem_position, worldSystem_spin } from './worldSystem';
import { worldSystemFrame_toBody } from './worldSystemFrame';
import { worldWeather_season } from './worldWeather';

const ONE = gameTrig_ONE;

/** Where the sun stands in the body's frame (unit vector × ONE) and the season (−ONE … ONE: + is the north's summer). */
export interface WorldBodyClimateSky {
  sun: [number, number, number];
  season: number;
}

let skyCache: { system: WorldSystem | null; index: number; tick: number; sky: WorldBodyClimateSky } = { system: null, index: -1, tick: -1, sky: { sun: [0, ONE, 0], season: 0 } };

/** The sky that sets the temperature on a body at a tick (cached for the last body and tick). */
export function worldBodyClimate_sky(system: WorldSystem, index: number, tick: number): WorldBodyClimateSky {
  if (skyCache.system === system && skyCache.index === index && skyCache.tick === tick) return skyCache.sky;
  const body = system.bodies[index];
  const here = worldSystem_position(system, index, tick);
  const length = Math.max(1, Math.floor(Math.sqrt(here[0] * here[0] + here[1] * here[1] + here[2] * here[2])));
  const toCenter: [number, number, number] = [Math.trunc((-here[0] * ONE) / length), Math.trunc((-here[1] * ONE) / length), Math.trunc((-here[2] * ONE) / length)];
  const sun = worldSystemFrame_toBody(body, worldSystem_spin(system, index, tick), toCenter);
  const season = body.kind === 'moon' ? gameTrig_sinFine(gameTrig_angleAtFine(tick, Math.max(1, body.orbitTicks), body.orbitPhase)) : worldWeather_season(system, index, tick);
  const sky = { sun, season };
  skyCache = { system, index, tick, sky };
  return sky;
}

/** How far a surface cell is from its middle temperature right now (° C, within ± its swing). */
export function worldBodyClimate_delta(values: WorldBodyValues, size: number, cell: number, sky: WorldBodyClimateSky): number {
  const cells = worldBodyFit_cells(size);
  if (cell < 0 || cell >= cells.grid.cellCount) return 0;
  const y = cells.y[cell];
  const height = worldBodyClimate_height(size, cell, sky);
  const day = Math.trunc((values.swingDay * Math.max(-ONE, Math.min(ONE, height))) / ONE);
  const season = Math.trunc((values.swingSeason * y * sky.season) / (1000 * ONE));
  return day + season;
}

/** How high the sun stands over a surface cell (+ up, − night; its frame's ONE = straight above). */
export function worldBodyClimate_height(size: number, cell: number, sky: WorldBodyClimateSky): number {
  const { grid, x, y, z } = worldBodyFit_cells(size);
  return cell < 0 || cell >= grid.cellCount ? 0 : Math.trunc((x[cell] * sky.sun[0] + y[cell] * sky.sun[1] + z[cell] * sky.sun[2]) / 1000);
}

/** The same for every surface cell at once: the season's part, and with the day's. */
export function worldBodyClimate_deltas(values: WorldBodyValues, size: number, sky: WorldBodyClimateSky, season: Int16Array, all: Int16Array): void {
  const { x, y, z } = worldBodyFit_cells(size);
  const [sunX, sunY, sunZ] = sky.sun;
  const { swingDay } = values;
  const tilt = values.swingSeason * sky.season;
  for (let c = 0; c < all.length; c++) {
    const height = Math.trunc((x[c] * sunX + y[c] * sunY + z[c] * sunZ) / 1000);
    season[c] = Math.trunc((tilt * y[c]) / (1000 * ONE));
    all[c] = season[c] + Math.trunc((swingDay * Math.max(-ONE, Math.min(ONE, height))) / ONE);
  }
}

/** A non-lava cave's distance from its middle temperature right now: the rock's share of its center cell's. */
export function worldBodyClimate_caveDelta(values: WorldBodyValues, size: number, center: number, sky: WorldBodyClimateSky, settings: WorldBodyConfig = worldBody_CONFIG): number {
  return worldBodyFit_caveSwing(worldBodyClimate_delta(values, size, center, sky), settings);
}
