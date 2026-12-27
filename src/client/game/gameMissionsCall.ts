// @file What the other missions say over their ship's comms, in a language: a mayday again and again until somebody meets them, a calm greeting now and then from those who are well, and a word from whoever is landing (decision 0124). A ruined mission has no comms.
//
// Only read by the browsers, from the state: nothing is sent.
import { chronicleMeet_call, chronicleMeet_mission } from '../story/chronicleMeet';
import type { ChronicleTellLang } from '../story/chronicleTell';
import { chronicleWords_number } from '../story/chronicleWords';
import { gameMeet_KNOWN } from './gameMeet';
import type { GameMissionsMission } from './gameMissions';
import { gameMissions_all, gameMissions_person } from './gameMissions';
import { gamePast_chronicle } from './gamePast';
import type { GameState } from './gameState';
import { thingTypes_get } from './thingTypes';

export interface GameMissionsCall {
  group: number;
  /** "Mission Halley", its captain's name, how many are alive. */
  title: string;
  captain: string;
  count: number;
  /** What it said last ('' = nothing), and a number of its own for each time it says something. */
  text: string;
  number: number;
}

/** Ticks before the first call, between a mayday and the next, and between greetings; each mission's a little later than the last one's. */
const FIRST = 900;
const EVERY = { stranded: 1000, thriving: 3600 };
const APART = 330;

/** One per mission with working comms, wherever it is in the system. */
export function gameMissionsCall_all(state: GameState, lang: ChronicleTellLang): GameMissionsCall[] {
  const l = lang === 'es' ? 1 : 0;
  return gameMissions_all(state).filter((m) => m.how !== 'ruined').map((mission) => {
    const { group, name, count } = mission;
    const captain = gameMissions_person(state, group, mission.captain);
    const number = gameMissionsCall_number(state, mission);
    const { landShip, landGroup } = state.header;
    const call = landShip && landGroup === group ? (mission.how === 'late' ? 'late' : 'coming') : mission.how === 'thriving' ? 'thriving' : count === 1 ? 'alone' : 'stranded';
    const run = gamePast_chronicle(state.system, state.past);
    const body = run.entities.find((e) => (e.type === 'planet' || e.type === 'moon') && e.facts.bodyIndex === mission.body - 1);
    const words = { me: captain, mission: name, count: String(count), years: String(mission.years), cb: body ? chronicleWords_number(run, body, l) : '' };
    return { group, title: chronicleMeet_mission(name, l), captain, count, number, text: number ? chronicleMeet_call(call, words, l) : '' };
  });
}

/** Which call it is at, 0 = silent: before the first, and once somebody has talked with one of them. */
function gameMissionsCall_number(state: GameState, { group, how }: GameMissionsMission): number {
  const { landShip, landGroup, landTick, visitors, activeTicks } = state.header;
  if (landShip && landGroup === group) return landTick;
  if (how === 'late' || how === 'ruined' || visitors & (1 << group)) return 0;
  for (const t of state.things.values()) if (t.species === group && t.known & gameMeet_KNOWN.talked && thingTypes_get(t.type).key === 'astronaut') return 0;
  return Math.max(0, Math.floor((activeTicks - FIRST - group * APART) / EVERY[how]) + 1);
}
