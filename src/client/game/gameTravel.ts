// @file Changing planet: parks the old planet's things, rebuilds the grid and ground of the new one, fills it the first time.
//
// Only one planet is simulated at a time (the crew travels together). Things left on a planet keep body = index + 1
// (parked): they wait, unchanged, until the crew lands there again. The ship and everything aboard come along.
import type { GameState, GameStateThing } from './gameState';
import { gameState_groundAt, gameState_moveTo, gameState_reindex } from './gameState';
import { gameCrash_scarcity } from './gameCrash';
import { gameSetup_base } from './gameSetup';
import { gameTrig_ONE, gameTrig_cos, gameTrig_sin } from './gameTrig';
import { gameWorld_populate } from './gameWorld';
import { hexGrid_nearestCell, hexGrid_ring } from './hexGrid';
import { lifePlace_populate } from './lifePlace';
import { worldSystem_spin } from './worldSystem';

/** Unit direction × ONE of a cell of the current planet, in the system frame at a tick (spin applied). */
export function gameTravel_bodyPoint(state: GameState, body: number, cell: number, tick: number): [number, number, number] {
  const p = state.grid.positions;
  const lx = Math.trunc(p[cell * 3] / 4);
  const ly = Math.trunc(p[cell * 3 + 1] / 4);
  const lz = Math.trunc(p[cell * 3 + 2] / 4);
  const spin = worldSystem_spin(state.system, body, tick);
  const cos = gameTrig_cos(spin);
  const sin = gameTrig_sin(spin);
  return [Math.trunc((lx * cos - lz * sin) / gameTrig_ONE), ly, Math.trunc((lz * cos + lx * sin) / gameTrig_ONE)];
}

/** The ship touches a body at `rel` (z units from its center, system frame): switch planet if needed, then set it down. */
export function gameTravel_land(state: GameState, ship: GameStateThing, body: number, rel: [number, number, number]): void {
  const current = state.header.planetBody ? state.header.planetBody - 1 : state.system.landing;
  if (body !== current) gameTravel_switch(state, ship, body);
  const spin = worldSystem_spin(state.system, body, state.header.tick);
  const cos = gameTrig_cos(spin);
  const sin = gameTrig_sin(spin);
  const lx = Math.trunc((rel[0] * cos + rel[2] * sin) / gameTrig_ONE);
  const lz = Math.trunc((rel[2] * cos - rel[0] * sin) / gameTrig_ONE);
  let cell = hexGrid_nearestCell(state.grid, lx, rel[1], lz);
  const dry = hexGrid_ring(state.grid, cell, 4).find((c) => !(state.planet.hasSea && state.ground[c] < state.planet.seaLevel));
  if (dry !== undefined) cell = dry; // ships float badly: prefer the nearest dry cell
  gameState_moveTo(state, ship, cell);
  ship.z = gameState_groundAt(state, 1, cell, ship.id);
  for (const thing of gameTravel_aboard(state, ship)) {
    thing.cell = cell;
    thing.z = ship.z;
  }
}

/** Everything held by the ship, at any depth (astronauts aboard and what they carry). */
function gameTravel_aboard(state: GameState, ship: GameStateThing): GameStateThing[] {
  const ids = new Set<number>([ship.id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const thing of state.things.values()) {
      if (thing.holder !== 0 && ids.has(thing.holder) && !ids.has(thing.id)) {
        ids.add(thing.id);
        grew = true;
      }
    }
  }
  ids.delete(ship.id);
  return [...ids].map((id) => state.things.get(id)).filter((t): t is GameStateThing => !!t);
}

function gameTravel_switch(state: GameState, ship: GameStateThing, body: number): void {
  const old = state.header.planetBody ? state.header.planetBody - 1 : state.system.landing;
  const coming = new Set([ship.id, ...gameTravel_aboard(state, ship).map((t) => t.id)]);
  for (const thing of state.things.values()) {
    if (coming.has(thing.id)) continue;
    if (thing.body === 0) thing.body = old + 1;
    else if (thing.body === body + 1) thing.body = 0;
  }
  const base = gameSetup_base({ seed: state.header.seed, difficulty: state.header.difficulty, planetBody: body + 1 });
  state.grid = base.grid;
  state.ground = base.ground;
  state.material = base.material;
  state.planet = base.planet;
  state.header.planetBody = body + 1;
  state.byCell.clear();
  ship.cell = 0; // placed by gameTravel_land right after
  gameState_reindex(state);
  const bit = 1 << body;
  if ((state.header.visited & bit) === 0 && body !== state.system.landing) {
    state.header.visited |= bit;
    gameWorld_populate(state, gameCrash_scarcity(state.header.difficulty), false);
    lifePlace_populate(state);
  }
}
