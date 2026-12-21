// @file Grass from the seed: each planet's grass kinds (0–3: blades, height, bend, tips, colors, preferred ground) and the tufts per cell.
//
// Grass is the most common life, so it is never stored as things (LIFE.md §3): kinds and tufts follow from the seed
// and the planet. All integers; the renderer turns them into blades. Kinds start from an archetype (meadow, reeds,
// short thick tuft, curly fern, spikes, bush) and every number is then varied, so no two planets look alike.
import type { GameState } from './gameState';
import { worldTide_highest } from './worldTide';
import { gameCave_opening } from './gameCave';
import { gameRandom_PURPOSE, gameRandom_below, gameRandom_range } from './gameRandom';
import { worldPlanet_MATERIAL } from './worldPlanet';
import config from './gameGrass.config.json';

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

/** Ranges ([min, max]) the kinds are drawn from: per archetype, then for every kind. Tuned in the parametric lab. */
export const gameGrass_CONFIG = config as unknown as GameGrassConfig;

/** Archetype fields in the order their random salts were first given (keep it: same seed, same grass). */
const ARCHETYPE_FIELDS = ['blades', 'height', 'width', 'spread', 'lean', 'bend', 'stiffness', 'perCell'] as const;

export type GameGrassRange = [number, number];
export interface GameGrassConfig {
  archetypes: Record<string, Record<(typeof ARCHETYPE_FIELDS)[number], GameGrassRange>>;
  kind: Record<'levelsPointed' | 'levels' | 'hueShift' | 'sat' | 'light' | 'tipEvery' | 'tipSize' | 'tipHue' | 'tipSat' | 'tipLight' | 'tipShine' | 'chance', GameGrassRange>;
}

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
  const archetypes = Object.values(gameGrass_CONFIG.archetypes);
  const c = gameGrass_CONFIG.kind;
  const gameGrass_in = (r: GameGrassRange, salt: number) => gameGrass_range(r[0], r[1], salt);
  for (let k = 0; k < count; k++) {
    const s = 10 + k * 40;
    const a = archetypes[gameGrass_roll(archetypes.length, s)];
    const gameGrass_pick = (i: number) => gameGrass_in(a[ARCHETYPE_FIELDS[i]], s + 1 + i);
    const tipShape = gameGrass_roll(10, s + 12) < 4 ? 0 : 1 + gameGrass_roll(4, s + 13);
    const profile = gameGrass_roll(4, s + 25);
    const levels = profile === 0 ? gameGrass_in(c.levelsPointed, s + 26) : gameGrass_in(c.levels, s + 26);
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
      hue: (baseHue + gameGrass_in(c.hueShift, s + 10) + 360) % 360,
      sat: gameGrass_in(c.sat, s + 11),
      light: gameGrass_in(c.light, s + 17),
      tipShape,
      tipEvery: tipShape === 0 ? 0 : gameGrass_in(c.tipEvery, s + 18),
      tipSize: gameGrass_in(c.tipSize, s + 19),
      tipHue: gameGrass_in(c.tipHue, s + 20),
      tipSat: gameGrass_in(c.tipSat, s + 21),
      tipLight: gameGrass_in(c.tipLight, s + 22),
      tipShine: gameGrass_in(c.tipShine, s + 23),
      grounds,
      chance: gameGrass_in(c.chance, s + 24),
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
    if (gameCave_opening(state, c)) continue; // the ground there is a cave's floor
    if (state.planet.hasSea && state.ground[c] < worldTide_highest(state)) continue; // the sea reaches it at high tide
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
