// @file Grass from the seed: each planet's grass kinds (0–3: blades, height, bend, tips, colors, preferred ground) and the tufts per cell.
//
// Grass is the most common life, so it is never stored as things (LIFE.md §3): kinds and tufts follow from the seed
// and the planet. All integers; the renderer turns them into blades. Kinds start from an archetype (meadow, reeds,
// short thick tuft, curly fern, spikes, bush) and every number is then varied, so no two planets look alike.
import type { GameState } from './gameState';
import { gameRandom_PURPOSE, gameRandom_below, gameRandom_range } from './gameRandom';
import { worldPlanet_MATERIAL } from './worldPlanet';

/** One kind of grass on a planet. Lengths in hundredths of a world unit (width in thousandths). */
export interface GameGrassKind {
  /** Seed for the shape (blade placement inside a tuft). */
  shapeSeed: number;
  blades: number;
  height: number;
  /** Blade width at its widest (thousandths). */
  width: number;
  /** Levels along a blade (2..6): pairs of points joined by trapezoids, then a tip; more = a smoother outline. */
  levels: number;
  /** Width along the blade: 0 pointed (widest at the root), 1 round (a half-disc end), 2 leaf (widest mid-way), 3 strap (even, short round end). */
  profile: number;
  /** Radius of a tuft's footprint. */
  spread: number;
  /** Outward lean at the tip and extra curve (0 straight … 100 curled over). */
  lean: number;
  bend: number;
  /** 0 floppy … 100 stiff in the wind. */
  stiffness: number;
  /** Blade color at the tip: hue 0..359, saturation and lightness 0..100. Roots are darker. */
  hue: number;
  sat: number;
  light: number;
  /** Tip faces: 0 none, 1 leaf, 2 star, 3 disc, 4 seed head. */
  tipShape: number;
  /** Percent of blades that carry a tip. */
  tipEvery: number;
  /** Tip size (hundredths). */
  tipSize: number;
  tipHue: number;
  tipSat: number;
  tipLight: number;
  /** 0 matte … 100 glossy. */
  tipShine: number;
  /** Bit per ground material it grows on (worldPlanet_MATERIAL). */
  grounds: number;
  /** Most tufts on one cell (big kinds fewer). */
  perCell: number;
  /** Chance out of 8 for each try on a suitable cell. */
  chance: number;
}

/** What the renderer needs: the kinds and, per cell, which kind (index + 1, 0 = none) and how many tufts. */
export interface GameGrassField {
  kinds: GameGrassKind[];
  kind: Uint8Array;
  count: Uint8Array;
}

/** Archetypes: [blades, height, width, spread, lean, bend, stiffness, perCell] as [min, max] ranges. */
const ARCHETYPES: [number, number][][] = [
  /* meadow */ [[7, 12], [22, 40], [25, 40], [6, 14], [8, 20], [5, 30], [30, 60], [2, 3]],
  /* reeds  */ [[3, 6], [80, 130], [18, 30], [3, 8], [2, 10], [0, 15], [60, 90], [1, 1]],
  /* tuft   */ [[10, 16], [10, 20], [45, 70], [8, 16], [10, 25], [10, 40], [50, 80], [2, 3]],
  /* fern   */ [[5, 9], [35, 60], [30, 50], [4, 10], [25, 45], [55, 95], [20, 45], [1, 2]],
  /* spikes */ [[3, 6], [15, 35], [20, 35], [3, 7], [0, 6], [0, 5], [80, 100], [2, 3]],
  /* bush   */ [[12, 18], [45, 75], [35, 55], [14, 22], [15, 35], [20, 50], [35, 65], [1, 1]],
];

/** Size of a patch of one kind, in grid position units (a unit sphere is ±hexGrid_SCALE = 65536). */
const PATCH = 20000;

/** Which grounds suit grass at all (soil, sand, rock, snow, seabed, ash). */
const GROWABLE = [worldPlanet_MATERIAL.soil, worldPlanet_MATERIAL.sand, worldPlanet_MATERIAL.rock, worldPlanet_MATERIAL.snow, worldPlanet_MATERIAL.ash];

/** The planet's grass kinds (none on barren planets, and on some others by chance). Same in every browser. */
export function gameGrass_kinds(state: GameState): GameGrassKind[] {
  const p = state.planet;
  const barren = p.air === 'none' || p.temperature < -40 || p.temperature > 70;
  if (barren) return [];
  const gameGrass_roll = (n: number, salt: number) => gameRandom_below(n, state.header.seed, p.bodyIndex, 900000 + salt, gameRandom_PURPOSE.grass);
  const gameGrass_range = (min: number, max: number, salt: number) => gameRandom_range(min, max, state.header.seed, p.bodyIndex, 900000 + salt, gameRandom_PURPOSE.grass);
  if (gameGrass_roll(8, 0) === 0) return []; // some living planets simply have no grass
  const count = 1 + gameGrass_roll(3, 1);
  const baseHue = ((((100 + p.hue) >> 1) % 360) + 360) % 360; // green on Earth-like hues, toward the planet's own elsewhere
  const kinds: GameGrassKind[] = [];
  for (let k = 0; k < count; k++) {
    const s = 10 + k * 40;
    const a = ARCHETYPES[gameGrass_roll(ARCHETYPES.length, s)];
    const gameGrass_pick = (i: number) => gameGrass_range(a[i][0], a[i][1], s + 1 + i);
    const tipShape = gameGrass_roll(10, s + 12) < 4 ? 0 : 1 + gameGrass_roll(4, s + 13);
    const profile = gameGrass_roll(4, s + 25);
    const levels = profile === 0 ? gameGrass_range(2, 4, s + 26) : gameGrass_range(3, 6, s + 26);
    const blades = gameGrass_pick(0);
    // Triangles per tuft = blades × (2 × levels − 1): detailed kinds get fewer tufts per cell.
    const perCell = Math.min(gameGrass_pick(7), Math.max(1, Math.floor(180 / (blades * (2 * levels - 1)))));
    // The first kind grows on soil; others pick 1–2 grounds of their own.
    let grounds = k === 0 ? 1 << worldPlanet_MATERIAL.soil : 0;
    grounds |= 1 << GROWABLE[gameGrass_roll(GROWABLE.length, s + 14)];
    if (gameGrass_roll(2, s + 15) === 0) grounds |= 1 << GROWABLE[gameGrass_roll(GROWABLE.length, s + 16)];
    kinds.push({
      shapeSeed: gameGrass_range(1, 1_000_000, s + 9),
      blades, height: gameGrass_pick(1), width: gameGrass_pick(2), levels, profile,
      spread: gameGrass_pick(3), lean: gameGrass_pick(4), bend: gameGrass_pick(5), stiffness: gameGrass_pick(6), perCell,
      hue: (baseHue + gameGrass_range(-45, 45, s + 10) + 360) % 360,
      sat: gameGrass_range(30, 70, s + 11),
      light: gameGrass_range(28, 52, s + 17),
      tipShape,
      tipEvery: tipShape === 0 ? 0 : gameGrass_range(10, 60, s + 18),
      tipSize: gameGrass_range(3, 7, s + 19),
      tipHue: gameGrass_range(0, 359, s + 20),
      tipSat: gameGrass_range(30, 90, s + 21),
      tipLight: gameGrass_range(40, 72, s + 22),
      tipShine: gameGrass_range(0, 100, s + 23),
      grounds,
      chance: gameGrass_range(4, 8, s + 24),
    });
  }
  return kinds;
}

/** Kinds plus, per cell, which kind grows there and how many tufts (0..perCell). None under the sea. */
export function gameGrass_field(state: GameState): GameGrassField {
  const cells = state.grid.cellCount;
  const kinds = gameGrass_kinds(state);
  const kind = new Uint8Array(cells);
  const count = new Uint8Array(cells);
  if (kinds.length === 0) return { kinds, kind, count };
  const seed = state.header.seed;
  const body = state.planet.bodyIndex;
  const suits: number[] = [];
  for (let c = 0; c < cells; c++) {
    if (state.planet.hasSea && state.ground[c] < state.planet.seaLevel) continue;
    suits.length = 0;
    for (let i = 0; i < kinds.length; i++) if (kinds[i].grounds & (1 << state.material[c])) suits.push(i);
    if (suits.length === 0) continue;
    // Kinds come in patches: the choice follows a coarse box of space, so neighbors tend to share a kind.
    const pos = state.grid.positions;
    const patch = ((Math.floor(pos[c * 3] / PATCH) + 8) * 17 + Math.floor(pos[c * 3 + 1] / PATCH) + 8) * 17 + Math.floor(pos[c * 3 + 2] / PATCH) + 8;
    const chosen = suits[gameRandom_below(suits.length, seed, body, patch + 700000, gameRandom_PURPOSE.grass)];
    const def = kinds[chosen];
    let n = 0;
    for (let t = 0; t < def.perCell; t++) if (gameRandom_below(8, seed, body, c * 3 + t, gameRandom_PURPOSE.grass) < def.chance - t * 2) n++;
    if (n === 0) continue;
    kind[c] = chosen + 1;
    count[c] = n;
  }
  return { kinds, kind, count };
}
