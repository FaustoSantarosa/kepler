// @file Insect swarms (LIFE.md §13, level 0 free): 0–3 kinds per planet, drifting where the ground suits them. Never stored: a function of seed, planet and tick.
//
// Drawing only: nobody can hit or eat them. Each swarm drifts from cell to cell around its home; everyone computes the
// same centers (integers), the renderer makes them dance.
import { config_Z_UNIT_SIZE } from '../../shared/config';
import { gameRandom_PURPOSE, gameRandom_below, gameRandom_range } from './gameRandom';
import type { GameState } from './gameState';
import { gameWorld_underSea } from './gameWorld';
import { hexGrid_SCALE, hexGrid_ring } from './hexGrid';
import { worldBodyGame_of } from './worldBodyGame';

export const gameSwarms_HOURS = ['day', 'night', 'always'] as const;

export interface GameSwarmsKind {
  count: number;
  spread: number;
  size: number;
  hue: number;
  faces: number;
  hours: (typeof gameSwarms_HOURS)[number];
  /** The cells its swarms live around. */
  homes: number[];
}

const TUNING = {
  mostKinds: 3,
  /** Swarms per kind on a 4002-cell planet. */
  swarms: [10, 24],
  /** Rings around home it drifts within, and ticks per leg. */
  roam: 4,
  legTicks: 200,
  /** Mean temperatures (°C) a home may have, whatever the hour. */
  temperature: [-5, 45],
  /** Height above the ground (z units). */
  height: [8, 22],
} as const;

const made = new Map<string, GameSwarmsKind[]>();

/** The entered planet's kinds (none without air), made once per seed and planet. */
export function gameSwarms_kinds(state: GameState): GameSwarmsKind[] {
  const key = `${state.header.seed}/${state.planet.bodyIndex}`;
  const known = made.get(key);
  if (known) return known;
  const kinds: GameSwarmsKind[] = [];
  const { seed } = state.header;
  const body = state.planet.bodyIndex;
  const P = gameRandom_PURPOSE.swarm;
  const map = worldBodyGame_of(state.system, body)?.map;
  const count = state.planet.air === 'none' || !map ? 0 : gameRandom_below(TUNING.mostKinds + 1, seed, 0, body, P);
  for (let k = 0; map && k < count; k++) {
    const id = body * 10 + k;
    const gameSwarms_roll = (salt: number, min: number, max: number): number => gameRandom_range(min, max, seed, salt, id, P);
    const homes: number[] = [];
    const wanted = Math.max(2, Math.floor((gameSwarms_roll(1, TUNING.swarms[0], TUNING.swarms[1]) * state.grid.cellCount) / 4002));
    for (let i = 0; i < wanted * 4 && homes.length < wanted; i++) {
      const cell = gameRandom_below(state.grid.cellCount, seed, 100 + i, id, P);
      const t = map.temperature[cell];
      if (t >= TUNING.temperature[0] && t <= TUNING.temperature[1] && !gameWorld_underSea(state, cell)) homes.push(cell);
    }
    kinds.push({
      count: gameSwarms_roll(2, 14, 45), spread: gameSwarms_roll(3, 40, 110) / 100, size: gameSwarms_roll(4, 20, 45) / 1000,
      hue: gameSwarms_roll(5, 0, 359), faces: gameSwarms_roll(6, 1, 4), hours: gameSwarms_HOURS[gameSwarms_roll(7, 0, 2)], homes,
    });
  }
  if (made.size > 20) made.clear();
  made.set(key, kinds);
  return kinds;
}

/** Every swarm's middle at a tick (world units, the planet's frame), with its kind. */
export function gameSwarms_at(state: GameState, tick: number): { kind: GameSwarmsKind; center: [number, number, number] }[] {
  const list: { kind: GameSwarmsKind; center: [number, number, number] }[] = [];
  gameSwarms_kinds(state).forEach((kind, k) => {
    kind.homes.forEach((home, i) => {
      const id = (state.planet.bodyIndex * 10 + k) * 100 + i;
      const time = tick + id * 37; // they do not all turn at once
      const leg = Math.floor(time / TUNING.legTicks);
      const t = (time % TUNING.legTicks) / TUNING.legTicks;
      const from = gameSwarms_point(state, home, leg, id);
      const to = gameSwarms_point(state, home, leg + 1, id);
      const ease = t * t * (3 - 2 * t);
      list.push({ kind, center: [0, 1, 2].map((a) => from[a] + (to[a] - from[a]) * ease) as [number, number, number] });
    });
  });
  return list;
}

/** Where a leg starts: a spot over a cell near home. */
function gameSwarms_point(state: GameState, home: number, leg: number, id: number): [number, number, number] {
  const near = hexGrid_ring(state.grid, home, TUNING.roam);
  const cell = near[gameRandom_below(near.length, state.header.seed, leg, id, gameRandom_PURPOSE.swarm)];
  const height = gameRandom_range(TUNING.height[0], TUNING.height[1], state.header.seed, leg, id + 1, gameRandom_PURPOSE.swarm);
  const ground = Math.max(state.ground[cell], state.planet.hasSea ? state.planet.seaLevel : 0);
  const r = (state.grid.subdivision / 2 + (ground + height) * config_Z_UNIT_SIZE) / hexGrid_SCALE;
  const p = state.grid.positions;
  return [p[cell * 3] * r, p[cell * 3 + 1] * r, p[cell * 3 + 2] * r];
}
