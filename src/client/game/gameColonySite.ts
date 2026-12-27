// @file Where other humans' bases and ships stand: a dry, flat, free spot away from the crew's ship, or one beside another structure.
import type { GameState, GameStateThing } from './gameState';
import { gameState_at } from './gameState';
import { gameCave_opening } from './gameCave';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import { gameRules_removeThing } from './gameRules';
import { gameWorld_underSea } from './gameWorld';
import { hexGrid_ring } from './hexGrid';
import { thingTypes_get, thingTypes_id } from './thingTypes';

/** A second structure of the same mission stands this many rings from the first (outside its people, rings 3–4). */
const BESIDE_RINGS = [6, 9] as const;

/** A dry, unblocked, fairly flat spot for a base or ship, away from the crew's ship (and passing the caller's own test). -1 when none. */
export function gameColonySite_find(state: GameState, salt: number, suits: (cell: number) => boolean = () => true): number {
  for (let attempt = 0; attempt < 300; attempt++) {
    const cell = gameRandom_below(state.grid.cellCount, state.header.seed, 0, salt * 512 + attempt, gameRandom_PURPOSE.colony);
    if (suits(cell) && gameColonySite_clear(state, cell)) return cell;
  }
  return -1;
}

/** A spot like gameColonySite_find, 6–9 rings from another structure (a colony's ship by its dome). -1 when none. */
export function gameColonySite_beside(state: GameState, home: GameStateThing, salt: number): number {
  const inner = 1 + 3 * (BESIDE_RINGS[0] - 1) * BESIDE_RINGS[0]; // cells within the rings closer than the first
  const ring = hexGrid_ring(state.grid, home.cell, BESIDE_RINGS[1]).slice(inner);
  for (let attempt = 0; attempt < ring.length; attempt++) {
    const cell = ring[(gameRandom_below(ring.length, state.header.seed, 0, salt, gameRandom_PURPOSE.colony) + attempt * 7) % ring.length];
    if (gameColonySite_clear(state, cell)) return cell;
  }
  return -1;
}

/** `near`: it may stand by the crew's ship (their own dome). `steep`: how uneven the ground may be. `wet`: under the sea too. */
export function gameColonySite_clear(state: GameState, cell: number, near = false, steep = 50, wet = false): boolean {
  const area = hexGrid_ring(state.grid, cell, 2); // the footprint of a base or ship
  if (area.some((c) => (!wet && gameWorld_underSea(state, c)) || gameCave_opening(state, c))) return false;
  const heights = area.map((c) => state.ground[c]);
  if (Math.max(...heights) - Math.min(...heights) >= steep) return false;
  for (const c of area) for (const id of gameState_at(state, 1, c)) {
    const key = thingTypes_get(state.things.get(id)?.type ?? 0).key;
    if (['astronaut', 'ship', 'base', 'otherShip', 'robot', 'otherRobot', 'dwelling'].includes(key)) return false;
  }
  if (near) return true;
  const ship = thingTypes_id('ship');
  for (const t of state.things.values()) {
    if (t.type === ship && t.body === state.here && t.holder === 0 && hexGrid_ring(state.grid, t.cell, 12).includes(cell)) return false;
  }
  return true;
}

/** Whatever grew or lay where a base or ship now stands is gone (crushed or cleared). */
export function gameColonySite_clearSite(state: GameState, cell: number): void {
  for (const c of hexGrid_ring(state.grid, cell, 2)) for (const id of [...gameState_at(state, 1, c)]) gameRules_removeThing(state, id);
}
