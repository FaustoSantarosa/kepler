// @file Grass from the seed (0-tied life): each CB's grass kinds (1–3: blades, height, bend, tips, colors, preferred ground) from its conditions, and the tufts per cell.
//
// Grass is the most common life, so it is never stored as things (LIFE.md §3): kinds and tufts follow from the seed
// and the planet. All integers; the renderer turns them into blades. Kinds start from an archetype (meadow, reeds,
// short thick tuft, curly fern, spikes, bush, lichen, wire) and every number is then varied, so no two planets look alike.
// Every CB has grass, lava worlds too (notes/LIFE.md §15): its condition tags (gameRock_tags, shared with the rocks)
// change the archetype odds, the height, the colors, how many kinds and how densely it covers its ground.
import type { GameState } from './gameState';
import { worldTide_highest } from './worldTide';
import { gameCave_opening } from './gameCave';
import { gameRandom_PURPOSE, gameRandom_below, gameRandom_range } from './gameRandom';
import { worldPlanet_MATERIAL } from './worldPlanet';
import config from './gameGrass.config.json';
import type { GameRockTag } from './gameRock';
import { gameRock_tags } from './gameRock';
import { worldBodyGame_of } from './worldBodyGame';

/** One kind of grass on a planet. Lengths in hundredths of a world unit (width in thousandths). */
export interface GameGrassKind {
  /** The archetype it started from (labs, tests). */
  archetype: string;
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
/** What one condition tag does to a CB's grass (percent or added points). */
export interface GameGrassCondition {
  coverage: number;
  kinds: number;
  height: number;
  sat: number;
  light: number;
  /** Hue range that replaces the planet-led hue (first tag with one wins). */
  hue?: GameGrassRange;
  weights: Record<string, number>;
}
export interface GameGrassConfig {
  archetypes: Record<string, Record<(typeof ARCHETYPE_FIELDS)[number], GameGrassRange>>;
  /** How likely each archetype is before the tags. */
  weights: Record<string, number>;
  conditions: Record<GameRockTag, GameGrassCondition>;
  /** Limits of the coverage (% of the kinds' own chance per tuft). */
  coverage: GameGrassRange;
  kind: Record<'levelsPointed' | 'levels' | 'hueShift' | 'sat' | 'light' | 'tipEvery' | 'tipSize' | 'tipHue' | 'tipSat' | 'tipLight' | 'tipShine' | 'chance', GameGrassRange>;
}

/** Size of a patch of one kind, in grid position units (a unit sphere is ±hexGrid_SCALE = 65536). */
const PATCH = 20000;

/** Which grounds suit grass at all (every one but the seabed: lichens grow on ice too). */
const GROWABLE = [worldPlanet_MATERIAL.soil, worldPlanet_MATERIAL.sand, worldPlanet_MATERIAL.rock, worldPlanet_MATERIAL.snow, worldPlanet_MATERIAL.ash, worldPlanet_MATERIAL.iceWater, worldPlanet_MATERIAL.iceMethane, worldPlanet_MATERIAL.iceAmmonia];

/** The entered CB's condition tags (the rocks' ones). */
export function gameGrass_tags(state: GameState): GameRockTag[] {
  const game = worldBodyGame_of(state.system, state.planet.bodyIndex);
  return game ? gameRock_tags(game.values, state.planet.temperature) : [];
}

/** The CB's most common dry ground grass can grow on (a lava world's islands): its first kind grows there. */
function gameGrass_mainGround(state: GameState): number {
  const counts = new Array<number>(16).fill(0);
  const high = state.planet.hasSea ? worldTide_highest(state) : -Infinity;
  for (let c = 0; c < state.grid.cellCount; c++) if (state.ground[c] >= high) counts[state.material[c]]++;
  return GROWABLE.reduce((best, m) => (counts[m] > counts[best] ? m : best), GROWABLE[0]);
}

/** The CB's grass kinds (every CB has 1–3, fitted to its conditions). Same in every browser. */
export function gameGrass_kinds(state: GameState, settings: GameGrassConfig = gameGrass_CONFIG): GameGrassKind[] {
  const p = state.planet;
  const gameGrass_roll = (n: number, salt: number) => gameRandom_below(n, state.header.seed, p.bodyIndex, 900000 + salt, gameRandom_PURPOSE.grass);
  const gameGrass_range = (min: number, max: number, salt: number) => gameRandom_range(min, max, state.header.seed, p.bodyIndex, 900000 + salt, gameRandom_PURPOSE.grass);
  const conditions = gameGrass_tags(state).map((tag) => settings.conditions[tag]).filter(Boolean);
  const gameGrass_product = (pick: (k: GameGrassCondition) => number) => conditions.reduce((v, k) => Math.floor((v * pick(k)) / 100), 100);
  const gameGrass_sum = (pick: (k: GameGrassCondition) => number) => conditions.reduce((v, k) => v + pick(k), 0);
  const count = Math.max(1, Math.min(3, 1 + gameGrass_roll(3, 1) + gameGrass_sum((k) => k.kinds)));
  const coverage = Math.min(settings.coverage[1], Math.max(settings.coverage[0], gameGrass_product((k) => k.coverage)));
  const height = gameGrass_product((k) => k.height);
  const hueRange = conditions.find((k) => k.hue)?.hue;
  const baseHue = ((((100 + p.hue) >> 1) % 360) + 360) % 360; // green on Earth-like hues, toward the planet's own elsewhere
  const kinds: GameGrassKind[] = [];
  const names = Object.keys(settings.archetypes);
  const weights = names.map((name) => conditions.reduce((w, k) => Math.floor((w * (k.weights[name] ?? 100)) / 100), settings.weights[name] ?? 10));
  const total = weights.reduce((x, y) => x + y, 0);
  const c = settings.kind;
  const gameGrass_in = (r: GameGrassRange, salt: number) => gameGrass_range(r[0], r[1], salt);
  const main = gameGrass_mainGround(state);
  for (let k = 0; k < count; k++) {
    const s = 10 + k * 40;
    let pick = gameGrass_roll(Math.max(1, total), s);
    let index = 0;
    while (index < names.length - 1 && pick >= weights[index]) pick -= weights[index++];
    const a = settings.archetypes[names[index]];
    const gameGrass_pick = (i: number) => gameGrass_in(a[ARCHETYPE_FIELDS[i]], s + 1 + i);
    const tipShape = gameGrass_roll(10, s + 12) < 4 ? 0 : 1 + gameGrass_roll(4, s + 13);
    const profile = gameGrass_roll(4, s + 25);
    const levels = profile === 0 ? gameGrass_in(c.levelsPointed, s + 26) : gameGrass_in(c.levels, s + 26);
    const blades = gameGrass_pick(0);
    // Triangles per tuft = blades × (2 × levels − 1): detailed kinds get fewer tufts per cell.
    const perCell = Math.min(gameGrass_pick(7), Math.max(1, Math.floor(180 / (blades * (2 * levels - 1)))));
    // The first kind grows on the CB's main ground; others pick 1–2 grounds of their own.
    let grounds = k === 0 ? 1 << main : 0;
    grounds |= 1 << GROWABLE[gameGrass_roll(GROWABLE.length, s + 14)];
    if (gameGrass_roll(2, s + 15) === 0) grounds |= 1 << GROWABLE[gameGrass_roll(GROWABLE.length, s + 16)];
    kinds.push({
      archetype: names[index],
      shapeSeed: gameGrass_range(1, 1_000_000, s + 9),
      blades, height: Math.max(5, Math.floor((gameGrass_pick(1) * height) / 100)), width: gameGrass_pick(2), levels, profile,
      spread: gameGrass_pick(3), lean: gameGrass_pick(4), bend: gameGrass_pick(5), stiffness: gameGrass_pick(6), perCell,
      hue: hueRange ? gameGrass_in(hueRange, s + 10) : (baseHue + gameGrass_in(c.hueShift, s + 10) + 360) % 360,
      sat: Math.min(100, Math.max(4, gameGrass_in(c.sat, s + 11) + gameGrass_sum((q) => q.sat))),
      light: Math.min(90, Math.max(8, gameGrass_in(c.light, s + 17) + gameGrass_sum((q) => q.light))),
      tipShape,
      tipEvery: tipShape === 0 ? 0 : gameGrass_in(c.tipEvery, s + 18),
      tipSize: gameGrass_in(c.tipSize, s + 19),
      tipHue: gameGrass_in(c.tipHue, s + 20),
      tipSat: Math.min(100, Math.max(4, gameGrass_in(c.tipSat, s + 21) + gameGrass_sum((q) => q.sat))),
      tipLight: Math.min(90, Math.max(8, gameGrass_in(c.tipLight, s + 22) + gameGrass_sum((q) => q.light))),
      tipShine: gameGrass_in(c.tipShine, s + 23),
      grounds,
      chance: Math.min(8, Math.max(1, Math.floor((gameGrass_in(c.chance, s + 24) * coverage) / 100))),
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
