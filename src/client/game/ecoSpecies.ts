// @file An ecosystem's species, made after their celestial body: food webs whose waste feeds their own plants, so that the materials close in a circle (ECOLOGY.md §3).
//
// A web lives in one home (dry land, a sea, a cave). A rooted species is eaten by an animal, that one by the next, and
// so on; each body is its own material plus some waste its eater cannot use. The rooted species eats everything its web
// leaves (waste, and the dead of any step): nothing stays locked in when a species dies out. Twins share a body and a diet, but one likes it
// warmer and the other colder, and other airs: one has its good time while the other has its bad one.
import { ecoMatter_COUNT, ecoMatter_LIST, ecoMatter_LIQUIDS, ecoMatter_GASES, ecoMatter_NONE, ecoMatter_SOLIDS } from './ecoMatter';
import type { EcoBreedMeans } from './ecoBreed';
import { ecoBreed_ANIMAL, ecoBreed_ROOTED } from './ecoBreed';
import { ecoEase_AIR } from './ecoEase';
import type { EcoFolk } from './ecoFolk';
import { ecoGut_passes } from './ecoGut';
import type { EcoPlace } from './ecoPlace';
import { ecoPlace_year } from './ecoPlace';
import type { EcoRulesRange } from './ecoRules';
import { ecoRules_CONFIG } from './ecoRules';
import { gameMaterials_id } from './gameMaterials';
import { gameMaterialsCb_of } from './gameMaterialsCb';
import { gameRandom_PURPOSE, gameRandom_range } from './gameRandom';

export interface EcoSpecies {
  id: number;
  rooted: boolean;
  /** Which web it is of, and its step in it (0 = rooted). */
  web: number;
  step: number;
  /** The species it shares its place in the web with, or -1. */
  twin: number;
  level: 1 | 2 | 3;
  /** Units of each ingredient in one body, and how many in all. */
  body: number[];
  units: number;
  /** What it eats: 1 for each ingredient it keeps. */
  diet: Uint8Array;
  /** Its solid ones. */
  solids: number[];
  /** The biggest body it can eat, in units, and which species that makes its food (1, by id). */
  digest: number;
  /** Steps from eating to excreting what it cannot use (ecoGut). */
  passes: number;
  eats: Uint8Array;
  /** Where it lives: a zone, dry or under its sea, and the temperatures it bears. */
  zone: number;
  wet: number;
  /** Its patch (EcoPlace.part); only land animals leave it, over the ice. */
  part: number;
  /** Those of one realm may meet: the same patch, or lands that ice joins at some time of the year. */
  realm: number;
  warm: [number, number];
  /** How far food goes, %: 100, less for one that bears more than its species, more for one that bears less (ecoVariant). */
  pace: number;
  /** What each air or liquid around it is to it (ecoEase_AIR; the last place: none). */
  airs: Uint8Array;
  /** The most energy it holds: hunters go longer without a meal. */
  stomach: number;
  /** How long it lives (steps), how much it looks for its own kind (0–7), the biggest pack (1 = lives alone), and how many there are at first. */
  life: number;
  gregarity: number;
  pack: number;
  /** Whether it hits back when hunted, and stands against hunters with its pack. */
  brave: boolean;
  /** How it has children: from one parent or two, how many at once, whether the grown look after them, and how many eggs or seeds sleep long (%). */
  means: EcoBreedMeans;
  parents: 1 | 2;
  litter: number;
  care: boolean;
  /** Whether it hibernates through hunger, cold, heat and bad air (those without eggs, whose eggs would wait instead). */
  hibernates: boolean;
  sleep: number;
  start: number;
  /** Seed of its looks. */
  seed: number;
  /** The society it is (ecoFolk), and the species without what that society knows and has. */
  folk: EcoFolk | null;
  bare: EcoSpecies | null;
}

interface EcoSpeciesHome {
  zone: number;
  wet: number;
  part: number;
  nodes: number[];
}

type Dice = (range: EcoRulesRange) => number;

/** The homes with room for a web, biggest first. */
function ecoSpecies_homes(place: EcoPlace): EcoSpeciesHome[] {
  const homes = new Map<number, EcoSpeciesHome>();
  for (let node = 0; node < place.zone.length; node++) {
    const zone = place.zone[node];
    if (zone < 0) continue;
    const key = place.part[node];
    const home = homes.get(key) ?? { zone, wet: place.wet[node], part: key, nodes: [] };
    home.nodes.push(node);
    homes.set(key, home);
  }
  return [...homes.values()].filter((h) => h.nodes.length >= ecoRules_CONFIG.web.leastCells).sort((a, b) => b.nodes.length - a.nodes.length || a.part - b.part);
}

/** A window of temperatures round the one that `percent` of the home's cells stay under. */
function ecoSpecies_window(sorted: readonly number[], percent: number, width: number): [number, number] {
  const middle = sorted[Math.min(sorted.length - 1, Math.trunc((sorted.length * percent) / 100))];
  return [middle - (width >> 1), middle - (width >> 1) + width];
}

/** An animal's window: round its prey's, some degrees wider on each side. */
function ecoSpecies_round(prey: readonly [number, number], wider: number): [number, number] {
  return [prey[0] - wider, prey[1] + wider];
}

/** Every species of a body, web by web (none where nothing can live). */
export function ecoSpecies_make(place: EcoPlace, variant = 0): EcoSpecies[] {
  const { web, body, habitat, rooted, animal, mind, start, airs, breed, pack } = ecoRules_CONFIG;
  let counter = 0;
  const ecoSpecies_roll: Dice = ([least, most]) => gameRandom_range(least, most, place.system.seed, place.index + variant * 64, ++counter, gameRandom_PURPOSE.ecology);
  const ecoSpecies_chance = (percent: number): boolean => ecoSpecies_roll([1, 100]) <= percent;
  const homes = ecoSpecies_homes(place);
  const out: EcoSpecies[] = [];
  const webs = Math.min(homes.length, ecoSpecies_roll(web.webs));
  for (let w = 0; w < webs; w++) {
    const home = homes[w];
    const zone = place.zones[home.zone];
    const own = home.wet ? zone.sea.own : zone.air.own;
    const materials = gameMaterialsCb_of(place.system, place.index).map((m) => gameMaterials_id(m.key));
    const mains: number[] = [];
    // Never more steps than materials, nor than species still allowed.
    const steps = Math.min(ecoSpecies_roll(web.animals) + 1, materials.length, web.species - out.length);
    if (steps < 3) break;
    while (mains.length < steps) mains.push(materials.splice(ecoSpecies_roll([0, materials.length - 1]), 1)[0]);
    const gases = place.gases ? ecoMatter_GASES.map((_, i) => ecoMatter_SOLIDS + i).filter((i) => i !== zone.air.own) : [];
    const liquids = zone.sea.own !== ecoMatter_NONE ? ecoMatter_LIQUIDS.map((_, i) => ecoMatter_SOLIDS + ecoMatter_GASES.length + i).filter((i) => i !== zone.sea.own) : [];
    const waste = new Set<number>();
    const bodies: number[][] = mains.map((main, step) => {
      const units = new Array<number>(ecoMatter_COUNT).fill(0);
      // Hunters are bigger than what they hunt: several meals per child.
      units[main] = ecoSpecies_roll(step === 0 ? body.rooted : body.animal);
      for (let k = 1; k < step; k++) units[main] = Math.trunc((units[main] * body.growth) / 100);
      const kinds = [...(gases.length && ecoSpecies_chance(web.gasWaste) ? [gases] : []), ...(liquids.length && ecoSpecies_chance(web.liquidWaste) ? [liquids] : []), ...(materials.length && ecoSpecies_chance(web.solidWaste) ? [materials] : [])];
      if (step < steps - 1 && kinds.length) {
        // One web gives off one gas and one liquid at most, so it can really turn its air or sea.
        const kind = kinds[0];
        const known = kind.find((i) => waste.has(i));
        const what = known ?? kind[ecoSpecies_roll([0, kind.length - 1])];
        units[what] += ecoSpecies_roll(body.waste);
        waste.add(what);
      }
      return units;
    });
    const temperatures = ecoPlace_year(place, home.nodes);
    // A cold and a warm twin need a year (or a latitude) that tells them apart; under the ice of a sea all is the same.
    const ecoSpecies_at = (percent: number): number => temperatures[Math.trunc(((temperatures.length - 1) * percent) / 100)];
    const twinPlant = ecoSpecies_at(100 - habitat.cold) - ecoSpecies_at(habitat.cold) >= habitat.apart ? web.twinPlant : 0;
    const loop = steps >= 3 && ecoSpecies_chance(web.loop);
    const plants = Math.max(start.least, Math.min(start.rootedMost, Math.trunc((home.nodes.length * start.rootedPercent) / 100)));
    let count = plants;
    for (let step = 0; step < steps; step++) {
      const plant = step === 0;
      const diet = new Uint8Array(ecoMatter_COUNT);
      if (plant) for (const i of [...waste, ...mains]) diet[i] = 1;
      else diet[mains[step - 1]] = 1;
      // A loop: the first animal also hunts the last one.
      if (step === 1 && loop) diet[mains[steps - 1]] = 1;
      const units = bodies[step].reduce((a, b) => a + b, 0);
      if (!plant) count = Math.max(start.least, Math.trunc((count * start.animalPercent) / 100));
      const twins = out.length + (steps - step) < web.species && ecoSpecies_chance(plant ? twinPlant : web.twinAnimal) ? 2 : 1;
      const middle = twins === 2 ? habitat.cold : ecoSpecies_roll([35, 65]);
      const level = plant ? 1 : (Math.min(3, 1 + Math.trunc((step + ecoSpecies_roll([0, 1])) / 2) + (step === steps - 1 ? 1 : 0)) as 1 | 2 | 3);
      const digest = Math.max(ecoSpecies_roll(body.digest), step > 0 ? bodies[step - 1].reduce((a, b) => a + b, 0) : 1);
      const prey = out.filter((o) => o.web === w && o.step === step - 1);
      const first = plant ? 0 : ecoSpecies_roll([0, prey.length - 1]);
      for (let t = 0; t < twins; t++) {
        const id = out.length;
        const mine = prey.length ? prey[(first + t) % prey.length].warm : null;
        const wider = ecoSpecies_roll(habitat.wider);
        // Some hunters bear all their prey does, all year; the others follow one of them.
        const steady = prey.length > 1 && ecoSpecies_chance(habitat.steady);
        const airsOf = new Uint8Array(ecoMatter_COUNT + 1);
        for (let i = 0; i < airsOf.length; i++) airsOf[i] = ecoSpecies_chance(airs.harms) ? ecoEase_AIR.harms : ecoSpecies_chance(airs.good) ? ecoEase_AIR.good : ecoEase_AIR.borne;
        airsOf[own] = ecoEase_AIR.good;
        // One rooted kind of each web takes well to what its web gives off, or nobody would ever clean the place.
        if (plant && t === twins - 1) for (const i of waste) airsOf[i] = ecoEase_AIR.good;
        const gregarity = plant ? 0 : ecoSpecies_roll(mind.gregarity);
        const means = (plant ? ecoBreed_ROOTED : ecoBreed_ANIMAL)[ecoSpecies_roll([0, 2])];
        const care = !plant && means !== 'splitting' && ecoSpecies_chance(breed.care);
        const most = Math.max(1, Math.trunc(breed.belly / units));
        out.push({
          id, rooted: plant, web: w, step, twin: twins === 2 ? id + 1 - 2 * t : -1, level, body: bodies[step], units, diet, solids: [], digest, passes: 0, eats: new Uint8Array(0), zone: home.zone, wet: home.wet, part: home.part, realm: home.wet || home.nodes[0] >= place.cells ? home.part : 10000 + place.ice.realm[home.nodes[0]],
          warm: !mine ? ecoSpecies_window(temperatures, t ? 100 - middle : middle, Math.max(ecoSpecies_roll(habitat.plant), Math.trunc(((ecoSpecies_at(90) - ecoSpecies_at(10)) * habitat.span) / 100))) : ecoSpecies_round(steady ? [Math.min(...prey.map((o) => o.warm[0])), Math.max(...prey.map((o) => o.warm[1]))] : mine, wider),
          pace: 100, airs: airsOf, stomach: plant ? Math.trunc((rooted.energy * (means === 'runners' ? rooted.hardy : 100)) / 100) : Math.trunc((animal.energy * (1 + step)) / 2),
          life: plant ? ecoSpecies_roll(rooted.life) : Math.trunc((ecoSpecies_roll(animal.life) * (100 + (step - 1) * animal.older)) / 100), gregarity, pack: gregarity < 2 ? 1 : 2 + Math.trunc((gregarity * pack.size) / (4 * step)), brave: !plant && ecoSpecies_chance(pack.brave),
          means, parents: plant || means === 'splitting' || (means === 'eggs' && ecoSpecies_chance(breed.alone)) ? 1 : 2, litter: plant || means === 'splitting' ? 1 : Math.min(most, ecoSpecies_roll(care ? breed.few : breed.many)), care, hibernates: !plant && means !== 'eggs',
          sleep: means === 'seeds' || means === 'spores' || means === 'eggs' ? ecoSpecies_roll(breed.sleepers) : 0, start: Math.max(start.least, Math.trunc(count / twins)), seed: ecoSpecies_roll([1, 999999]), folk: null, bare: null,
        });
      }
    }
  }
  for (const s of out) {
    if (!s.rooted) s.passes = ecoGut_passes(s.seed);
    // Of the land's plants with seeds, some bear fruit: from its own seed, so nothing else about the species depends on it.
    if (s.means === 'seeds' && !s.wet && s.seed % 100 < breed.fruiting) s.means = 'fruit';
    for (let i = 0; i < ecoMatter_SOLIDS; i++) if (s.diet[i]) s.solids.push(i);
    s.eats = Uint8Array.from(out, (prey) => (ecoSpecies_eats(s, prey) ? 1 : 0));
  }
  return out;
}

/** Whether a species can eat another: something in it is its diet, and it fits. */
export function ecoSpecies_eats(s: EcoSpecies, prey: EcoSpecies): boolean {
  if (s.rooted || s.id === prey.id || s.realm !== prey.realm || prey.units > s.digest) return false;
  for (let i = 0; i < ecoMatter_COUNT; i++) if (s.diet[i] && prey.body[i]) return true;
  return false;
}

/** "2 C + 1 CO₂": a composition in words. */
export function ecoSpecies_text(units: ArrayLike<number>, names: readonly string[] = ecoMatter_LIST, counted = true): string {
  const parts: string[] = [];
  for (let i = 0; i < ecoMatter_COUNT; i++) if (units[i]) parts.push(counted ? `${units[i]} ${names[i]}` : names[i]);
  return parts.join(counted ? ' + ' : ', ') || 'nothing';
}
