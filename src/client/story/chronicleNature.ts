// @file What the simulation tells the history (decision 0087): each year, how every CB's life and every society on it are doing. Here it becomes facts and events: who was born, went hungry or died out, and of what. The cards that dice roll in its place without a simulation are the `standIn` ones.
import type { ChronicleTypesCard, ChronicleTypesConfig, ChronicleTypesRun } from './chronicleTypes';
import type { StoryTypesEntity } from './storyTypes';

/** What one can die of. blow = killed at once: a meteorite, an eruption, a war, machines. */
export const chronicleNature_CAUSES = ['hunger', 'cold', 'air', 'age', 'eaten', 'drowned', 'blow'] as const;
export type ChronicleNatureCause = (typeof chronicleNature_CAUSES)[number];

/** A society of the simulation: a people, or (key odd) the robots and (key even) the astronauts of a mission. */
export interface ChronicleNatureFolk {
  /** Its entity × 2, + 1 for robots. */
  key: number;
  living: number;
  /** This year: children, and deaths by cause (chronicleNature_CAUSES). */
  births: number;
  dead: number[];
  /** Whether the air harms it now. */
  choking: number;
  /** Who ate them last: a name, '' = nobody. */
  eater: string;
}

export interface ChronicleNatureLost {
  name: string;
  /** 0 plant, 1 eats plants, 2 or more hunts. */
  step: number;
  cause: ChronicleNatureCause;
  eater: string;
}

/** One CB (index in the world's entities), once a year. */
export interface ChronicleNature {
  body: number;
  /** How alive it is, % of the first day, and its species. */
  life: number;
  species: number;
  /** Species that died out, and the airs its life has given it. */
  lost: ChronicleNatureLost[];
  airs: string[];
  /** The first day: the species a people can grow out of (-1 = none), and how many they are. */
  top: number;
  topLiving: number;
  folks: ChronicleNatureFolk[];
}

/** Years before the same kind of news is news again. */
const AIR_NEWS = 30;
const HUNGER_NEWS = 25;
const DEATH_NEWS = 8;

type Happen = (card: ChronicleTypesCard, who: StoryTypesEntity) => void;

/** The facts of a CB on the first day, before anyone is born there. */
export function chronicleNature_first(body: StoryTypesEntity, n: ChronicleNature): void {
  Object.assign(body.facts, { life: n.life, species: n.species, top: n.top, topLiving: n.topLiving });
}

export function chronicleNature_apply(config: ChronicleTypesConfig, run: ChronicleTypesRun, world: readonly StoryTypesEntity[], year: number, n: ChronicleNature, happen: Happen): void {
  const body = world[n.body];
  /** `option`: the one that happened, no dice. `quiet`: too much like the last one to be told. */
  const chronicleNature_event = (key: string, who: StoryTypesEntity, option = '', quiet = false): void => {
    const card = config.cards.find((c) => c.key === key);
    if (!card || card.off) return;
    const options = option ? [{ ...(card.options?.find((o) => o.key === option) ?? { key: option, sets: key === 'livingAir' ? { air: option } : {} }), weight: 1, when: undefined }] : card.options;
    happen({ ...card, options, ...(quiet ? { weight: 0 } : {}) }, who);
  };
  for (const air of n.airs) {
    const last = Number(body.facts.did_livingAir) || -AIR_NEWS;
    chronicleNature_event('livingAir', body, air, year - last < AIR_NEWS);
  }
  const ended = n.species === 0 && Number(body.facts.life) > 0;
  for (const lost of n.lost) {
    Object.assign(body.facts, { lost: lost.name, lostStep: lost.step, eater: lost.eater });
    chronicleNature_event('speciesLost', body, lost.cause);
  }
  if (ended) chronicleNature_event('collapse', body);
  Object.assign(body.facts, { life: n.life, species: n.species });
  for (const folk of n.folks) {
    const who = run.entities[folk.key >> 1];
    if (!who || who.facts.gone) continue;
    if (who.type === 'people') chronicleNature_people(who, folk, year, chronicleNature_event);
    else if (folk.key & 1) chronicleNature_robots(who, folk, chronicleNature_event);
    else chronicleNature_crew(who, folk, year, chronicleNature_event);
  }
}

type Tell = (key: string, who: StoryTypesEntity, option?: string, quiet?: boolean) => void;

/** What most of them died of this year (a blow only when nothing else did it). */
function chronicleNature_cause(dead: readonly number[]): ChronicleNatureCause {
  let best = 6;
  dead.forEach((n, i) => {
    if (n > 0 && (best === 6 ? n * 4 >= dead[6] : n > dead[best])) best = i;
  });
  return chronicleNature_CAUSES[best];
}

function chronicleNature_people(who: StoryTypesEntity, folk: ChronicleNatureFolk, year: number, tell: Tell): void {
  const { facts } = who;
  const before = Number(facts.souls);
  Object.assign(facts, { souls: folk.living, most: Math.max(Number(facts.most) || 0, folk.living), choking: folk.choking, eater: folk.eater });
  if (folk.living === 0) return tell('extinct', who, chronicleNature_cause(folk.dead));
  if (folk.dead[0] >= 4 && folk.dead[0] * 4 >= before) tell('famine', who, '', year - (Number(facts.did_famine) || -HUNGER_NEWS) < HUNGER_NEWS);
}

function chronicleNature_crew(who: StoryTypesEntity, folk: ChronicleNatureFolk, year: number, tell: Tell): void {
  const { facts } = who;
  const before = Number(facts.astronauts);
  Object.assign(facts, { astronauts: folk.living, eater: folk.eater });
  if (folk.births && !facts.born) tell('children', who);
  if (folk.living >= before) return;
  const cause = chronicleNature_cause(folk.dead);
  const last = folk.living === 0;
  if (cause === 'age') return last ? tell('oldAge', who) : undefined;
  if (cause === 'blow') return last ? tell('disaster', who) : undefined;
  const card = cause === 'eaten' ? 'eaten' : cause === 'air' ? 'choked' : cause === 'cold' ? 'frozen' : 'scarcity';
  const did = `did_${card}`;
  tell(card, who, last ? 'last' : 'one', !last && year - (Number(facts[did]) || -DEATH_NEWS) < DEATH_NEWS);
}

function chronicleNature_robots(who: StoryTypesEntity, folk: ChronicleNatureFolk, tell: Tell): void {
  Object.assign(who.facts, { robot: folk.living, eater: folk.eater });
  if (folk.living === 0) tell(chronicleNature_cause(folk.dead) === 'eaten' ? 'robotEaten' : 'robotDies', who);
}
