// @file The species of every CB's ecosystem as the game's species (decision 0086): same body, diet and home as in the ecology; what the ecology does not know (temper, speed) is rolled. Peoples come after them (lifeSpecies).
import { chronicleNames_people } from '../story/chronicleNames';
import { ecoBody_genome } from './ecoBody';
import { ecoPlace_make } from './ecoPlace';
import type { EcoSpecies } from './ecoSpecies';
import { ecoSpecies_make } from './ecoSpecies';
import { gameRandom_PURPOSE, gameRandom_range } from './gameRandom';
import type { LifeBiotaPlan } from './lifeBiotaPlan';
import { lifeBiotaPlan_make } from './lifeBiotaPlan';
import type { LifeSpeciesDef, LifeSpeciesReproduction } from './lifeSpecies';
import type { WorldSystem } from './worldSystem';

/** Populations are given for a planet of this many cells (lifePlace). */
const NORMAL_CELLS = 4002;
/** Its rolls stay apart from those of the story's species. */
const SALT = 5000;

const MEANS: Record<string, LifeSpeciesReproduction> = { runners: 'spread', seeds: 'seeds', spores: 'seeds', fruit: 'fruit', splitting: 'split', eggs: 'eggs', 'live birth': 'live' };

interface LifeNatureBody {
  body: number;
  species: EcoSpecies[];
  plans: LifeBiotaPlan[];
}

const cache = new WeakMap<WorldSystem, { bodies: LifeNatureBody[]; species: LifeSpeciesDef[] }>();

/** The ecosystem's species on a body ([] = no life there). */
export function lifeNature_of(system: WorldSystem, body: number): EcoSpecies[] {
  return lifeNature_make(system).bodies.find((b) => b.body === body)?.species ?? [];
}

/** All of a system's, body by body. The same list every time. */
export function lifeNature_species(system: WorldSystem): readonly LifeSpeciesDef[] {
  return lifeNature_make(system).species;
}

/** The body plan a species is drawn from (null: not of an ecosystem). */
export function lifeNature_plan(system: WorldSystem, species: LifeSpeciesDef): LifeBiotaPlan | null {
  const { nature } = species;
  return nature === undefined ? null : (lifeNature_make(system).bodies.find((b) => b.body === species.home)?.plans[nature] ?? null);
}

/** The names of the first `count` species of a system, in the order of lifeNature_species. */
export function lifeNature_names(seed: number, count: number): string[] {
  const names = new Set<string>();
  for (let index = 0; index < count; index++) {
    const roll = lifeNature_dice(seed, index);
    let name = '';
    do name = chronicleNames_people(roll).toLowerCase(); while (names.has(name));
    names.add(name);
  }
  return [...names];
}

function lifeNature_dice(seed: number, index: number): (min: number, max: number) => number {
  let counter = 0;
  return (min, max) => gameRandom_range(min, max, seed, SALT + index, ++counter, gameRandom_PURPOSE.species);
}

function lifeNature_make(system: WorldSystem): { bodies: LifeNatureBody[]; species: LifeSpeciesDef[] } {
  const known = cache.get(system);
  if (known) return known;
  const bodies: LifeNatureBody[] = [];
  const list: LifeSpeciesDef[] = [];
  const used = new Set<string>();
  for (const { index: body, kind } of system.bodies) {
    const place = kind === 'star' ? null : ecoPlace_make(system, body);
    if (!place) continue;
    const species = ecoSpecies_make(place);
    if (!species.length) continue;
    const plans = species.map((s) => lifeBiotaPlan_make(ecoBody_genome(s, species)));
    bodies.push({ body, species, plans });
    species.forEach((s, i) => list.push(lifeNature_def(system, body, s, plans[i], place.cells, list.length, used)));
  }
  const made = { bodies, species: list };
  cache.set(system, made);
  return made;
}

function lifeNature_def(system: WorldSystem, body: number, s: EcoSpecies, plan: LifeBiotaPlan, cells: number, index: number, used: Set<string>): LifeSpeciesDef {
  const lifeNature_roll = lifeNature_dice(system.seed, index);
  let name = '';
  do name = chronicleNames_people(lifeNature_roll).toLowerCase(); while (used.has(name));
  used.add(name);
  const [anger, empathy] = [s.rooted ? lifeNature_roll(0, 3) : lifeNature_roll(0, 7), lifeNature_roll(0, 7)];
  return {
    index, name, typeKey: `sp:${name}`, home: body, nature: s.id, units: s.body, tied: s.rooted,
    // Only peoples (the history's) use tools and speak.
    intelligence: Math.min(2, s.level),
    habitat: s.wet ? 'sea' : plan.locomotion === 'free' ? 'air' : 'land',
    diet: s.rooted ? 'sun' : s.step === 1 ? 'plants' : 'meat',
    anger, empathy, gregarity: s.gregarity, reproduction: MEANS[s.means] ?? 'eggs',
    // There are hundreds of them: none starts out hating the crew, but a few hunters of the worst temper (LIFE.md §13: the rest is learned).
    crewRelation: Math.max(s.step >= 2 && anger === 7 ? 5 : 6, Math.min(13, 7 + Math.trunc((empathy - anger) / 2) + lifeNature_roll(-2, 2))),
    moveEvery: s.rooted ? 0 : lifeNature_roll(4, 10), bite: s.step >= 2 ? lifeNature_roll(1, 3) : 1,
    population: Math.max(1, Math.trunc((s.start * NORMAL_CELLS) / cells)), visits: [], suited: [],
    assets: { dwellingSeed: 0, dwellingCount: 0, robotSeed: 0, shipSeed: 0, suitSeed: 0, domeSeed: 0 }, outposts: [],
    look: { shape: lifeNature_roll(0, 4), hue: ((system.bodies[body]?.hue ?? 0) + 60 + s.id * 47 + lifeNature_roll(0, 30)) % 360, size: plan.size, parts: 1, seed: s.seed },
  };
}
