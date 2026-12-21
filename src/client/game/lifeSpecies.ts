// @file The run's species from the seed: each placed on one planet, with its genome (shape, habitat, diet, anger, empathy…).
//
// World creation order (LIFE.md §6): planets first (worldSystem), then species, each on one planet; high-intelligence
// species may visit other planets (they wear suits where the air is not like home). Species become generated thing
// types (key "sp:<name>"), appended after the fixed types in species order, so the same seed gives the same type ids.
// Every number here is a tunable parameter (lifeSpecies_TUNING).
import { gameRandom_PURPOSE, gameRandom_range } from './gameRandom';
import type { ThingTypesDef } from './thingTypes';
import { thingTypes_WEIGHT_FIXED, thingTypes_defaults, thingTypes_setGenerated } from './thingTypes';
import lookConfig from './lifeSpecies.config.json';
import type { WorldBodyGame } from './worldBodyGame';
import { worldBodyGame_of } from './worldBodyGame';
import type { WorldSystem } from './worldSystem';

export type LifeSpeciesHabitat = 'land' | 'sea' | 'air';
/** sun = a plant (lives on light); plants = eats plants; meat = eats animals; all = both. */
export type LifeSpeciesDiet = 'sun' | 'plants' | 'meat' | 'all';

export interface LifeSpeciesDef {
  /** Index in the run's species list. */
  index: number;
  name: string;
  /** Thing type key: "sp:<name>". */
  typeKey: string;
  /** Body index of its home planet. */
  home: number;
  intelligence: number;
  habitat: LifeSpeciesHabitat;
  diet: LifeSpeciesDiet;
  /** 0..7: how much damage worsens its relations. */
  anger: number;
  /** 0..7: how much help and sharing improve them. */
  empathy: number;
  /** Starting relation to the player crew, 0..14 (7 neutral), before difficulty and individual spread. */
  crewRelation: number;
  /** Hops once every `moveEvery` ticks when it moves. */
  moveEvery: number;
  /** Hit damage when it attacks. */
  bite: number;
  /** Individuals on its home planet (normal planet size). */
  population: number;
  /** Bodies it visits (high intelligence only). */
  visits: number[];
  /** Renderer look numbers: shape 0..4 (see renderShapes), hue 0..359, size in 1/100 world units. */
  look: { shape: number; hue: number; size: number };
}

export const lifeSpecies_TUNING = {
  maxSpeciesPerPlanet: 20,
  /** High-intelligence species in the whole game, humans and robots included (2 already). */
  maxHighIntelligence: 4,
  fixedHighIntelligence: 2,
  /** Percent chance a high-intelligence species visits each other planet with air. */
  visitChance: 25,
  visitorsPerPlanet: 3,
} as const;

/** Look ranges ([min, max]) per kind of species (shape 0..4, size in 1/100 world units) and the hue shift from the planet's hue. Tuned in the parametric lab. */
export const lifeSpecies_LOOK = lookConfig as unknown as LifeSpeciesLookConfig;

export type LifeSpeciesRange = [number, number];
export interface LifeSpeciesLookRanges {
  shape: LifeSpeciesRange;
  size: LifeSpeciesRange;
}
export interface LifeSpeciesLookConfig {
  plant: LifeSpeciesLookRanges;
  animal: LifeSpeciesLookRanges;
  high: LifeSpeciesLookRanges;
  hueShift: LifeSpeciesRange;
}

const SYLLABLES = ['ka', 'zu', 'mo', 'ri', 'tel', 'vo', 'xa', 'nu', 'qui', 'or', 'pa', 'lim', 'sha', 'dro', 'ek', 'yu', 'bra', 'fi'];

/** All species of the run (same seed → same list). */
export function lifeSpecies_generate(seed: number, system: WorldSystem): LifeSpeciesDef[] {
  const list: LifeSpeciesDef[] = [];
  let counter = 0;
  const lifeSpecies_roll = (min: number, max: number): number => gameRandom_range(min, max, seed, 0, ++counter, gameRandom_PURPOSE.species);
  let highLeft = lifeSpecies_TUNING.maxHighIntelligence - lifeSpecies_TUNING.fixedHighIntelligence;
  const used = new Set<string>();

  for (const body of system.bodies) {
    const world = worldBodyGame_of(system, body.index);
    if (!world) continue;
    /** Sea life lives in water, methane or ammonia, not in lava. */
    const sea = world.liquid === 'lava' ? 0 : world.seaPercent;
    const count = Math.min(lifeSpecies_TUNING.maxSpeciesPerPlanet, lifeSpecies_richness(world, sea, lifeSpecies_roll(0, 4)));
    for (let i = 0; i < count; i++) {
      let name = '';
      do {
        name = '';
        const parts = lifeSpecies_roll(2, 3);
        for (let p = 0; p < parts; p++) name += SYLLABLES[lifeSpecies_roll(0, SYLLABLES.length - 1)];
      } while (used.has(name));
      used.add(name);

      const isPlant = i < Math.ceil(count / 2);
      let intelligence = isPlant ? 1 : 2;
      if (!isPlant && highLeft > 0 && world.breathable && lifeSpecies_roll(0, 99) < 12) {
        intelligence = 3;
        highLeft--;
      }
      const habitat: LifeSpeciesHabitat =
        sea > 0 && lifeSpecies_roll(0, 99) < sea ? 'sea' : !isPlant && lifeSpecies_roll(0, 99) < 20 ? 'air' : 'land';
      const diet: LifeSpeciesDiet = isPlant ? 'sun' : (['plants', 'plants', 'meat', 'all'] as const)[lifeSpecies_roll(0, 3)];
      const anger = lifeSpecies_roll(0, 7);
      const empathy = lifeSpecies_roll(0, 7);
      list.push({
        index: list.length,
        name,
        typeKey: `sp:${name}`,
        home: body.index,
        intelligence,
        habitat,
        diet,
        anger,
        empathy,
        crewRelation: Math.max(1, Math.min(13, 7 + Math.floor((empathy - anger) / 2) + lifeSpecies_roll(-2, 2))),
        moveEvery: isPlant ? 0 : lifeSpecies_roll(3, 10),
        bite: diet === 'meat' || diet === 'all' ? lifeSpecies_roll(1, 3) : 1,
        population: isPlant ? lifeSpecies_roll(20, 50) : lifeSpecies_roll(4, 12),
        visits: [],
        look: lifeSpecies_look(isPlant ? lifeSpecies_LOOK.plant : intelligence === 3 ? lifeSpecies_LOOK.high : lifeSpecies_LOOK.animal, body.hue, lifeSpecies_roll),
      });
    }
  }

  // High-intelligence species may visit other planets.
  for (const species of list) {
    if (species.intelligence !== 3) continue;
    for (const body of system.bodies) {
      if (body.kind === 'star' || body.index === species.home) continue;
      if (lifeSpecies_roll(0, 99) < lifeSpecies_TUNING.visitChance) species.visits.push(body.index);
    }
  }
  return list;
}

/** A look from its ranges. A fixed range (min = max) uses no roll, so the other species keep their numbers. */
function lifeSpecies_look(r: LifeSpeciesLookRanges, planetHue: number, roll: (min: number, max: number) => number): LifeSpeciesDef['look'] {
  const lifeSpecies_in = (range: LifeSpeciesRange) => (range[0] === range[1] ? range[0] : roll(range[0], range[1]));
  const shape = lifeSpecies_in(r.shape);
  const hue = (planetHue + roll(lifeSpecies_LOOK.hueShift[0], lifeSpecies_LOOK.hueShift[1])) % 360;
  return { shape, hue, size: lifeSpecies_in(r.size) };
}

/** Thing types for the species (in species order), registered as the run's generated types. */
export function lifeSpecies_register(list: readonly LifeSpeciesDef[]): void {
  thingTypes_setGenerated(list.map(lifeSpecies_type));
}

export function lifeSpecies_type(species: LifeSpeciesDef): ThingTypesDef {
  const plant = species.intelligence === 1;
  const size = species.look.size; // 1/100 world units
  return {
    ...thingTypes_defaults(),
    key: species.typeKey,
    intelligence: species.intelligence,
    maxHealth: plant ? 2 + Math.floor(size / 25) : 3 + Math.floor(size / 15),
    height: Math.max(16, Math.floor((size * 64) / 100)),
    standable: plant && size < 40,
    // Plants are rooted (never move, like trees); animals weigh 2..5 by size (astronaut 3).
    weight: plant ? thingTypes_WEIGHT_FIXED : Math.min(6, 1 + Math.floor(size / 25)),
    size: size < 40 ? 'small' : size < 70 ? 'normal' : 'large',
    heldAction: plant ? 'eat' : 'hit',
    turnSteps: 12,
    floats: false, // sea life swims at its depth (lifeBrain), it does not float up
    deathResult: plant ? (species.anger > 4 ? 'redBerry' : 'fruit') : 'dust',
    deathCount: 1,
    hitDamage: species.bite,
    feeding: plant ? 200 + size * 4 : 0,
    healing: plant && species.anger > 5 ? -1 : 0,
  };
}

/** How many species a body holds: none without air or with a harsh climate; more with oxygen, sea and mild weather. */
function lifeSpecies_richness(body: WorldBodyGame, sea: number, roll: number): number {
  if (body.air === 'none') return 0;
  if (body.temperature < -40 || body.temperature > 70) return 0;
  let count = 3 + roll;
  if (body.breathable) count += 6;
  if (sea > 0) count += 3;
  if (body.temperature > 0 && body.temperature < 35) count += 4;
  return count;
}
