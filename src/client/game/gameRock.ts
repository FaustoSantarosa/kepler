// @file Rocks per celestial body (0-inerte life, notes/LIFE.md §15): from the CB's conditions, how many rocks it has and which rock kinds (shape numbers and color) stand for its rocks, boulders and menhirs.
//
// The CB's conditions are tags (lava world, hot, cold, airless, dense air, sea, low / high gravity). Each tag
// multiplies the archetypes' weights, the abundance and the height, and adds to jitter, chips and lightness
// (gameRock.config.json, tuned in the parametric lab, `?model=rock`). Colors start from the core's material. All
// integers and from the seed: same in every browser; the renderer turns a kind into a mesh (renderRockShape).
import type { GameState } from './gameState';
import type { GameMaterialsKey } from './gameMaterials';
import { gameMaterials_PLAIN, gameMaterials_hasSize, gameMaterials_id, gameMaterials_rocks } from './gameMaterials';
import { gameRandom_PURPOSE, gameRandom_below, gameRandom_range } from './gameRandom';
import type { WorldBodyValues } from './worldBody';
import { worldBodyGame_of } from './worldBodyGame';
import config from './gameRock.config.json';

type GameRockRange = number[];

/** The type keys rocks are drawn for: each has its own kinds. */
export const gameRock_ROLES = ['rock', 'boulder', 'menhir'] as const;
export type GameRockRole = (typeof gameRock_ROLES)[number];

/** The condition tags a CB may have. */
export const gameRock_TAGS = ['lava', 'hot', 'cold', 'airless', 'denseAir', 'sea', 'lowGravity', 'highGravity'] as const;
export type GameRockTag = (typeof gameRock_TAGS)[number];

interface GameRockCondition {
  abundance: number;
  height: number;
  jitter: number;
  chips: number;
  stretchY: number;
  light: number;
  weights: Record<string, number>;
}

export interface GameRockConfig {
  archetypes: Record<string, Record<string, GameRockRange>>;
  roles: Record<GameRockRole, { height: number; maxWidth: number; heightPercent: GameRockRange; kinds: GameRockRange; weights: Record<string, number> }>;
  conditions: Record<GameRockTag, GameRockCondition>;
  thresholds: { hot: number; cold: number; denseDamp: number; lowGravityStep: number; highGravityStep: number };
  colors: Record<'silicate' | 'nickel' | 'hydrogen' | 'lava', { hue: GameRockRange; sat: GameRockRange; light: GameRockRange }> & { planetHuePull: GameRockRange; abundance: GameRockRange };
}

export const gameRock_CONFIG = config as unknown as GameRockConfig;

/** The shape numbers, in renderRockShape's keys (size in hundredths of a unit; the rest as there). */
const SHAPE_KEYS = ['size', 'base', 'points', 'jitter', 'stretchX', 'stretchY', 'stretchZ', 'taper', 'twist', 'lean', 'chips', 'chipDepth', 'flatBottom', 'flatTop', 'lumps', 'lumpSize', 'lumpSpread', 'sink'] as const;

/** One rock kind of a CB. Lengths in hundredths of a world unit. */
export interface GameRockKind {
  role: GameRockRole;
  /** What it is made of: iron (the CB's own rocks) or another rock material, whatever the CB (rocks are carried between CBs). */
  material: GameMaterialsKey;
  archetype: string;
  /** renderRockShape's numbers (size in hundredths). */
  shape: Record<(typeof SHAPE_KEYS)[number] | 'seed', number>;
  /** Drawn height over the ground, and the widest it may be (the mesh is scaled to fit). */
  height: number;
  maxWidth: number;
  hue: number;
  sat: number;
  light: number;
  /** How strongly it shines in its own color, %. */
  glow: number;
}

/** What a CB's rocks are: its tags, abundance (% of the base scatter) and kinds per role. */
export interface GameRockSet {
  tags: GameRockTag[];
  abundance: number;
  kinds: GameRockKind[];
}

/** The tags of a CB from its values (a lava world is also hot). */
export function gameRock_tags(v: WorldBodyValues, temperature: number, c: GameRockConfig = gameRock_CONFIG): GameRockTag[] {
  const t = c.thresholds;
  const tags: GameRockTag[] = [];
  if (v.lavaWorld) tags.push('lava');
  if (temperature > t.hot || v.lavaWorld) tags.push('hot');
  if (temperature < t.cold) tags.push('cold');
  if (!v.air) tags.push('airless');
  else if (v.dampPercent <= t.denseDamp) tags.push('denseAir');
  if (v.ocean) tags.push('sea');
  if (v.gravityStep <= t.lowGravityStep) tags.push('lowGravity');
  if (v.gravityStep >= t.highGravityStep) tags.push('highGravity');
  return tags;
}

/** A CB's rocks, from its values, mean temperature, hue and the game's seed. */
export function gameRock_set(seed: number, body: number, v: WorldBodyValues, temperature: number, planetHue: number, c: GameRockConfig = gameRock_CONFIG): GameRockSet {
  const tags = gameRock_tags(v, temperature, c);
  const conditions = tags.map((tag) => c.conditions[tag]);
  const gameRock_roll = (n: number, salt: number) => gameRandom_below(n, seed, body, 950000 + salt, gameRandom_PURPOSE.rock);
  const gameRock_in = (r: GameRockRange, salt: number, scale = 1) => gameRandom_range(Math.round(Math.min(r[0], r[1]) * scale), Math.round(Math.max(r[0], r[1]) * scale), seed, body, 950000 + salt, gameRandom_PURPOSE.rock);
  const gameRock_product = (pick: (k: GameRockCondition) => number) => conditions.reduce((p, k) => Math.floor((p * pick(k)) / 100), 100);
  const gameRock_sum = (pick: (k: GameRockCondition) => number) => conditions.reduce((s, k) => s + pick(k), 0);
  const limits = c.colors.abundance;
  const abundance = Math.min(limits[1], Math.max(limits[0], gameRock_product((k) => k.abundance)));
  const palette = v.lavaWorld ? c.colors.lava : c.colors[v.core];
  const pull = gameRock_in(c.colors.planetHuePull, 1);
  const kinds: GameRockKind[] = [];
  const gameRock_kinds = (role: GameRockRole, material: GameMaterialsKey, count: number, salt: number, colors: { hue?: GameRockRange; sat?: GameRockRange; light?: GameRockRange; glow?: number }) => {
    const def = c.roles[role];
    for (let k = 0; k < count; k++) {
      const s = salt + k * 100;
      // The archetype: the role's weights times every tag's (%).
      const names = Object.keys(def.weights).filter((name) => c.archetypes[name]);
      const weights = names.map((name) => conditions.reduce((w, cond) => Math.floor((w * (cond.weights[name] ?? 100)) / 100), def.weights[name]));
      const total = weights.reduce((a, b) => a + b, 0);
      let pick = total > 0 ? gameRock_roll(total, s) : 0;
      let index = 0;
      while (index < names.length - 1 && pick >= weights[index]) pick -= weights[index++];
      const archetype = names[index];
      const a = c.archetypes[archetype];
      const shape = { seed: gameRock_in([1, 999_999], s + 1) } as GameRockKind['shape'];
      SHAPE_KEYS.forEach((key, i) => (shape[key] = gameRock_in(a[key] ?? [0, 0], s + 2 + i, key === 'size' ? 100 : 1)));
      shape.jitter = Math.max(0, shape.jitter + gameRock_sum((k) => k.jitter));
      shape.chips = Math.max(0, shape.chips + gameRock_sum((k) => k.chips));
      shape.stretchY = Math.max(10, Math.floor((shape.stretchY * gameRock_product((k) => k.stretchY)) / 100));
      const height = Math.max(5, Math.floor((def.height * gameRock_in(def.heightPercent, s + 40) * gameRock_product((k) => k.height)) / 10000));
      const hue = colors.hue ? gameRock_in(colors.hue, s + 41) : (gameRock_in(palette.hue, s + 41) * (100 - pull) + planetHue * pull) / 100;
      kinds.push({
        role, material, archetype, shape, height, maxWidth: def.maxWidth,
        hue: ((Math.round(hue) % 360) + 360) % 360,
        sat: gameRock_in(colors.sat ?? palette.sat, s + 42),
        light: Math.min(90, Math.max(5, colors.light ? gameRock_in(colors.light, s + 43) : gameRock_in(palette.light, s + 43) + gameRock_sum((k) => k.light))),
        glow: colors.glow ?? 0,
      });
    }
  };
  gameRock_ROLES.forEach((role, r) => gameRock_kinds(role, gameMaterials_PLAIN, gameRock_in(c.roles[role].kinds, 10 + r * 1000), 20 + r * 1000, {}));
  // The other materials, one kind per size each comes in: its own colors, the CB's shapes.
  for (const [material, rock] of gameMaterials_rocks()) {
    if (material !== gameMaterials_PLAIN) gameRock_ROLES.forEach((role, r) => gameMaterials_hasSize(rock, role) && gameRock_kinds(role, material, 1, 20 + r * 1000 + gameMaterials_id(material) * 100 + 300, rock));
  }
  return { tags, abundance, kinds };
}

/** The entered CB's rocks (none before a planet is built). */
export function gameRock_ofState(state: GameState): GameRockSet {
  const game = worldBodyGame_of(state.system, state.planet.bodyIndex);
  if (!game) return { tags: [], abundance: 100, kinds: [] };
  return gameRock_set(state.header.seed, state.planet.bodyIndex, game.values, state.planet.temperature, state.planet.hue);
}

/** How many of a scattered type a CB gets: rocks by its abundance, other types as they are. */
export function gameRock_count(state: GameState, key: string, count: number): number {
  if (!(gameRock_ROLES as readonly string[]).includes(key)) return count;
  return Math.floor((count * gameRock_ofState(state).abundance) / 100);
}
