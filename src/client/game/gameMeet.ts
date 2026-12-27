// @file How a conversation begins (decision 0124): who somebody is, what the crew knows of it, and its first words to a player: "who are you?", "I am…", or a greeting by name once they have met.
//
// What the crew knows lies in the thing (`known`): 1 somebody talked with it, 2 it told its name (public from then on),
// 4 << seat the players it has met. Alien persons, other missions' astronauts and robots introduce themselves; the
// crew's own do not, nor does a record. While they do, suit.talkTeller is a gameMeet_STAGE and talkLine how it is said
// (gameMeet_SETS × WAYS + the way), which the `meet` event carries: every browser words it alike (gameMeetText).
import type { ChronicleMeetSet } from '../story/chronicleMeet';
import { chronicleMeet_ways } from '../story/chronicleMeet';
import { chronicleNames_alien } from '../story/chronicleNames';
import { chronicleTalk_met } from '../story/chronicleTalk';
import type { ChronicleTypesTeller } from '../story/chronicleTypes';
import type { StoryTypesEntity } from '../story/storyTypes';
import { gameCast_ALIEN } from './gameCast';
import { gameColony_isNpc } from './gameColony';
import { gameCrew_list } from './gameCrew';
import { gameEvents_KIND } from './gameEvents';
import { gameMissions_astronaut, gameMissions_of } from './gameMissions';
import { gamePast_chronicle } from './gamePast';
import { gameRobotName_of } from './gameRobotName';
import type { GameState, GameStateSuit, GameStateThing } from './gameState';
import { gameState_event } from './gameState';
import { hexGrid_ring } from './hexGrid';
import { lifeMind_TUNING } from './lifeMind';
import { lifeOpinion_felt } from './lifeOpinion';
import { lifeRelations_species } from './lifeRelations';
import { thingTypes_get, thingTypes_isGenerated } from './thingTypes';

/** thing.known. */
export const gameMeet_KNOWN = { talked: 1, named: 2, met: 4 } as const;
/** suit.talkTeller during the first words (gameTalk: 0 a phrase, 1 and up a teller). */
export const gameMeet_STAGE = { ask: -1, name: -2, again: -3 } as const;
/** By number, for events and saves: append only. */
export const gameMeet_SETS: readonly ChronicleMeetSet[] = ['god', 'metal', 'early', 'science', 'friends', 'enemies', 'alone', 'stranded', 'ruined', 'thriving', 'robot', 'alienRobot', 'landed'];
export const gameMeet_WAYS = 16;

/** Which of an alien people's things its persons are, among what they name (chronicleNames_alien): past bodies and robots. */
const ALIEN_PERSONS = 2000;
/** The crew's robot this near is taken for the god (cells). */
const GOD_RINGS = 6;

/** Who introduces itself: a person of an alien people, another mission's astronaut, a robot of either; '' = nobody who does. */
export function gameMeet_kind(state: GameState, thing: GameStateThing): '' | 'alien' | 'astronaut' | 'robot' | 'alienRobot' {
  if (gameColony_isNpc(thing)) return 'astronaut';
  const { key } = thingTypes_get(thing.type);
  if (key === 'otherRobot') return thing.species >= gameCast_ALIEN ? 'alienRobot' : 'robot';
  return thingTypes_isGenerated(thing.type) && lifeRelations_species(state, thing)?.intelligence === 3 ? 'alien' : '';
}

/** Its own name, known or not. */
export function gameMeet_name(state: GameState, thing: GameStateThing): string {
  const kind = gameMeet_kind(state, thing);
  if (kind === 'alien') return chronicleNames_alien(state.header.seed, lifeRelations_species(state, thing)?.name ?? '', ALIEN_PERSONS + thing.id);
  return kind === 'astronaut' ? gameMissions_astronaut(state, thing) : kind ? gameRobotName_of(state, thing) : '';
}

/** The society of the history an alien person is of: of those of its species, the one on this CB. */
export function gameMeet_people(state: GameState, thing: GameStateThing): StoryTypesEntity | undefined {
  const all = gamePast_chronicle(state.system, state.past).entities;
  const mine = (lifeRelations_species(state, thing)?.societies ?? []).flatMap((id) => all.find((e) => e.id === id) ?? []);
  return mine.find((e) => (e.facts.body as StoryTypesEntity | null | undefined)?.facts.bodyIndex === thing.body - 1) ?? mine[0];
}

/** A player's place in the crew, for thing.known and the `meet` event. */
function gameMeet_seat(state: GameState, astroId: number): number {
  return Math.max(0, gameCrew_list(state).findIndex((mate) => mate.id === astroId));
}

/** Its first words to this player; false for whoever has none (the crew's own, records). */
export function gameMeet_start(state: GameState, suit: GameStateSuit, thing: GameStateThing): boolean {
  if (!gameMeet_kind(state, thing)) return false;
  const met = (thing.known & (gameMeet_KNOWN.met << gameMeet_seat(state, suit.thingId))) !== 0;
  thing.known |= gameMeet_KNOWN.talked;
  const set = gameMeet_set(state, thing);
  suit.talkLine = gameMeet_SETS.indexOf(set) * gameMeet_WAYS + ((thing.id + gameMeet_seat(state, suit.thingId)) % chronicleMeet_ways(set));
  gameMeet_say(state, suit, thing, met ? gameMeet_STAGE.again : gameMeet_STAGE.ask);
  return true;
}

/** The player said who they are: now it does. Everybody knows its name from here on. */
export function gameMeet_answer(state: GameState, suit: GameStateSuit, thing: GameStateThing): void {
  thing.known |= gameMeet_KNOWN.named | (gameMeet_KNOWN.met << gameMeet_seat(state, suit.thingId));
  gameMeet_say(state, suit, thing, gameMeet_STAGE.name);
}

function gameMeet_say(state: GameState, suit: GameStateSuit, thing: GameStateThing, stage: number): void {
  suit.talkTeller = stage;
  gameState_event(state, gameEvents_KIND.meet, thing.id, -stage, suit.talkLine * gameMeet_WAYS + gameMeet_seat(state, suit.thingId));
}

/** How it takes the player: by who it is, how its people met humans, what it knows of the world, and how it feels. */
function gameMeet_set(state: GameState, thing: GameStateThing): ChronicleMeetSet {
  const kind = gameMeet_kind(state, thing);
  if (kind === 'robot' || kind === 'alienRobot') return kind;
  if (kind === 'astronaut') {
    const mission = gameMissions_of(state, thing.species);
    if (!mission || mission.how === 'late' || state.header.visitors & (1 << thing.species)) return 'landed';
    return mission.how === 'stranded' && mission.count === 1 ? 'alone' : mission.how;
  }
  if (lifeOpinion_felt(state, thing, 0) <= lifeMind_TUNING.attackBelow) return 'enemies';
  const people = gameMeet_people(state, thing);
  if (!people) return 'science';
  const run = gamePast_chronicle(state.system, state.past);
  const tech = Number(people.facts.tech) || 0;
  const teller = run.tellers.find((t) => t.who === people && t.kind === 'people') ?? ({ kind: 'people', temper: '', who: people, body: null, tech, knows: [] } satisfies ChronicleTypesTeller);
  const { how } = chronicleTalk_met({ run, teller, l: 0 });
  if (how === 'friends' || how === 'enemies') return how;
  if (tech >= 2) return 'science';
  if (tech === 1 && how !== 'gods') return 'early';
  return gameMeet_robotNear(state, thing) ? 'metal' : 'god';
}

function gameMeet_robotNear(state: GameState, thing: GameStateThing): boolean {
  const robots = [...state.things.values()].filter((t) => t.holder === 0 && t.body === thing.body && t.layer === thing.layer && t.health > 0 && thingTypes_get(t.type).key === 'robot');
  if (robots.length === 0) return false;
  const near = new Set(hexGrid_ring(state.grid, thing.cell, GOD_RINGS));
  return robots.some((robot) => near.has(robot.cell));
}
