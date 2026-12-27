// @file The HUD map's view: the body round the player, as far as the map's circle shows (gameViewMapEven: where each cell
// goes), each cell's state (hole, sea, open ground, cloud, rain or snow, storm or blizzard), who stands where, and the way
// to the north pole. Every cell is there once, so a crew member, robot or ship has one mark: on its cell, or on the ring.
import type { GameState, GameStateThing } from './gameState';
import { gameState_SLOT } from './gameState';
import { hexGrid_SCALE } from './hexGrid';
import type { GameAlarmKind } from './gameAlarm';
import { gameAlarm_of } from './gameAlarm';
import { gameCave_LAYER } from './gameCave';
import { gameCrew_color, gameCrew_is } from './gameCrew';
import { gameIce_frozen } from './gameIce';
import { gameLiquid_at } from './gameLiquid';
import { gameMove_FINE } from './gameMove';
import { gameShip_find } from './gameShip';
import type { GameViewMapEvenCell } from './gameViewMapEven';
import { gameViewMapEven_angle, gameViewMapEven_eye, gameViewMapEven_lay, gameViewMapEven_toCell } from './gameViewMapEven';
import { gameWeather_params } from './gameWeather';
import { thingTypes_get } from './thingTypes';
import { worldCave_KIND } from './worldCave';
import { worldWeatherClouds_view } from './worldWeatherClouds';

export type GameViewMapKind = 'hole' | 'sea' | 'clear' | 'cloud' | 'rain' | 'storm';

export interface GameViewMapCell extends GameViewMapEvenCell {
  kind: GameViewMapKind;
  /** A crew member's color, 'ship', or ''. */
  mark: string;
  /** The worst of those standing here (gameAlarm); '' under the ship's mark. */
  alarm: GameAlarmKind;
}

export interface GameViewMap {
  cells: GameViewMapCell[];
  turn: number;
  north: number | null;
  pole: boolean;
  offMap: { angle: number; color: string; alarm: GameAlarmKind }[];
  broken: boolean;
  me: string;
  meAlarm: GameAlarmKind;
}

export interface GameViewMapOptions {
  /** Below this felt gravity (g) the north arrow cannot tell. */
  minGravity: number;
  /** Within this many degrees of a pole the arrow turns wildly. */
  poleDegrees: number;
  /** GPS broken or no battery. */
  broken: boolean;
  /** Steps from the player the map's circle shows. */
  reach: number;
}

/** The map for an astronaut (the ship's cell when aboard), at a tick. */
export function gameViewMap_of(state: GameState, thingId: number, tick: number, options: GameViewMapOptions): GameViewMap | null {
  const me = state.things.get(thingId);
  if (!me) return null;
  const grid = state.grid;
  const ship = gameShip_find(state);
  const gameViewMap_where = (t: GameStateThing): number => (t.holder !== 0 && ship && t.holder === ship.id ? ship.cell : t.cell);
  const center = gameViewMap_where(me);
  const laid = gameViewMapEven_lay(grid, center, options.reach);
  const eye = gameViewMapEven_eye(grid, center);
  const marks = new Map<number, string>();
  const alarms = new Map<number, GameAlarmKind>();
  const outside: { cell: number; color: string; alarm: GameAlarmKind }[] = [];
  const facing = (me.facing + (state.suits.get(me.id)?.view ?? 0) / gameMove_FINE) * (Math.PI / 12);
  const turn = Math.PI / 2 - facing;
  const placed = new Set(laid.map((u) => u.cell));
  for (const t of state.things.values()) {
    if (t.id === me.id || t.body !== state.here || t.health <= 0) continue;
    const isShip = ship && t.id === ship.id;
    if (!isShip && !(gameCrew_is(t) || thingTypes_get(t.type).key === 'robot')) continue;
    if (!isShip && t.holder !== 0 && t.slot !== gameState_SLOT.aboard) continue;
    const cell = gameViewMap_where(t);
    const mark = isShip ? 'ship' : gameCrew_color(state, t.id);
    if (!mark) continue;
    if (placed.has(cell)) {
      const alarm = isShip ? '' : gameAlarm_of(state, t);
      if (alarm && alarms.get(cell) !== 'hurt') alarms.set(cell, alarm);
      if (!marks.has(cell) || mark === 'ship' || (alarm && marks.get(cell) !== 'ship')) marks.set(cell, mark);
    } else outside.push({ cell, color: mark, alarm: isShip ? '' : gameAlarm_of(state, t) });
  }
  const kinds = gameViewMap_kinds(state, [...placed, ...outside.map((o) => o.cell)], tick);
  const offMap = outside.filter((o) => kinds.get(o.cell) !== 'storm').map((o) => ({ angle: gameViewMap_onScreen(gameViewMapEven_angle(eye, gameViewMapEven_toCell(grid, o.cell)), turn), color: o.color, alarm: o.alarm }));
  const g = state.planet.gravity / Math.max(1, state.planet.gravityEvery);
  const y = grid.positions[center * 3 + 1] / hexGrid_SCALE;
  const pole = Math.acos(Math.min(1, Math.abs(y))) < (options.poleDegrees * Math.PI) / 180;
  return {
    cells: laid.map((u) => ({ cell: u.cell, x: u.x, y: u.y, turn: u.turn, sides: u.sides, kind: kinds.get(u.cell) ?? 'clear', mark: marks.get(u.cell) ?? '', alarm: marks.get(u.cell) === 'ship' ? '' : (alarms.get(u.cell) ?? '') })),
    turn,
    north: g < options.minGravity ? null : gameViewMap_onScreen(gameViewMapEven_angle(eye, [0, 1, 0]), turn),
    pole,
    offMap: options.broken ? [] : offMap,
    broken: options.broken,
    me: gameCrew_color(state, me.id) || '#ffffff',
    meAlarm: gameAlarm_of(state, me),
  };
}

/** Hole, sea, then the weather over each cell (the strongest cloud covering it). */
function gameViewMap_kinds(state: GameState, cells: number[], tick: number): Map<number, GameViewMapKind> {
  const grid = state.grid;
  const p = grid.positions;
  const kinds = new Map<number, GameViewMapKind>();
  const rank: Record<GameViewMapKind, number> = { hole: 0, sea: 0, clear: 0, cloud: 1, rain: 2, storm: 3 };
  for (const cell of cells) {
    const hole = state.cave && state.cave.kind[cell] === worldCave_KIND.hole;
    kinds.set(cell, hole ? 'hole' : gameLiquid_at(state, gameCave_LAYER + 1, cell) && !gameIce_frozen(state, cell) ? 'sea' : 'clear');
  }
  if (state.planet.air === 'none') return kinds;
  const radius = Math.max(1, grid.subdivision / 2);
  const clouds = worldWeatherClouds_view(gameWeather_params(state), tick).clouds;
  for (const cloud of clouds) {
    const kind: GameViewMapKind = cloud.storm ? 'storm' : cloud.raining ? 'rain' : 'cloud';
    const [x, y, z] = cloud.from;
    const length = Math.hypot(x, y, z) || 1;
    const reach = Math.cos(Math.min(Math.PI / 2, (cloud.size * Math.max(0.2, cloud.growFrom)) / radius));
    for (const cell of cells) {
      const d = (p[cell * 3] * x + p[cell * 3 + 1] * y + p[cell * 3 + 2] * z) / hexGrid_SCALE / length;
      if (d < reach) continue;
      const now = kinds.get(cell) as GameViewMapKind;
      if (now === 'hole' || now === 'sea' ? kind === 'storm' : rank[kind] > rank[now]) kinds.set(cell, kind);
    }
  }
  return kinds;
}

/** A direction on the map (counter-clockwise from the player's neighbor 0) on the screen: 0 = up, clockwise; the map is turned by `turn`. */
function gameViewMap_onScreen(angle: number, turn: number): number {
  return Math.PI / 2 - angle - turn;
}
