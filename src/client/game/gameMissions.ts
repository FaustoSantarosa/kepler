// @file The other human missions with someone alive: their names, how they are (ruined, stranded, thriving) and so whether their comms work, where they live, and the names of their people (decision 0124).
//
// From the history (gamePast) and the late crew the story brings (gameColony). Ruined = marked desperate there, or with no
// camp and a ship under RUIN %: nothing of theirs is heard. Stranded = alive, their ship does not fly. Thriving = a camp and
// a ship that works. In flight the living ones are counted once their CB was visited (their astronauts are things).
import { gameColony_GROUP, gameColony_plan } from './gameColony';
import { gamePast_chronicle } from './gamePast';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import type { GameState, GameStateThing } from './gameState';
import { gameStoryPlan_all, gameStoryPlan_num, gameStoryPlan_of } from './gameStoryPlan';
import { chronicleNames_ship } from '../story/chronicleNames';
import type { StoryTypesEntity } from '../story/storyTypes';
import { thingTypes_id } from './thingTypes';

export type GameMissionsHow = 'ruined' | 'stranded' | 'thriving' | 'late';

export interface GameMissionsMission {
  /** thing.species of its people, robot and ship (gameColony_GROUP). */
  group: number;
  name: string;
  how: GameMissionsHow;
  /** Index + 1 of the CB they are on now (0 = still to come). */
  body: number;
  /** How many are alive, and who speaks for them: the first one alive, by its place in the mission. */
  count: number;
  captain: number;
  /** Solar cycles since they landed, at the flight's start. */
  years: number;
}

/** A ship under this % counts as wrecked. */
const RUIN = 25;
/** Apart from the crew's NPC mates' (gameCrew). Each mission takes its own, SPREAD places after the one before. */
const NAMES = [
  'Amara', 'Boris', 'Celia', 'Dmitri', 'Elena', 'Farid', 'Greta', 'Hiro', 'Imani', 'Jorge', 'Keiko', 'Lars', 'Mei', 'Nadia', 'Omar', 'Petra', 'Quim', 'Rosa',
  'Sven', 'Tala', 'Uma', 'Viktor', 'Wanda', 'Ximena', 'Yusuf', 'Zoe', 'Alba', 'Blas', 'Chen', 'Dina', 'Emil', 'Flor', 'Goran', 'Hana', 'Ines', 'Joao',
];
const SPREAD = 7;

/** An astronaut's name by its mission and its place in it. */
export function gameMissions_person(state: GameState, group: number, index: number): string {
  return NAMES[(gameRandom_below(NAMES.length, state.header.seed, 0, 2, gameRandom_PURPOSE.crew) + group * SPREAD + index) % NAMES.length];
}

/** The history's mission a group stands for; undefined for the late crew. */
export function gameMissions_entity(state: GameState, group: number): StoryTypesEntity | undefined {
  const run = gameStoryPlan_of(state);
  const crew = gameStoryPlan_all(run, 'crew').find((e) => gameColony_GROUP.otherCrew + gameStoryPlan_num(e, 'index') === group);
  const who = group === gameColony_GROUP.colony ? run.game.facts.colonyMission : crew?.facts.chronicle;
  return who === undefined ? undefined : gamePast_chronicle(state.system, state.past).entities.find((e) => e.id === who);
}

/** A human mission's name by its group: '' for an alien people's. */
export function gameMissions_name(state: GameState, group: number): string {
  if (group === 0) return state.crewName;
  if (group !== gameColony_GROUP.newCrew) return String(gameMissions_entity(state, group)?.facts.name ?? '');
  // The late crew comes after every mission of the history: a name none of them has.
  const used = new Set(gamePast_chronicle(state.system, state.past).entities.filter((e) => e.type === 'mission').map((e) => String(e.facts.name)));
  for (let i = 0; i < 16; i++) if (!used.has(chronicleNames_ship(state.header.seed, i))) return chronicleNames_ship(state.header.seed, i);
  return chronicleNames_ship(state.header.seed, 0);
}

/** Its astronauts alive, wherever they are now (gameArrival may have moved them). */
function gameMissions_people(state: GameState, group: number): GameStateThing[] {
  const type = thingTypes_id('astronaut');
  if (group === 0) return [];
  return [...state.things.values()].filter((t) => t.type === type && t.species === group && t.health > 0);
}

function gameMissions_how(entity: StoryTypesEntity | undefined): GameMissionsHow {
  if (!entity) return 'late';
  const { desperate, camp } = entity.facts;
  const ship = Number(entity.facts.ship) || 0;
  if (desperate || (!camp && ship < RUIN)) return 'ruined';
  return camp && ship >= 100 ? 'thriving' : 'stranded';
}

/** Whether its comms work: not a ruined one's. */
export function gameMissions_comms(state: GameState, group: number): boolean {
  return gameMissions_how(gameMissions_entity(state, group)) !== 'ruined';
}

/** One mission by its group; null when nobody of it is alive (or it is not here yet). */
export function gameMissions_of(state: GameState, group: number): GameMissionsMission | null {
  const plan = gameColony_plan(state);
  const people = gameMissions_people(state, group);
  const entity = gameMissions_entity(state, group);
  const home = group === gameColony_GROUP.colony ? plan.colonyBody : group === gameColony_GROUP.newCrew ? 0 : (plan.crews.find((c) => c.group === group)?.body ?? 0);
  const size = group === gameColony_GROUP.colony ? (home ? plan.colonyPeople : 0) : group === gameColony_GROUP.newCrew ? 0 : (plan.crews.find((c) => c.group === group)?.size ?? 0);
  // Nobody has been to their CB: as the history left them.
  const waiting = people.length === 0 && home > 0 && !gameMissions_visited(state, home) && !(state.header.visitors & (1 << group));
  const count = waiting ? size : people.length;
  if (!count) return null;
  return {
    group, name: gameMissions_name(state, group), how: gameMissions_how(entity), body: waiting ? home : people[0].body, count, captain: waiting ? 0 : Math.max(0, Math.min(...people.map((t) => t.value)) - 1),
    years: Math.max(1, Math.trunc(gamePast_chronicle(state.system, state.past).minutes / 10) - (Number(entity?.facts.arrived ?? entity?.facts.first) || 0)),
  };
}

/** Whether that CB was populated: what lives there are things now. */
export function gameMissions_visited(state: GameState, body: number): boolean {
  return body - 1 === state.system.landing || (state.header.visited & (1 << (body - 1))) !== 0;
}

/** Every other human mission with someone alive, in the order of their groups. */
export function gameMissions_all(state: GameState): GameMissionsMission[] {
  const { colony, otherCrew, newCrew } = gameColony_GROUP;
  const groups = [colony, ...Array.from({ length: newCrew - otherCrew }, (_, i) => otherCrew + i), newCrew];
  return groups.flatMap((group) => gameMissions_of(state, group) ?? []).filter((m) => !(state.header.destroyed & (1 << (m.body - 1))));
}

/** Who its astronaut is, by the place it has in its mission (thing.value; an old save's have none: by their thing). */
export function gameMissions_astronaut(state: GameState, npc: GameStateThing): string {
  return gameMissions_person(state, npc.species, npc.value > 0 ? npc.value - 1 : npc.id % SPREAD);
}
