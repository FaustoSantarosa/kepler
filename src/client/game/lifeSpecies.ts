// @file The run's species, as the story rolled them (biota and travel stages of the story graph): each placed on one body, with its genome (shape, habitat, diet, anger, empathy…).
//
// World creation order (LIFE.md §6, user 2026-12-22): the world first (worldSystem, worldBody), then the story's
// biota dice (how many species per body, tied or free, level, habitat, diet, temperament, reproduction), then travel
// (intelligent species visit other bodies; suits where the air is not like home). Here only the look is rolled, from
// lifeSpecies.config.json. Species become generated thing types (key "sp:<name>"), appended after the fixed types in
// species order, so the same seed gives the same type ids.
import { gameMaterials_LIST } from './gameMaterials';
import { gameRandom_PURPOSE, gameRandom_range } from './gameRandom';
import type { StoryTypesRun } from '../story/storyTypes';
import { lifeNature_species } from './lifeNature';
import { gameStoryPlan_all, gameStoryPlan_num, gameStoryPlan_text } from './gameStoryPlan';
import type { ThingTypesDef } from './thingTypes';
import { thingTypes_WEIGHT_FIXED, thingTypes_defaults, thingTypes_setGenerated } from './thingTypes';
import lookConfig from './lifeSpecies.config.json';
import type { WorldSystem } from './worldSystem';

export type LifeSpeciesHabitat = 'land' | 'sea' | 'air';
/** How it multiplies (lifeBirth): tied: spread (roots), seeds; free: split, eggs, live. */
export type LifeSpeciesReproduction = 'spread' | 'seeds' | 'fruit' | 'split' | 'eggs' | 'live';
/** sun = tied life (lives on light); plants = eats plants; meat = eats animals; all = both. */
export type LifeSpeciesDiet = 'sun' | 'plants' | 'meat' | 'all';

export interface LifeSpeciesDef {
  /** Index in the run's species list. */
  index: number;
  name: string;
  /** Thing type key: "sp:<name>". */
  typeKey: string;
  /** Body index of its home planet. */
  home: number;
  /** Its number in its home's ecosystem (lifeNature), which then feeds, breeds and moves it (gameNature); missing: a people that came from outside, or a flight without a past. */
  nature?: number;
  /** What one of an ecosystem is made of: units of each ingredient (ecoMatter_LIST: the nine materials, then gases and liquids). */
  units?: readonly number[];
  /** A people: the societies of the history that are of it (their entities), at home and on the bodies it visits. */
  societies?: number[];
  /** Rooted (a plant, whatever its level) or free. */
  tied: boolean;
  /** Level 1..3 (LIFE.md §13): remembers; also shares it in packs; also uses tools and speaks. */
  intelligence: number;
  habitat: LifeSpeciesHabitat;
  diet: LifeSpeciesDiet;
  /** 0..7: how much damage worsens its relations. */
  anger: number;
  /** 0..7: how much help and sharing improve them. */
  empathy: number;
  /** 0 solitary … 7 never leaves its kind: how strongly it seeks them, how close it starts (tied: grows) to them. */
  gregarity: number;
  reproduction: LifeSpeciesReproduction;
  /** Starting relation to the player crew, 0..14 (7 neutral), before difficulty and individual spread. */
  crewRelation: number;
  /** Acts once every `moveEvery` ticks (and hops on every second act); 0 for tied life. */
  moveEvery: number;
  /** Hit damage when it attacks. */
  bite: number;
  /** Individuals on its home planet (normal planet size). */
  population: number;
  /** Bodies it visits (high intelligence only), and whether it wears suits there (air unlike home). */
  visits: number[];
  suited: boolean[];
  /** Its models (story assets, 0 = none): dwellings and how many on its home body; robot, ship, suit, off-planet dome seeds. */
  assets: { dwellingSeed: number; dwellingCount: number; robotSeed: number; shipSeed: number; suitSeed: number; domeSeed: number };
  /** Bodies where it keeps an off-planet dome (story `outpost`). */
  outposts: number[];
  /** Renderer look numbers (renderSpecies): shape 0..4, hue 0..359, size in 1/100 world units, solids it is made of, seed of their arrangement. */
  look: { shape: number; hue: number; size: number; parts: number; seed: number };
}

export const lifeSpecies_TUNING = {
  /** Visitors of a species on a body it visits (the story's `visitors` fact when set). */
  visitorsPerPlanet: 3,
} as const;

/** Look ranges ([min, max]): body shapes for tied and free life, size (1/100 world units) and number of solids per level, and the hue shift from the planet's hue. Tuned in the parametric lab. */
export const lifeSpecies_LOOK = lookConfig as unknown as LifeSpeciesLookConfig;

export type LifeSpeciesRange = [number, number];
export interface LifeSpeciesLookLevel {
  size: LifeSpeciesRange;
  parts: LifeSpeciesRange;
}
export interface LifeSpeciesLookConfig {
  tied: { shape: LifeSpeciesRange };
  free: { shape: LifeSpeciesRange };
  level1: LifeSpeciesLookLevel;
  level2: LifeSpeciesLookLevel;
  level3: LifeSpeciesLookLevel;
  hueShift: LifeSpeciesRange;
}

const HABITATS: readonly LifeSpeciesHabitat[] = ['land', 'sea', 'air'];
const REPRODUCTIONS: readonly LifeSpeciesReproduction[] = ['spread', 'seeds', 'split', 'eggs', 'live'];
const DIETS: readonly LifeSpeciesDiet[] = ['sun', 'plants', 'meat', 'all'];

/** Everything alive in the run: the ecosystems' species, native peoples among them, then who came from outside (same seed and past → same list). */
export function lifeSpecies_all(run: StoryTypesRun, system: WorldSystem): LifeSpeciesDef[] {
  const nature = [...lifeNature_species(system)];
  const others: LifeSpeciesDef[] = [];
  const peoples = gameStoryPlan_all(run, 'species');
  lifeSpecies_generate(run, system, nature).forEach((people, i) => {
    // A native people is one of its ecosystem's species: that body and that way of life, and what the history made of it.
    const at = peoples[i].facts.nature === undefined ? -1 : nature.findIndex((s) => s.home === people.home && s.nature === gameStoryPlan_num(peoples[i], 'nature'));
    if (at < 0) return void others.push({ ...people, index: nature.length + others.length });
    const { name, typeKey, intelligence, anger, empathy, crewRelation, visits, suited, assets, outposts, societies } = people;
    nature[at] = { ...nature[at], name, typeKey, intelligence, anger, empathy, crewRelation, visits, suited, assets, outposts, societies };
  });
  return [...nature, ...others];
}

/** The species of a story, numbered after those of `before`. */
export function lifeSpecies_generate(run: StoryTypesRun, system: WorldSystem, before: readonly LifeSpeciesDef[] = []): LifeSpeciesDef[] {
  const seed = run.seed;
  const used = new Set<string>(before.map((s) => s.name));
  const visits = gameStoryPlan_all(run, 'visit');
  return gameStoryPlan_all(run, 'species').map((entity, index) => {
    let counter = 0;
    const lifeSpecies_roll = (min: number, max: number): number => gameRandom_range(min, max, seed, index, ++counter, gameRandom_PURPOSE.species);
    const lifeSpecies_num = (fact: string) => gameStoryPlan_num(entity, fact);
    let name = gameStoryPlan_text(entity, 'name').toLowerCase() || `species${index}`;
    for (let k = 2; used.has(name); k++) name = `${name.replace(/\d+$/, '')}${k}`;
    used.add(name);
    const home = gameStoryPlan_num(entity.parent, 'bodyIndex');
    const intelligence = lifeSpecies_num('intelligence') || 1;
    const tied = lifeSpecies_num('tied') === 1;
    const habitat = HABITATS.find((h) => h === gameStoryPlan_text(entity, 'habitat')) ?? 'land';
    const diet = DIETS.find((d) => d === gameStoryPlan_text(entity, 'diet')) ?? (tied ? 'sun' : 'plants');
    const mine = visits.filter((v) => v.parent === entity);
    const outposts = mine.filter((v) => gameStoryPlan_text(v, 'outpost') === 'dome');
    return {
      index: before.length + index,
      name,
      typeKey: `sp:${name}`,
      home,
      tied,
      intelligence,
      habitat,
      diet,
      anger: lifeSpecies_num('anger'),
      empathy: lifeSpecies_num('empathy'),
      gregarity: lifeSpecies_num('gregarity'),
      reproduction: REPRODUCTIONS.find((r) => r === gameStoryPlan_text(entity, 'reproduction')) ?? (tied ? 'spread' : 'eggs'),
      crewRelation: lifeSpecies_num('crewRelation') || 7,
      moveEvery: lifeSpecies_num('moveEvery'),
      bite: Math.max(1, lifeSpecies_num('bite')),
      population: Math.max(1, lifeSpecies_num('population')),
      visits: mine.map((v) => gameStoryPlan_num(v.target, 'bodyIndex')),
      suited: mine.map((v) => gameStoryPlan_num(v, 'suited') === 1),
      assets: {
        dwellingSeed: lifeSpecies_num('dwellingSeed'), dwellingCount: lifeSpecies_num('dwellingCount'), robotSeed: lifeSpecies_num('robotSeed'),
        shipSeed: lifeSpecies_num('shipSeed'), suitSeed: lifeSpecies_num('suitSeed'), domeSeed: lifeSpecies_num('domeSeed'),
      },
      outposts: outposts.map((v) => gameStoryPlan_num(v.target, 'bodyIndex')),
      ...(entity.facts.chronicle === undefined ? {} : { societies: [entity, ...mine].map((e) => gameStoryPlan_num(e, 'chronicle')) }),
      look: lifeSpecies_look(tied, intelligence, system.bodies[home]?.hue ?? 0, lifeSpecies_roll),
    };
  });
}

/** A look from its ranges. A fixed range (min = max) uses no roll, so the other species keep their numbers. */
function lifeSpecies_look(tied: boolean, level: number, planetHue: number, roll: (min: number, max: number) => number): LifeSpeciesDef['look'] {
  const lifeSpecies_in = (range: LifeSpeciesRange) => (range[0] === range[1] ? range[0] : roll(range[0], range[1]));
  const C = lifeSpecies_LOOK;
  const r = level >= 3 ? C.level3 : level === 2 ? C.level2 : C.level1;
  const shape = lifeSpecies_in(tied ? C.tied.shape : C.free.shape);
  const hue = (planetHue + roll(lifeSpecies_LOOK.hueShift[0], lifeSpecies_LOOK.hueShift[1])) % 360;
  return { shape, hue, size: lifeSpecies_in(r.size), parts: lifeSpecies_in(r.parts), seed: roll(1, 999999) };
}

/** Thing types for the species (in species order), registered as the run's generated types. */
export function lifeSpecies_register(list: readonly LifeSpeciesDef[]): void {
  thingTypes_setGenerated(list.map(lifeSpecies_type));
}

export function lifeSpecies_type(species: LifeSpeciesDef): ThingTypesDef {
  const plant = species.tied;
  const size = species.look.size; // 1/100 world units
  return {
    ...thingTypes_defaults(),
    key: species.typeKey,
    intelligence: species.intelligence,
    tied: plant,
    maxHealth: plant ? 2 + Math.floor(size / 25) : 3 + Math.floor(size / 15),
    height: Math.max(16, Math.floor((size * 64) / 100)),
    standable: plant && size < 40,
    // Plants are rooted (never move, like trees); animals weigh 2..5 by size (astronaut 3).
    weight: plant ? thingTypes_WEIGHT_FIXED : Math.min(6, 1 + Math.floor(size / 25)),
    size: size < 40 ? 'small' : size < 70 ? 'normal' : 'large',
    heldAction: plant ? 'eat' : 'hit',
    turnSteps: 12,
    floats: false, // sea life swims at its depth (lifeBrain), it does not float up
    deathResult: plant ? (species.anger > 4 ? 'redBerry' : 'fruit') : '', // an animal leaves its raw matter (gameRules_leftover)
    deathCount: 1,
    hitDamage: species.bite,
    // One of an ecosystem: its solids there. Any other life is carbon, more of it the bigger it is; what moves has some sodium, what bites iron.
    composition: species.units ? Object.fromEntries(gameMaterials_LIST.map((key, i) => [key, species.units![i]])) : { carbon: 1 + Math.floor(size / 40), ...(plant ? {} : { sodium: 1 }), ...(species.bite > 1 ? { iron: 1 } : {}) },
    feeding: plant ? 200 + size * 4 : 0,
    healing: plant && species.anger > 5 ? -1 : 0,
  };
}

/** How it gets around, which decides its body plan. */
export function lifeSpecies_moves(species: LifeSpeciesDef): 'tied' | 'walker' | 'flyer' | 'swimmer' {
  if (species.tied) return 'tied';
  return species.habitat === 'air' ? 'flyer' : species.habitat === 'sea' ? 'swimmer' : 'walker';
}
