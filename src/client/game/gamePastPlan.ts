// @file What the history left, as the facts the game is set up from (decision 0086): the peoples still alive and where they settled, and the human missions still here (or their wrecks), in place of the ones the story graph's dice made up.
//
// The rest of the graph's run (weather, dooms, the crew's landing, a new crew, designs) stays as rolled. Entities made
// here carry `chronicle` = the history's entity they stand for, so its tellers are found again (gameTales).
import type { ChronicleTypesRun } from '../story/chronicleTypes';
import type { StoryTypesEntity, StoryTypesFact, StoryTypesRun } from '../story/storyTypes';
import { gameRandom_PURPOSE, gameRandom_range } from './gameRandom';
import type { WorldSystem } from './worldSystem';

/** The populations are given for a planet of this many cells (lifePlace). */
const NORMAL_CELLS = 4002;
/** Groups there are for stranded missions (gameColony_GROUP), and most people shown of one mission. */
const MOST_CREWS = 3;
const MOST_CREW = 6;
/** One individual is shown for every this many souls, between these. */
const SOULS = 8;
const SHOWN = [3, 12];
/** Health of a whole ship (thingTypes otherShip), and minutes a stranded crew counts as desperate from (more with no camp). */
/** The worst landing severity: a ship at 0 %. */
const WORST = 3;
const SETTLED_AGO = 10;
const STRANDED_AGO = 60;

export function gamePastPlan_apply(run: StoryTypesRun, chronicle: ChronicleTypesRun, system: WorldSystem): StoryTypesRun {
  const kept = run.entities.filter((e) => !['species', 'visit', 'crew'].includes(e.type));
  const bodies = new Map(kept.filter((e) => typeof e.facts.bodyIndex === 'number').map((e) => [Number(e.facts.bodyIndex), e]));
  let id = kept.reduce((most, e) => Math.max(most, e.id), 0);
  const game: StoryTypesEntity = { ...run.game, facts: { ...run.game.facts } };
  const entities = kept.map((e) => (e === run.game ? game : e));
  const gamePastPlan_add = (type: string, parent: StoryTypesEntity | null, target: StoryTypesEntity | null, facts: Record<string, StoryTypesFact>): StoryTypesEntity => {
    const entity = { id: ++id, type, parent, target, facts };
    entities.push(entity);
    return entity;
  };
  const gamePastPlan_body = (e: StoryTypesEntity): StoryTypesEntity | undefined => {
    const body = e.facts.body;
    return body && typeof body === 'object' ? bodies.get(Number(body.facts.bodyIndex)) : undefined;
  };
  const gamePastPlan_seed = (e: StoryTypesEntity, salt: number): number => gameRandom_range(1, 999999, run.seed, e.id, salt, gameRandom_PURPOSE.species);

  gamePastPlan_peoples(chronicle, system, gamePastPlan_body, gamePastPlan_seed, gamePastPlan_add);
  gamePastPlan_missions(chronicle, game, gamePastPlan_body, gamePastPlan_seed, gamePastPlan_add);
  return { ...run, game, entities };
}

type Add = (type: string, parent: StoryTypesEntity | null, target: StoryTypesEntity | null, facts: Record<string, StoryTypesFact>) => StoryTypesEntity;
type Body = (e: StoryTypesEntity) => StoryTypesEntity | undefined;
type Seed = (e: StoryTypesEntity, salt: number) => number;

/** Each people a species of level 3; its settlers on another CB, and foreigners (whose home is none of these), visit it. */
function gamePastPlan_peoples(chronicle: ChronicleTypesRun, system: WorldSystem, bodyOf: Body, seedOf: Seed, add: Add): void {
  const alive = chronicle.entities.filter((e) => e.type === 'people' && !e.facts.gone && Number(e.facts.souls) > 0 && bodyOf(e));
  const homes = new Map<string, StoryTypesEntity>();
  /** Alive with the simulation's numbers: the native ones are a species of their CB's ecosystem (`nature`). */
  const gamePastPlan_species = (people: StoryTypesEntity, home: StoryTypesEntity | null): StoryTypesEntity => {
    const f = people.facts;
    const gamePastPlan_num = (fact: string): number => Number(f[fact]) || 0;
    const shown = Math.max(SHOWN[0], Math.min(SHOWN[1], Math.trunc(gamePastPlan_num('souls') / SOULS)));
    const cells = 10 * (system.bodies[Number(home?.facts.bodyIndex)]?.size ?? 20) ** 2 + 2;
    const travelled = !home || gamePastPlan_num('tech') >= 2;
    return add('species', home, null, {
      name: String(f.name), chronicle: people.id, ...(home && Number(f.species) >= 0 ? { nature: Number(f.species) } : {}), tied: 0, intelligence: 3, habitat: 'land', diet: 'all', anger: gamePastPlan_num('anger'), empathy: gamePastPlan_num('empathy'),
      crewRelation: Math.max(1, Math.min(13, 7 + Math.trunc((gamePastPlan_num('empathy') - gamePastPlan_num('anger')) / 2))),
      population: Math.ceil((shown * NORMAL_CELLS) / cells), moveEvery: 6, bite: 1, gregarity: 5, reproduction: 'live',
      dwellingSeed: seedOf(people, 1), dwellingCount: Math.max(1, Math.trunc(shown / 3)), robotSeed: gamePastPlan_num('robots') ? seedOf(people, 2) : 0,
      shipSeed: travelled ? seedOf(people, 3) : 0, suitSeed: travelled ? seedOf(people, 4) : 0, domeSeed: travelled ? seedOf(people, 5) : 0,
    });
  };
  for (const people of alive) if (people.facts.origin === 'native') homes.set(String(people.facts.name), gamePastPlan_species(people, bodyOf(people)!));
  for (const people of alive) {
    if (people.facts.origin === 'native') continue;
    // Settlers whose people is gone at home are a people of their own.
    const name = String(people.facts.name);
    let species = homes.get(name);
    if (!species) {
      species = gamePastPlan_species(people, null);
      homes.set(name, species);
    }
    const suited = people.facts.sheltered ? 1 : 0;
    add('visit', species, bodyOf(people)!, { suited, visitors: 3, chronicle: people.id, ...(suited ? { outpost: 'dome' } : {}) });
  }
}

/** The mission with the most to see is the colony (living, or its ruin); the others are stranded crews, or their wrecks. */
function gamePastPlan_missions(chronicle: ChronicleTypesRun, game: StoryTypesEntity, bodyOf: Body, seedOf: Seed, add: Add): void {
  const here = chronicle.entities.filter((e) => e.type === 'mission' && e.facts.landed && !e.facts.gone && bodyOf(e));
  const colony = here.find((e) => e.facts.camp && Number(e.facts.astronauts) > 0) ?? here.find((e) => e.facts.camp);
  game.facts.era = 'before';
  game.facts.colony = null;
  if (colony) {
    const people = Math.min(MOST_CREW, Number(colony.facts.astronauts) || 0);
    Object.assign(game.facts, {
      era: people ? 'during' : 'after', colony: bodyOf(colony)!, colonyMission: colony.id, colonyAgo: SETTLED_AGO, colonists: people, survivors: 0, ruinHealth: 4,
      colonyDeparture: Number(colony.facts.departure) || 0, colonyShipVariant: seedOf(colony, 1), colonyDomeVariant: seedOf(colony, 2), colonyRobotVariant: seedOf(colony, 3),
      colonyRobot: Number(colony.facts.robot) > 0 ? 1 : 0, colonyShipDamage: gamePastPlan_damage(colony),
    });
  }
  // The last robot of a people that is gone stands by one of their ships.
  const alone = chronicle.entities.filter((e) => e.type === 'people' && e.facts.gone && e.facts.lastRobot && bodyOf(e));
  [...here.filter((e) => e !== colony), ...alone].slice(0, MOST_CREWS).forEach((mission, index) => {
    const { facts } = mission;
    add('crew', null, null, {
      chronicle: mission.id, index, body: bodyOf(mission)!, ago: facts.camp ? SETTLED_AGO : STRANDED_AGO, size: Math.min(MOST_CREW, Number(facts.astronauts) || 0),
      shipDamage: gamePastPlan_damage(mission), hasDome: facts.camp ? 1 : 0, robots: Number(facts.robot) > 0 || facts.lastRobot ? 1 : 0,
      departure: Number(facts.departure) || 0, shipVariant: seedOf(mission, 1), domeVariant: facts.camp ? seedOf(mission, 2) : 0, robotVariant: seedOf(mission, 3),
    });
  });
}

/** How bad the state of a mission's ship is, as a landing (0 whole … WORST). */
function gamePastPlan_damage(mission: StoryTypesEntity): number {
  return Math.min(WORST, Math.ceil(((100 - (Number(mission.facts.ship) || 0)) * WORST) / 100));
}
