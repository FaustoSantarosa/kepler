// @file Raw materials: the nine there are, where the rocks of each lie, in which sizes, how frequent it is, and what a rock is made of.
//
// A rock, boulder or menhir is of one pure material (thing.material = its place in LIST; 0 = iron). A material's rocks lie
// only on the surface or only in caves (`place`), and only in the sizes whose level is within its `levels`. A size's level
// (rock 1, boulder 2, menhir 3) is how many units of its material it holds. Which materials a CB has: gameMaterialsCb.
// What every other thing is made of: gameComposition. Numbers: gameMaterials.config.json (parametric lab, model `rock`).
import config from './gameMaterials.config.json';
import type { GameStateThing } from './gameState';
import { thingTypes_get } from './thingTypes';

/** Append only (thing.material is a place in this list). */
export const gameMaterials_LIST = ['iron', 'copper', 'carbon', 'silicon', 'sulfur', 'uranium', 'lithium', 'sodium', 'nickel'] as const;
export type GameMaterialsKey = (typeof gameMaterials_LIST)[number];

/** A material as rocks. */
export interface GameMaterialsRock {
  /** 'surface' or 'cave': the only layer it is placed on. */
  place: string;
  /** Lowest and highest level (size) it comes in. */
  levels: number[];
  /** Its chance to be one of a CB's materials, against the others'; on the surface also its part of the CB's rocks. */
  frequency: number;
  /** Cave materials: how many of its rocks lie there, in % of the usual number. */
  share?: number;
  /** Its color ranges; none = the CB's own rock colors. */
  hue?: number[];
  sat?: number[];
  light?: number[];
  /** How strongly its rocks shine in their own color, % (none = 0, matte). */
  glow?: number;
}

/** A material as the light of living things made of it (lifeBiotaGlow). */
export interface GameMaterialsGlow {
  /** Species in 1000 with this material that glow by it. */
  chance: number;
  hue: number;
  sat: number;
  light: number;
  /** How strongly the glowing part shines, %. */
  strength: number;
}

export interface GameMaterialsConfig {
  levels: Record<string, number>;
  /** Fewest and most different materials a CB has. */
  perCb: number[];
  /** Units of each material the whole solar system has at least. */
  systemLeast: { iron: number; other: number };
  rocks: Record<GameMaterialsKey, GameMaterialsRock>;
  /** Bioluminescence: a cave species' chance against another's (%), how much of a body glows and which small parts (weights). */
  biotaGlow: { cave: number; extent: Record<'one' | 'some' | 'limbs' | 'body', number>; parts: Record<'tips' | 'feelers' | 'eyes' | 'nose', number>; materials: Record<GameMaterialsKey, GameMaterialsGlow> };
}

/** The file as loaded (edited in place by the lab). */
export const gameMaterials_CONFIG = config as GameMaterialsConfig;

/** The material whose rocks take the CB's own colors. */
export const gameMaterials_PLAIN: GameMaterialsKey = 'silicon';

export function gameMaterials_id(key: GameMaterialsKey): number {
  return gameMaterials_LIST.indexOf(key);
}

/** The material of a rock, boulder or menhir; undefined for anything else. */
export function gameMaterials_of(thing: Pick<GameStateThing, 'type' | 'material'>): GameMaterialsKey | undefined {
  return gameMaterials_isRock(thingTypes_get(thing.type).key) ? gameMaterials_LIST[thing.material] : undefined;
}

/** Whether a type is a rock size (rock, boulder, menhir): only those carry a material of their own. */
export function gameMaterials_isRock(typeKey: string): boolean {
  return typeKey in gameMaterials_CONFIG.levels;
}

/** Whether a rock material comes in this size. */
export function gameMaterials_hasSize(rock: GameMaterialsRock, typeKey: string): boolean {
  const level = gameMaterials_CONFIG.levels[typeKey] ?? 0;
  return level >= rock.levels[0] && level <= rock.levels[1];
}

/** Every rock material, in LIST order. */
export function gameMaterials_rocks(): [GameMaterialsKey, GameMaterialsRock][] {
  return gameMaterials_LIST.map((key) => [key, gameMaterials_CONFIG.rocks[key]]);
}
