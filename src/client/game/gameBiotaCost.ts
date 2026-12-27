// @file Triangles one instance of each generated biota kind draws, worked out from its shape numbers alone: integers, the same on every device, for filling a CB's initial state against a budget (decision 0043).
//
// Each count follows its model's build step by step (grass: renderGrassShape, species: renderSpecies), the dice
// included: the same seed formulas, run here in integers. A change to how a model is built must be made here too;
// `window.kepler_biota()` (with &bench) shows this estimate beside the drawn mesh's real count, so a mismatch shows.
import type { GameGrassField, GameGrassKind } from './gameGrass';
import type { LifeSpeciesDef } from './lifeSpecies';
import { lifeSpecies_moves } from './lifeSpecies';

/** Biota triangles a CB may hold at full count (every instance drawn at once). A planning number, not tested on a weak computer yet. */
export const gameBiotaCost_BUDGET = 1_500_000;

/** Triangles of the solids the models are made of (three.js: an icosahedron of detail 1, a closed cylinder and a cone of n sides). */
const ICOSAHEDRON = 80;
const OCTAHEDRON = 8;
function gameBiotaCost_cylinder(sides: number): number {
  return sides * 4; // sides 2n, two caps n each
}
function gameBiotaCost_cone(sides: number): number {
  return sides * 2; // sides n, the bottom cap n
}

/** Triangles of a grass tip face by tip shape (none, leaf, star, disc, seed head): one per outline point. */
const TIP_TRIANGLES = [0, 4, 10, 8, 8];
/** The Park–Miller dice of renderGrassShape: next value 0 … MODULUS − 2 (rand = value / (MODULUS − 1)). */
const MODULUS = 2147483647;

/** One grass tuft: per blade (levels − 1) trapezoids of two triangles and a tip triangle, plus the tip faces the dice give. */
export function gameBiotaCost_grass(kind: GameGrassKind): number {
  let seed = (kind.shapeSeed % (MODULUS - 1)) + 1;
  const gameBiotaCost_roll = (): number => (seed = (seed * 16807) % MODULUS) - 1;
  const levels = Math.max(2, Math.min(8, kind.levels));
  let triangles = 0;
  for (let i = 0; i < kind.blades; i++) {
    for (let r = 0; r < 6; r++) gameBiotaCost_roll(); // angle, base, height, lean, curl, width
    triangles += (levels - 1) * 2 + 1;
    if (kind.tipShape <= 0) continue;
    // rand() * 100 < tipEvery, in integers
    if (gameBiotaCost_roll() * 100 < kind.tipEvery * (MODULUS - 1)) {
      gameBiotaCost_roll(); // its size
      triangles += TIP_TRIANGLES[kind.tipShape] ?? 0;
    }
  }
  return triangles;
}

/** The xorshift dice of renderSpecies: is the next rand() < 0.5? */
function gameBiotaCost_speciesDice(seed: number): () => boolean {
  let x = (seed * 2654435761) >>> 0 || 1;
  return () => {
    x ^= x << 13;
    x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
    return x < 2147483648;
  };
}

/** One individual of a species: its solids in build order, the first `parts` of them. */
export function gameBiotaCost_species(species: LifeSpeciesDef): number {
  const look = species.look;
  const kind = lifeSpecies_moves(species);
  const parts = Math.max(1, look.parts);
  const half = gameBiotaCost_speciesDice(look.seed);
  const solids: number[] = [];
  const gameBiotaCost_add = (triangles: number, times = 1): void => {
    for (let i = 0; i < times; i++) solids.push(triangles);
  };
  if (kind === 'tied') {
    gameBiotaCost_add(look.shape === 3 ? gameBiotaCost_cylinder(7) : look.shape === 1 ? OCTAHEDRON : look.shape === 2 ? gameBiotaCost_cone(5) : ICOSAHEDRON);
    gameBiotaCost_add(half() ? ICOSAHEDRON : gameBiotaCost_cone(4), 15); // bulbs, or leaves
  } else {
    const legs = kind === 'walker' && parts >= 3 ? (parts >= 8 ? (half() ? 2 : 6) : parts >= 5 ? 4 : 2) : 0;
    gameBiotaCost_add(look.shape === 1 ? OCTAHEDRON : ICOSAHEDRON); // body
    gameBiotaCost_add(gameBiotaCost_cylinder(5), legs);
    if (kind !== 'walker') gameBiotaCost_add(gameBiotaCost_cone(4), kind === 'swimmer' ? 3 : 2); // wings or fins (+ tail fin)
    if (parts >= 6) gameBiotaCost_add(ICOSAHEDRON); // head
    gameBiotaCost_add(ICOSAHEDRON, 2); // eyes
    if (parts >= 8) gameBiotaCost_add(gameBiotaCost_cylinder(5), 2); // arms
    gameBiotaCost_add(gameBiotaCost_cone(5)); // tail
    gameBiotaCost_add(gameBiotaCost_cone(4), 6); // ridge
  }
  let triangles = 0;
  for (let i = 0; i < Math.min(parts, solids.length); i++) triangles += solids[i];
  return triangles;
}

/** All of a CB's grass at full count: tufts per kind × that kind's tuft. */
export function gameBiotaCost_field(field: GameGrassField): number {
  const perTuft = field.kinds.map(gameBiotaCost_grass);
  let triangles = 0;
  for (let c = 0; c < field.kind.length; c++) if (field.kind[c] > 0) triangles += field.count[c] * perTuft[field.kind[c] - 1];
  return triangles;
}

/** How many more instances of `perInstance` triangles fit beside `used` (0 when full; a kind of 0 triangles: no limit). */
export function gameBiotaCost_room(used: number, perInstance: number, budget = gameBiotaCost_BUDGET): number {
  if (perInstance <= 0) return Number.MAX_SAFE_INTEGER;
  return Math.max(0, Math.floor((budget - used) / perInstance));
}
