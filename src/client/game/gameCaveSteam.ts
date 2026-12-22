// @file Which cave holes steam: those whose cave's ambient (an air or a liquid) is not the one outside, over the hole. For drawing only (renderCaveSteam); fixed for a planet, from the seed.
import { gameCave_drySurface } from './gameCave';
import type { GameState } from './gameState';
import type { WorldBodyGameAmbient } from './worldBodyGame';
import { worldBodyGame_liquidAmbient, worldBodyGame_of } from './worldBodyGame';
import { worldBodyMap_SURFACE } from './worldBodyMap';
import { worldCave_KIND } from './worldCave';

/** One steaming hole into one cave. */
export interface GameCaveSteamVent {
  /** What the steam is made of: the cave's ambient. */
  ambient: WorldBodyGameAmbient;
  /** The hole's cells and, for each, where the steam starts (z units): the roof's bottom, or the liquid filling the cave. */
  cells: number[];
  levels: number[];
}

/** The steaming holes of the entered planet (none without caves, or where every cave has the outside's ambient). */
export function gameCaveSteam_vents(state: GameState): GameCaveSteamVent[] {
  const cave = state.cave;
  const game = worldBodyGame_of(state.system, state.planet.bodyIndex);
  if (!cave || !game) return [];
  const vents: GameCaveSteamVent[] = [];
  const seen = new Set<number>();
  for (let first = 0; first < cave.kind.length; first++) {
    if (seen.has(first) || cave.kind[first] !== worldCave_KIND.hole) continue;
    const cells = gameCaveSteam_hole(state, first);
    for (const cell of cells) seen.add(cell);
    const pocket = cave.pocket[first];
    const ambient = state.planet.caveZones[pocket]?.ambient ?? 'none';
    // A cave with no ambient has nothing to give off.
    if (ambient === 'none' || ambient === gameCaveSteam_outside(state, cells)) continue;
    const flooded = game.map.caves[game.map.pockets[pocket].system].underwater && state.planet.hasSea;
    vents.push({ ambient, cells, levels: cells.map((cell) => (flooded ? Math.max(cave.ceiling[cell], state.planet.seaLevel) : cave.ceiling[cell])) });
  }
  return vents;
}

/** The whole hole a cell belongs to: touching hole cells that open into the same cave. */
function gameCaveSteam_hole(state: GameState, first: number): number[] {
  const { cave, grid } = state;
  const cells = [first];
  for (const cell of cells) {
    for (let k = 0; k < grid.neighborCount[cell]; k++) {
      const next = grid.neighbors[cell * 6 + k];
      if (cave && cave.kind[next] === worldCave_KIND.hole && cave.pocket[next] === cave.pocket[first] && !cells.includes(next)) cells.push(next);
    }
  }
  return cells;
}

/** The ambient over a hole: the sea's liquid where the sea reaches any of it, else the planet's air. */
function gameCaveSteam_outside(state: GameState, cells: readonly number[]): WorldBodyGameAmbient {
  const game = worldBodyGame_of(state.system, state.planet.bodyIndex);
  const wet = cells.some((cell) => game?.map.surface[cell] === worldBodyMap_SURFACE.sea && !gameCave_drySurface(state, cell));
  return wet && game?.liquid ? worldBodyGame_liquidAmbient(game.liquid) : (state.planet.air as WorldBodyGameAmbient);
}
