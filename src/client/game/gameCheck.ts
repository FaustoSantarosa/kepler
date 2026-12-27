// @file A fingerprint of everything a browser builds by itself from the seed (never sent): solar system, species, thing types and a planet's ground.
//
// Two browsers with the same seed but different code can build different worlds. The crew compares these numbers
// (app/appCheck) to notice. A world never changes once built, so its fingerprint can be taken at any time.
import type { GameState, GameStateWorld } from './gameState';
import { thingTypes_count, thingTypes_get } from './thingTypes';

/** Fingerprints of worlds already read (the host's worlds stay loaded; a guest's are new with every keyframe). */
const known = new WeakMap<GameStateWorld, number>();

/** The fingerprint of this state's world on `body` (index + 1), or null when that planet is not built here. */
export function gameCheck_of(state: GameState, body: number): number | null {
  const loaded = state.worlds.get(body);
  if (!loaded || body === 0) return null;
  const before = known.get(loaded);
  if (before !== undefined) return before;
  // The entered world's fields may not be stored in its record yet (gameState_use).
  const world = body === state.here ? state : loaded;
  const { planet, cave } = world;
  let sum = gameCheck_text(0, JSON.stringify([state.system, state.species]));
  for (let id = 0; id < thingTypes_count(); id++) sum = gameCheck_text(sum, JSON.stringify(thingTypes_get(id)));
  sum = gameCheck_text(sum, JSON.stringify([
    planet.bodyIndex, planet.gravity, planet.gravityEvery, planet.radiation, planet.seaLevel, planet.hasSea, planet.liquid, planet.dayTicks, planet.caveZones,
  ]));
  for (const cells of [world.ground, world.material, planet.temperatures]) sum = gameCheck_cells(sum, cells);
  if (cave) for (const cells of [cave.kind, cave.floor, cave.ceiling, cave.surface, cave.dry, cave.system, cave.pocket]) sum = gameCheck_cells(sum, cells);
  known.set(loaded, sum);
  return sum;
}

function gameCheck_text(sum: number, text: string): number {
  let h = gameCheck_mix(sum, text.length);
  for (let i = 0; i < text.length; i++) h = gameCheck_mix(h, text.charCodeAt(i));
  return h;
}

function gameCheck_cells(sum: number, cells: ArrayLike<number>): number {
  let h = gameCheck_mix(sum, cells.length);
  for (let i = 0; i < cells.length; i++) h = gameCheck_mix(h, cells[i]);
  return h;
}

/** One step of FNV-1a on whole integers, 0 … 2^32 − 1. */
function gameCheck_mix(h: number, value: number): number {
  const x = Math.imul(h ^ value ^ 0x811c9dc5, 0x01000193);
  return (x ^ (x >>> 15)) >>> 0;
}
