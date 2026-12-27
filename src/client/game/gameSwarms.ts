// @file Insect swarms (LIFE.md §13, level 0 free): at most one kind per planet, drifting where the ground suits them. Never stored: a function of seed, planet and tick.
//
// Drawing only: nobody can hit or eat them. Each swarm drifts from cell to cell around its home; everyone computes the
// same centers, the renderer makes them dance. One kind = one instanced model, one instance per swarm (decision 0057).
// A leg's ends are worked out once per leg, the centers once per tick: asking every frame costs nothing.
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
  /** One planet with air in this many has no insects. */
  noneIn: 4,
  /** Swarms on a 4002-cell planet. */
  swarms: [10, 24],
  /** Rings around home it drifts within, and ticks per leg. */
  roam: 4,
  legTicks: 200,
  /** Mean temperatures (°C) a home may have, whatever the hour. */
  temperature: [-5, 45],
  /** Height above the ground (z units). */
  height: [8, 22],
} as const;

const made = new Map<string, GameSwarmsKind | null>();

/** The entered planet's insects (null: none, always so without air), made once per seed and planet. */
export function gameSwarms_kind(state: GameState): GameSwarmsKind | null {
  const key = `${state.header.seed}/${state.planet.bodyIndex}`;
  const known = made.get(key);
  if (known !== undefined) return known;
  const kind = gameSwarms_make(state);
  if (made.size > 20) made.clear();
  made.set(key, kind);
  return kind;
}

function gameSwarms_make(state: GameState): GameSwarmsKind | null {
  const { seed } = state.header;
  const body = state.planet.bodyIndex;
  const P = gameRandom_PURPOSE.swarm;
  const map = worldBodyGame_of(state.system, body)?.map;
  if (!map || state.planet.air === 'none' || gameRandom_below(TUNING.noneIn, seed, 0, body, P) === 0) return null;
  const id = body * 10;
  const gameSwarms_roll = (salt: number, min: number, max: number): number => gameRandom_range(min, max, seed, salt, id, P);
  const homes: number[] = [];
  const wanted = Math.max(2, Math.floor((gameSwarms_roll(1, TUNING.swarms[0], TUNING.swarms[1]) * state.grid.cellCount) / 4002));
  for (let i = 0; i < wanted * 4 && homes.length < wanted; i++) {
    const cell = gameRandom_below(state.grid.cellCount, seed, 100 + i, id, P);
    const t = map.temperature[cell];
    if (t >= TUNING.temperature[0] && t <= TUNING.temperature[1] && !gameWorld_underSea(state, cell)) homes.push(cell);
  }
  return {
    count: gameSwarms_roll(2, 14, 45), spread: gameSwarms_roll(3, 40, 110) / 100, size: gameSwarms_roll(4, 20, 45) / 1000,
    hue: gameSwarms_roll(5, 0, 359), faces: gameSwarms_roll(6, 1, 4), hours: gameSwarms_HOURS[gameSwarms_roll(7, 0, 2)], homes,
  };
}

export interface GameSwarmsNow {
  kind: GameSwarmsKind;
  /** The tick the centers are for: unchanged = same centers. */
  tick: number;
  /** x, y, z of every swarm's middle (world units, the planet's frame). Rewritten in place each tick. */
  centers: Float32Array;
}

/** The last planet asked for: its swarms now, and each one's current leg with both ends. */
let drift: { now: GameSwarmsNow; legs: Int32Array; from: Float64Array; to: Float64Array } | null = null;

/** Every swarm's middle at a tick (null: no insects here). The same object until the planet changes. */
export function gameSwarms_at(state: GameState, tick: number): GameSwarmsNow | null {
  const kind = gameSwarms_kind(state);
  if (!kind || kind.homes.length === 0) return null;
  if (drift?.now.kind !== kind) {
    const size = kind.homes.length * 3;
    drift = {
      now: { kind, tick: -1, centers: new Float32Array(size) },
      legs: new Int32Array(kind.homes.length).fill(-1), from: new Float64Array(size), to: new Float64Array(size),
    };
  }
  const { now, legs, from, to } = drift;
  if (now.tick === tick) return now;
  now.tick = tick;
  for (let i = 0; i < kind.homes.length; i++) {
    const id = state.planet.bodyIndex * 1000 + i;
    const time = tick + id * 37; // they do not all turn at once
    const leg = Math.floor(time / TUNING.legTicks);
    if (legs[i] !== leg) {
      legs[i] = leg;
      from.set(gameSwarms_point(state, kind.homes[i], leg, id), i * 3);
      to.set(gameSwarms_point(state, kind.homes[i], leg + 1, id), i * 3);
    }
    const t = (time % TUNING.legTicks) / TUNING.legTicks;
    const ease = t * t * (3 - 2 * t);
    for (let a = i * 3; a < i * 3 + 3; a++) now.centers[a] = from[a] + (to[a] - from[a]) * ease;
  }
  return now;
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
