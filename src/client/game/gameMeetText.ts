// @file The words of a conversation's beginning (story/chronicleMeet) in a language, and what is written over each speaker's head: its name once it is known, before that what it seems to be (decision 0124).
import type { ChronicleTellLang } from '../story/chronicleTell';
import type { ChronicleMeetWords } from '../story/chronicleMeet';
import { chronicleMeet_line, chronicleMeet_record } from '../story/chronicleMeet';
import { gameCrew_list, gameCrew_name } from './gameCrew';
import { gameMeet_KNOWN, gameMeet_SETS, gameMeet_STAGE, gameMeet_WAYS, gameMeet_kind, gameMeet_name, gameMeet_people } from './gameMeet';
import { gameMissions_comms, gameMissions_of } from './gameMissions';
import { gamePast_chronicle } from './gamePast';
import type { GameState, GameStateThing } from './gameState';
import { gameTalesText_title } from './gameTalesText';
import { lifeRelations_species } from './lifeRelations';
import { thingTypes_get } from './thingTypes';
import { gameCast_ALIEN } from './gameCast';

/** What is over a head: a name, or what it seems to be (ui/uiText tag…). */
export type GameMeetTextLabel = { name: string } | { seems: 'native' | 'alien' | 'traveler' | 'astronaut' } | null;

/** A `meet` event's words: b = the stage, c = set × ways², way × ways, seat (gameMeet_say). */
export function gameMeetText_line(state: GameState, speaker: number, stage: number, packed: number, lang: ChronicleTellLang): string {
  const thing = state.things.get(speaker);
  if (!thing) return '';
  const said = Math.floor(packed / gameMeet_WAYS);
  const mission = gameMissions_of(state, thing.species);
  const people = gameMeet_people(state, thing);
  const mate = gameCrew_list(state)[packed % gameMeet_WAYS];
  const words: ChronicleMeetWords = {
    you: mate ? gameCrew_name(state, mate.id) : '', me: gameMeet_name(state, thing),
    people: thingTypes_get(thing.type).key === 'otherRobot' ? (state.species[thing.species - gameCast_ALIEN]?.name ?? '') : String(people?.facts.name ?? lifeRelations_species(state, thing)?.name ?? ''),
    mission: mission?.name ?? '', years: String(mission?.years ?? 0),
  };
  const key = stage === -gameMeet_STAGE.ask ? 'ask' : stage === -gameMeet_STAGE.name ? 'name' : 'again';
  return chronicleMeet_line(gameMeet_SETS[Math.floor(said / gameMeet_WAYS)] ?? 'science', key, said % gameMeet_WAYS, words, lang === 'es' ? 1 : 0, String(people?.facts.origin ?? ''));
}

/** null = nothing yet: an alien person before anybody talks with it, the survivor of a mission with no comms. Robots and the people of a mission with comms are heard anyway. */
export function gameMeetText_label(state: GameState, thing: GameStateThing): GameMeetTextLabel {
  const kind = gameMeet_kind(state, thing);
  if (!kind) return null;
  const name = { name: gameMeet_name(state, thing) };
  if (kind === 'robot' || kind === 'alienRobot' || thing.known & gameMeet_KNOWN.named) return name;
  if (kind === 'astronaut') {
    if (gameMissions_comms(state, thing.species)) return name;
    return thing.known & gameMeet_KNOWN.talked ? { seems: 'astronaut' } : null;
  }
  return thing.known & gameMeet_KNOWN.talked ? { seems: gameMeetText_seems(state, thing) } : null;
}

/** Of this CB, as far as anybody knows: until one of them has said where they are from; in a suit it is plainly not. */
function gameMeetText_seems(state: GameState, thing: GameStateThing): 'native' | 'alien' | 'traveler' {
  const origin = gameMeet_people(state, thing)?.facts.origin;
  const told = [...state.things.values()].some((t) => t.type === thing.type && t.body === thing.body && t.known & gameMeet_KNOWN.named);
  if (told && origin === 'foreign') return 'traveler';
  return (told && origin === 'settlers') || thing.species === 1 ? 'alien' : 'native';
}

/** The title of a book, black box… while somebody reads or listens to it; '' for anything else. */
export function gameMeetText_record(state: GameState, thing: GameStateThing, lang: ChronicleTellLang): string {
  if (thingTypes_get(thing.type).key !== 'record') return '';
  const kind = gamePast_chronicle(state.system, state.past).tellers[thing.value]?.kind ?? '';
  return gameTalesText_title(state, thing.value, lang) || chronicleMeet_record(kind, lang === 'es' ? 1 : 0);
}
