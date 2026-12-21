// @file Tides (notes WORLD.md §7.10): every liquid of a body (seas, cave seas, core lava) reacts to every body that
// pulls it: the moons orbiting a planet, and a moon's own planet. Integers only.
//
// Each puller adds two bulges, one under it and one opposite: height × (3cos²θ − 1) / 2, θ the angle between the cell
// and the puller seen from the body's center. The height is the puller's gravity-magnetism (worldBody) over the cube
// of its distance, mapped into tideZ and scaled by the one global knob; each liquid answers by its own response %.
// A locked moon over a locked planet hangs still, so its bulges stand still. Rules use worldTide_seaLevel (the liquid
// at a cell now); placement at build time uses worldTide_lowest (always wet) or worldTide_highest (ever wet).
import type { GameState } from './gameState';
import { gameState_skyTick } from './gameState';
import { gameTrig_ONE } from './gameTrig';
import type { WorldBodyLiquid } from './worldBody';
import { worldBody_CONFIG, worldBody_values } from './worldBody';
import type { WorldSystem } from './worldSystem';
import { worldSystem_CONFIG, worldSystem_position, worldSystem_spin } from './worldSystem';
import { worldSystemFrame_toBody } from './worldSystemFrame';

/** Liquids that answer the tide (the core's lava too). */
export type WorldTideLiquid = WorldBodyLiquid | 'lava';

export interface WorldTidePull {
  /** Unit direction × gameTrig_ONE from the body's center to the puller, in the body's own frame. */
  dir: [number, number, number];
  /** Bulge height (z units) for a liquid answering 100 %. */
  height: number;
}

/** Most pullers the shader takes (renderLiquidSphere); further ones are left out of the drawing and the rules alike. */
export const worldTide_MAX_PULLS = 4;

let heightsCache: { system: WorldSystem | null; body: number; pulls: { from: number; height: number }[] } = { system: null, body: -1, pulls: [] };
let nowCache: { system: WorldSystem | null; body: number; tick: number; now: WorldTidePull[] } = { system: null, body: -1, tick: 0, now: [] };

/** Who pulls a body's liquids and how hard (z units at 100 %), strongest first; fixed for a run. */
export function worldTide_pullers(system: WorldSystem, index: number): { from: number; height: number }[] {
  if (heightsCache.system === system && heightsCache.body === index) return heightsCache.pulls;
  const body = system.bodies[index];
  const pulls: { from: number; height: number }[] = [];
  if (body && body.kind !== 'star') {
    for (const other of system.bodies) if (other.kind === 'moon' && other.parent === index) pulls.push({ from: other.index, height: worldTide_pullHeight(system, other.index, other.orbitRadius) });
    if (body.kind === 'moon') pulls.push({ from: body.parent, height: worldTide_pullHeight(system, body.parent, body.orbitRadius) });
  }
  pulls.sort((a, b) => b.height - a.height);
  pulls.length = Math.min(pulls.length, worldTide_MAX_PULLS);
  heightsCache = { system, body: index, pulls };
  return pulls;
}

/** A puller's bulge height (z units): gravity-magnetism over distance³, against a reference moon at the first moon orbit. */
function worldTide_pullHeight(system: WorldSystem, from: number, distance: number): number {
  const M = worldSystem_CONFIG.moons;
  const [low, high] = M.tideZ ?? [8, 32];
  const g = worldBody_values(system, from)?.gravityMagnetism ?? 0;
  const pull = Math.floor((high * g * M.firstOrbit ** 3) / (worldBody_CONFIG.tides.referenceGravity * Math.max(1, distance) ** 3));
  const scale = worldSystem_CONFIG.tides?.scalePercent ?? 100;
  return Math.floor((Math.max(low, Math.min(high, pull)) * scale) / 100);
}

/** All bulges together at their highest (z units, 100 % response): how far a liquid can ever rise. */
export function worldTide_height(system: WorldSystem, index: number): number {
  return worldTide_pullers(system, index).reduce((sum, p) => sum + p.height, 0);
}

/** How strongly a liquid answers the tide (%). */
export function worldTide_response(liquid: WorldTideLiquid): number {
  return worldBody_CONFIG.tides[liquid] ?? 100;
}

/** The liquid of the entered planet's sea (the body generator's ocean, or a lava world's core lava; water when none). */
export function worldTide_seaLiquid(state: GameState): WorldTideLiquid {
  return (state.planet.liquid || 'water') as WorldTideLiquid;
}

/** Where each puller stands over the body and how high its bulges are, at a sky tick (empty: still liquids). */
export function worldTide_at(system: WorldSystem, index: number, tick: number): WorldTidePull[] {
  if (nowCache.system === system && nowCache.body === index && nowCache.tick === tick) return nowCache.now;
  const here = worldSystem_position(system, index, tick);
  const spin = worldSystem_spin(system, index, tick);
  const now = worldTide_pullers(system, index).map(({ from, height }) => {
    const there = worldSystem_position(system, from, tick);
    const rel = [there[0] - here[0], there[1] - here[1], there[2] - here[2]];
    const length = Math.max(1, Math.floor(Math.sqrt(rel[0] * rel[0] + rel[1] * rel[1] + rel[2] * rel[2])));
    const unit: [number, number, number] = [Math.trunc((rel[0] * gameTrig_ONE) / length), Math.trunc((rel[1] * gameTrig_ONE) / length), Math.trunc((rel[2] * gameTrig_ONE) / length)];
    return { dir: worldSystemFrame_toBody(system.bodies[index], spin, unit), height };
  });
  nowCache = { system, body: index, tick, now };
  return now;
}

/** The tide's own share at a cell now (z units, + high, − low) for a liquid (default: the sea's). */
export function worldTide_offset(state: GameState, cell: number, liquid: WorldTideLiquid = worldTide_seaLiquid(state)): number {
  const pulls = worldTide_at(state.system, state.planet.bodyIndex, gameState_skyTick(state));
  if (pulls.length === 0) return 0;
  // Cell positions are unit vectors × 65536 (hexGrid_SCALE): / 4 gives × gameTrig_ONE.
  const p = state.grid.positions;
  const ONE = gameTrig_ONE;
  let sum = 0;
  for (const pull of pulls) {
    const dot = Math.trunc(((p[cell * 3] >> 2) * pull.dir[0] + (p[cell * 3 + 1] >> 2) * pull.dir[1] + (p[cell * 3 + 2] >> 2) * pull.dir[2]) / ONE);
    const shape = Math.trunc((Math.trunc((3 * dot * dot) / ONE) - ONE) / 2); // (3cos²θ − 1) / 2 × ONE
    sum += Math.trunc((pull.height * shape) / ONE);
  }
  return Math.trunc((sum * worldTide_response(liquid)) / 100);
}

/** The sea's surface over a cell now (z units). Meaningless without a sea (state.planet.hasSea). */
export function worldTide_seaLevel(state: GameState, cell: number): number {
  return state.planet.seaLevel + worldTide_offset(state, cell);
}

/** Lowest the sea ever gets (every bulge at its low): below it a cell is always under the sea. */
export function worldTide_lowest(state: GameState): number {
  return state.planet.seaLevel - ((worldTide_height(state.system, state.planet.bodyIndex) * worldTide_response(worldTide_seaLiquid(state))) / 200 | 0);
}

/** Highest the sea ever gets (every bulge at its high): below it a cell is under the sea at least sometimes. */
export function worldTide_highest(state: GameState): number {
  return state.planet.seaLevel + ((worldTide_height(state.system, state.planet.bodyIndex) * worldTide_response(worldTide_seaLiquid(state))) / 100 | 0);
}
