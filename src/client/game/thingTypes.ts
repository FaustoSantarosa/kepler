// @file The fixed thing types (astronaut, rock, dust, tank…): one row of numbers each. Every behavior is a parameter here.
//
// Generated types (this run's species) are added after the fixed ones at flight start (see lifeSpecies.ts).
// Ids are positions in the table: never reorder, only append (saves store type ids).

import { config_WADE } from '../../shared/config';
import type { GameMaterialsKey } from './gameMaterials';

export type ThingTypesSize = 'large' | 'normal' | 'small';
export type ThingTypesHeldAction = 'none' | 'hit' | 'store' | 'pack' | 'eat' | 'use';

export interface ThingTypesDef {
  key: string;
  /** Level (LIFE.md §13): 0 inert or no memory, 1 remembers what others did to it, 2 also shares it in packs, 3 also uses tools and speaks. */
  intelligence: number;
  /** Rooted life (a plant, whatever its level); false = free, or not alive. */
  tied: boolean;
  maxHealth: number;
  /** Height for stacking, in z units (32 per Z step, 256 per layer; see config_Z_UNITS_PER_STEP). */
  height: number;
  /** Can be stood on (dust, rock). false = blocks the cell (tree, menhir). */
  standable: boolean;
  /**
   * Weight for pushing, 0..7 (gamePush): a mover at least as heavy as what it walks into pushes it one cell.
   * 7 (thingTypes_WEIGHT_FIXED) never moves; hit by a mover of weight 7 it breaks (turns into its death result).
   */
  weight: number;
  size: ThingTypesSize;
  hands: 1 | 2;
  heldAction: ThingTypesHeldAction;
  /** Rotation steps: players 24, everything else 12 (QUESTIONS 7). */
  turnSteps: 12 | 24;
  /** Floats on water (light things) or sinks. */
  floats: boolean;
  /** What it becomes at health 0 ('' = nothing), and how many. What is left of its composition falls as raw rocks (gameRules_kill). */
  deathResult: string;
  deathCount: number;
  /** Damage a hit with it deals (when held or thrown). */
  hitDamage: number;
  /**
   * Units of each raw material it is made of (gameComposition). None here for what works its own out (rocks, robots and
   * their parts) and for what is less than a unit of anything: dust, bubbles, sparks.
   */
  composition: Partial<Record<GameMaterialsKey, number>>;
  /** When eaten without a helmet: feeding gained, health change (negative = toxic). */
  feeding: number;
  healing: number;
  /** Rings of cells around its cell it also covers (0 = one cell; 1 = + first ring; 2 = + two rings). */
  footprint: number;
  /** Counts as a breathable place: a ship while its life support works, anything else at half health or more (gameSuit_airtight). */
  breathable: boolean;
  /** For bubbles: the element they carry. */
  element: '' | 'oxygen' | 'methane' | 'co2' | 'water';
}

const DEFAULTS: ThingTypesDef = {
  key: '', intelligence: 0, tied: false, maxHealth: 3, height: 16, standable: true, weight: 1, size: 'normal', hands: 1, heldAction: 'hit', turnSteps: 12,
  floats: false, deathResult: '', deathCount: 0, hitDamage: 1, composition: {}, feeding: 0, healing: 0, footprint: 0, breathable: false, element: '',
};

function thingTypes_def(fields: Partial<ThingTypesDef> & { key: string }): ThingTypesDef {
  return { ...DEFAULTS, ...fields };
}

/** Weight of things that never move (trees, menhirs, ships, the base). */
export const thingTypes_WEIGHT_FIXED = 7;

/** The fixed types. Index = type id. Index 0 is "nothing". */
export const thingTypes_FIXED: readonly ThingTypesDef[] = [
  thingTypes_def({ key: 'none', weight: 0, maxHealth: 0, height: 0 }),
  thingTypes_def({ key: 'astronaut', composition: { carbon: 3, sodium: 1 }, weight: 3, intelligence: 3, maxHealth: 15, height: 102, standable: false, size: 'large', turnSteps: 24, hitDamage: 1 }),
  thingTypes_def({ key: 'rock', maxHealth: 9, height: 16, hitDamage: 3 }),
  thingTypes_def({ key: 'boulder', weight: 3, maxHealth: 15, height: 48, size: 'large', deathResult: 'rock', deathCount: 2 }),
  thingTypes_def({ key: 'tree', composition: { carbon: 2 }, weight: 7, intelligence: 1, tied: true, maxHealth: 6, height: 160, standable: false, size: 'large', deathResult: 'wood', deathCount: 2 }),
  thingTypes_def({ key: 'menhir', weight: 7, maxHealth: 15, height: 140, standable: false, size: 'large', deathResult: 'boulder', deathCount: 1 }),
  // Not in the game for now (user 2026-12-27): nothing makes it, what breaks stops at raw matter. Its row stays: ids are places in this list, and old saves have some.
  thingTypes_def({ key: 'dust', weight: 0, maxHealth: 1, height: 8, size: 'small', heldAction: 'store', hitDamage: 0 }),
  thingTypes_def({ key: 'tank', composition: { iron: 3, carbon: 1 }, maxHealth: 6, height: 20, heldAction: 'pack', hitDamage: 1 }),
  // Not in the game for now (user 2026-12-27): nothing places it; its type and model are kept.
  thingTypes_def({ key: 'ductTape', composition: { carbon: 1 }, weight: 0, maxHealth: 1, height: 4, size: 'small', heldAction: 'none', hitDamage: 0, floats: true }),
  thingTypes_def({ key: 'helmet', composition: { iron: 1, silicon: 1, copper: 1, lithium: 1 }, maxHealth: 6, height: 16, heldAction: 'use', hitDamage: 1 }),
  thingTypes_def({ key: 'backpack', composition: { carbon: 2 }, maxHealth: 6, height: 20, heldAction: 'pack', hitDamage: 0 }),
  thingTypes_def({ key: 'battery', composition: { iron: 1, lithium: 1 }, weight: 0, maxHealth: 3, height: 8, size: 'small', heldAction: 'store', hitDamage: 1 }),
  thingTypes_def({ key: 'fruit', composition: { carbon: 1 }, weight: 0, maxHealth: 1, height: 20, size: 'small', heldAction: 'eat', hitDamage: 0, feeding: 4, floats: true }),
  thingTypes_def({ key: 'redBerry', composition: { carbon: 1 }, weight: 0, maxHealth: 1, height: 6, size: 'small', heldAction: 'eat', hitDamage: 0, feeding: 1, healing: -3, floats: true }),
  thingTypes_def({ key: 'healRoot', composition: { carbon: 1 }, weight: 0, maxHealth: 1, height: 8, size: 'small', heldAction: 'eat', hitDamage: 0, feeding: 2, healing: 3 }),
  thingTypes_def({ key: 'oxygenBubble', weight: 0, maxHealth: 1, height: 32, standable: false, size: 'large', hitDamage: 0, floats: true, element: 'oxygen' }),
  thingTypes_def({ key: 'copper', composition: { copper: 1 }, maxHealth: 9, height: 12, hitDamage: 2 }),
  thingTypes_def({ key: 'ship', composition: { iron: 12, silicon: 6, carbon: 6, copper: 4, nickel: 4, lithium: 3, sulfur: 2 }, weight: 7, maxHealth: 15, height: 200, standable: false, size: 'large', footprint: 2, breathable: true }),
  thingTypes_def({ key: 'wood', composition: { carbon: 1 }, maxHealth: 3, height: 8, hands: 1, hitDamage: 2, floats: true }),
  thingTypes_def({ key: 'spark', weight: 0, maxHealth: 1, height: 4, size: 'small', heldAction: 'none', hitDamage: 0 }),
  thingTypes_def({ key: 'torch', composition: { carbon: 1 }, maxHealth: 9, height: 16, heldAction: 'use', hitDamage: 2 }),
  thingTypes_def({ key: 'jetpack', composition: { iron: 2, copper: 1, sulfur: 1 }, maxHealth: 6, height: 20, heldAction: 'pack', hitDamage: 1 }),
  thingTypes_def({ key: 'beam', composition: { carbon: 2 }, weight: 2, maxHealth: 9, height: 12, hands: 2, hitDamage: 4 }),
  thingTypes_def({ key: 'robot', weight: 3, intelligence: 3, maxHealth: 12, height: 128, standable: false, size: 'large', turnSteps: 12 }),
  // A tuft of leaves. Life, but inert like a rock (intelligence 0): it does not grow or spread; wind is drawn only.
  thingTypes_def({ key: 'grass', composition: { carbon: 1 }, weight: 0, maxHealth: 1, height: 4, size: 'small', hitDamage: 0, floats: true }),
  // The colony's dome and another crew's ship (phase 10): breathable. A ship's health never changes: it has four systems instead (gameShipDevices).
  thingTypes_def({ key: 'base', composition: { iron: 8, silicon: 8, carbon: 6, sodium: 2 }, weight: 7, maxHealth: 15, height: 150, standable: false, size: 'large', footprint: 2, breathable: true, deathResult: 'beam', deathCount: 3 }),
  thingTypes_def({ key: 'otherShip', composition: { iron: 12, silicon: 6, carbon: 6, copper: 4, nickel: 4, lithium: 3, sulfur: 2 }, weight: 7, maxHealth: 15, height: 200, standable: false, size: 'large', footprint: 2, breathable: true }),
  // Another mission's robot or an alien species' (decision 0025): lives as the crew's does, and repairs its own mission's ship (gameRobotMend).
  thingTypes_def({ key: 'otherRobot', weight: 3, maxHealth: 12, height: 128, standable: false, size: 'large', turnSteps: 12 }),
  // An alien species' home (decision 0025): thing.species = its models' group (gameCast_ALIEN + species index).
  thingTypes_def({ key: 'dwelling', composition: { silicon: 5, carbon: 5, sulfur: 1 }, weight: 7, maxHealth: 12, height: 140, standable: false, size: 'large', footprint: 1, deathResult: 'wood', deathCount: 2 }),
  // A species' egg (lifeBirth): thing.species = its group, value = the tick it hatches.
  thingTypes_def({ key: 'egg', composition: { carbon: 1 }, weight: 0, maxHealth: 2, height: 10, size: 'small', heldAction: 'eat', hitDamage: 0, feeding: 3 }),
  // A loose robot part, lost in a crash or to blows, or crafted (gameCrashRobot, gameRobotBreak, gameRobotCraft): species = that robot's group, value = which part (the n-th it would lose).
  thingTypes_def({ key: 'robotPart', weight: 1, maxHealth: 6, height: 38, hitDamage: 2 }),
  // Something that tells a part of the history by itself (placeholder for black boxes, paintings, carvings, layers of the ground… gameTales): value = which teller.
  thingTypes_def({ key: 'record', composition: { silicon: 2, iron: 1 }, weight: thingTypes_WEIGHT_FIXED, maxHealth: 12, height: 60, size: 'normal' }),
  // Weapons (gameWeapons, decision 0126): peoples carry them, robots make them. A staff never hurts.
  thingTypes_def({ key: 'axe', composition: { iron: 1, carbon: 1 }, maxHealth: 9, height: 8, hitDamage: 4 }),
  thingTypes_def({ key: 'sword', composition: { iron: 2 }, maxHealth: 9, height: 6, hitDamage: 5 }),
  thingTypes_def({ key: 'lance', composition: { iron: 1, carbon: 1 }, maxHealth: 9, height: 6, hitDamage: 4 }),
  thingTypes_def({ key: 'blaster', composition: { iron: 1, copper: 1, lithium: 1 }, maxHealth: 6, height: 8, hitDamage: 3 }),
  thingTypes_def({ key: 'saber', composition: { copper: 1, silicon: 1, lithium: 1 }, maxHealth: 6, height: 6, hitDamage: 7 }),
  thingTypes_def({ key: 'staff', composition: { carbon: 1 }, maxHealth: 9, height: 8, hitDamage: 0 }),
];

let table: ThingTypesDef[] = [...thingTypes_FIXED];
let idByKey = new Map<string, number>(table.map((def, id) => [def.key, id]));

/** The definition of a type id (generated types included). Unknown ids get "none". */
export function thingTypes_get(typeId: number): ThingTypesDef {
  return table[typeId] ?? table[0];
}

/** Whether a thing walks by itself: an astronaut, a robot, an animal. */
function thingTypes_walks(def: ThingTypesDef): boolean {
  return !def.tied && (def.intelligence > 0 || def.key === 'otherRobot');
}

/** Whether a walker goes through that thing as if it were not there, feet on the ground: low plants, and small animals under who is taller. */
export function thingTypes_wades(walker: ThingTypesDef, other: ThingTypesDef): boolean {
  if (!thingTypes_walks(walker)) return false;
  if (other.tied) return other.height <= config_WADE.plant;
  return other.height <= config_WADE.animal && walker.height > config_WADE.animal && thingTypes_walks(other);
}

/** Type id by key; 0 when unknown. */
export function thingTypes_id(key: string): number {
  return idByKey.get(key) ?? 0;
}

/** A type generated for this run (a species), not one of the fixed ones. */
export function thingTypes_isGenerated(typeId: number): boolean {
  return typeId >= thingTypes_FIXED.length && typeId < table.length;
}

export function thingTypes_count(): number {
  return table.length;
}

/** Replaces the generated types (call at flight start / after loading). The fixed ones stay first. */
export function thingTypes_setGenerated(defs: readonly ThingTypesDef[]): void {
  table = [...thingTypes_FIXED, ...defs];
  idByKey = new Map(table.map((def, id) => [def.key, id]));
}

/** A copy of the defaults, to build generated types. */
export function thingTypes_defaults(): ThingTypesDef {
  return { ...DEFAULTS };
}
