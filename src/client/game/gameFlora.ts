// @file What grows or lies on a celestial body, as kinds of its own (all parametric, notes/LIFE.md §18): its trees (a complex biota's body, varied from an archetype by the body's conditions, or rolled whole: `strange`) and its small things: fruit, red berries, healing roots, wood, eggs, dust.
//
// The game's rules know only the thing types (tree, fruit…); a kind is what one of them looks like here. Integers from
// the seed: the same in every browser. Ranges in gameFlora.config.json (parametric lab, `?model=flora`); drawn by renderFlora.
import type { GameState } from './gameState';
import { gameRandom_PURPOSE, gameRandom_range } from './gameRandom';
import type { GameRockTag } from './gameRock';
import { gameRock_tags } from './gameRock';
import type { LifeBiotaPlan } from './lifeBiotaPlan';
import { lifeBiotaPlan_make } from './lifeBiotaPlan';
import { lifeBiotaRoll_genome, lifeBiotaRoll_vary } from './lifeBiotaRoll';
import { worldBodyGame_of } from './worldBodyGame';
import type { WorldSystem } from './worldSystem';
import config from './gameFlora.config.json';

type Range = number[];
interface GameFloraColor { hue: Range; sat: Range; light: Range }

/** The numbers of a small thing (renderFlora): a bunch of `bodies`, each a chain of links with pieces on its sides. Lengths in % of one another. */
export const gameFlora_SHAPE = ['bodies', 'spread', 'links', 'length', 'girth', 'taper', 'bend', 'form', 'lies', 'sides', 'sideAt', 'sideAngle', 'sideLength', 'sideGirth', 'sideFlat', 'sideForm'] as const;
export type GameFloraShape = Record<(typeof gameFlora_SHAPE)[number] | 'seed', number>;

/** Append only: a role's place is part of its dice. */
export const gameFlora_SMALL = ['fruit', 'redBerry', 'healRoot', 'wood', 'egg', 'dust'] as const;
export type GameFloraRole = 'tree' | (typeof gameFlora_SMALL)[number];

export interface GameFloraConfig {
  tree: { height: number; maxWidth: number; heightPercent: Range; kinds: Range; vary: number; weights: Record<string, number>; bark: GameFloraColor; leaves: { hueShift: Range; sat: Range; light: Range } };
  /** Genomes (lifeBiota) trees are varied from; an empty one is rolled whole. */
  archetypes: Record<string, Record<string, number>>;
  conditions: Record<GameRockTag, { height: number; weights: Record<string, number> }>;
  small: Record<(typeof gameFlora_SMALL)[number], GameFloraColor & { height: number; maxWidth: number; kinds: Range; second: GameFloraColor; shape: Record<(typeof gameFlora_SHAPE)[number], Range> }>;
}
export const gameFlora_CONFIG = config as unknown as GameFloraConfig;

/** One kind. Lengths in hundredths of a world unit, colors as hue, saturation, light. */
export interface GameFloraKind {
  role: GameFloraRole;
  /** None: rocks have one (gameRock), and kinds are looked up by both. */
  material: '';
  archetype: string;
  /** The body is scaled to this height, or smaller where that makes it wider than `maxWidth`. */
  height: number;
  maxWidth: number;
  first: number[];
  second: number[];
  /** A tree's body, or a small thing's numbers. */
  plan: LifeBiotaPlan | null;
  shape: GameFloraShape | null;
}

/** Bodies tried for a strange tree until one is rooted. */
const TRIES = 40;
/** Widest an oak of Earth gets, hundredths of a world unit: more than it is, so its height rules. */
const OAK_WIDTH = 1000;

/** An oak of Earth, the archetype as it is, for the waiting room (no body is Earth, so none grows it unvaried). Colors: the parametric lab's oak preset. */
export function gameFlora_oak(c: GameFloraConfig = gameFlora_CONFIG): GameFloraKind {
  return { role: 'tree', material: '', archetype: 'oak', height: c.tree.height, maxWidth: OAK_WIDTH, first: [28, 30, 32], second: [100, 42, 36], plan: lifeBiotaPlan_make(c.archetypes.oak), shape: null };
}

/** A body's kinds, trees first ([] for a sun). */
export function gameFlora_of(system: WorldSystem, body: number, c: GameFloraConfig = gameFlora_CONFIG): GameFloraKind[] {
  const game = worldBodyGame_of(system, body);
  return game ? gameFlora_kinds(system.seed, body, gameRock_tags(game.values, game.temperature), system.bodies[body].hue, c) : [];
}

export function gameFlora_ofState(state: GameState): GameFloraKind[] {
  return gameFlora_of(state.system, state.planet.bodyIndex);
}

export function gameFlora_kinds(seed: number, body: number, tags: readonly GameRockTag[], planetHue: number, c: GameFloraConfig = gameFlora_CONFIG): GameFloraKind[] {
  let salt = 0;
  const gameFlora_in = (r: Range): number => gameRandom_range(Math.min(r[0], r[1]), Math.max(r[0], r[1]), seed, body, salt++, gameRandom_PURPOSE.flora);
  const gameFlora_color = ({ hue, sat, light }: GameFloraColor): number[] => [(gameFlora_in(hue) + 720) % 360, gameFlora_in(sat), gameFlora_in(light)];
  const kinds: GameFloraKind[] = [];

  const t = c.tree;
  const conditions = tags.map((tag) => c.conditions[tag]);
  const names = Object.keys(t.weights).filter((name) => c.archetypes[name]);
  const weights = names.map((name) => conditions.reduce((w, one) => Math.floor((w * (one.weights[name] ?? 100)) / 100), t.weights[name]));
  const tall = conditions.reduce((h, one) => Math.floor((h * one.height) / 100), t.height);
  const count = gameFlora_in(t.kinds);
  for (let k = 0; k < count; k++) {
    salt = 100 * (k + 1);
    let pick = gameFlora_in([0, Math.max(0, weights.reduce((a, b) => a + b, 0) - 1)]);
    const at = Math.max(0, weights.findIndex((w) => (pick -= w) < 0));
    const height = Math.floor((tall * gameFlora_in(t.heightPercent)) / 100);
    const { hueShift, sat, light } = t.leaves;
    const first = gameFlora_color(t.bark);
    // As the grass: the planet's hue, pulled halfway to green.
    const green = (100 + planetHue) >> 1;
    const second = gameFlora_color({ hue: [green + hueShift[0], green + hueShift[1]], sat, light });
    const plan = gameFlora_tree(c.archetypes[names[at]], t.vary, gameFlora_in([1, 999_999]));
    kinds.push({ role: 'tree', material: '', archetype: names[at], height, maxWidth: t.maxWidth, first, second, plan, shape: null });
  }
  const trees = kinds.slice();
  gameFlora_SMALL.forEach((role, r) => {
    const def = c.small[role];
    salt = 1000 * (r + 1);
    const most = gameFlora_in(def.kinds);
    for (let k = 0; k < most; k++) {
      salt = 1000 * (r + 1) + 100 * (k + 1);
      const shape = { seed: gameFlora_in([1, 999_999]) } as GameFloraShape;
      for (const key of gameFlora_SHAPE) shape[key] = gameFlora_in(def.shape[key]);
      const own = gameFlora_color(def);
      // Wood is a piece of one of the trees here.
      const first = role === 'wood' && trees.length ? trees[k % trees.length].first : own;
      kinds.push({ role, material: '', archetype: role, height: def.height, maxWidth: def.maxWidth, first, second: gameFlora_color(def.second), plan: null, shape });
    }
  });
  return kinds;
}

function gameFlora_tree(archetype: Record<string, number>, vary: number, seed: number): LifeBiotaPlan {
  if (Object.keys(archetype).length) return lifeBiotaPlan_make(lifeBiotaRoll_vary(archetype, vary, seed));
  let plan = lifeBiotaPlan_make(lifeBiotaRoll_genome(seed, 1));
  for (let k = 1; k < TRIES && plan.locomotion !== 'rooted'; k++) plan = lifeBiotaPlan_make(lifeBiotaRoll_genome(seed + k * 1_000_003, 1));
  return plan;
}
