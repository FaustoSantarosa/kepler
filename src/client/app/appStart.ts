// @file How a flight starts: its start parameters as one short text ("seed=3&inmortal"), made once by whoever starts it.
//
// Solo: from this page's link. Crew: from the crew (room.params, set by the host who made it), so they survive a change of
// host; at take-off the host adds the seed and the server hands the result (room.start) to every browser. Nothing reads
// the link again after that.
import type { ProtocolRoomState } from '../../shared/protocol';
import { gameRandom_newSeed } from '../game/gameRandom';
import type { AppFlightOptions } from './appFlight';
import { appPast_prepare } from './appPast';
import { appSave_loadedSeed, appSave_stateFor } from './appSave';
import { lobbySocket_send } from '../net/lobbySocket';
import { urlFlags_dropAskedSeed, urlFlags_start, urlFlags_startQuery, urlFlags_withoutSeed } from './urlFlags';

/** A new flight's start: the parameters given, with a random seed when they have none. */
export function appStart_new(params: string): string {
  return urlFlags_startQuery(params, urlFlags_start(params).seed ?? gameRandom_newSeed());
}

/** A loaded game's start: its world was made long ago, so only its seed and the time speed count. */
export function appStart_loaded(seed: number, params: string): string {
  return urlFlags_startQuery(`speed=${urlFlags_start(params).speed}`, seed).replace(/&speed=1$/, '');
}

/** The world the crew takes off to next: a loaded game's, the one its parameters name, or the one the server drew. */
export function appStart_crewSeed(crew: ProtocolRoomState): number {
  return (crew.loaded ? appSave_loadedSeed() : urlFlags_start(crew.params).seed) ?? crew.nextSeed;
}

/** The host chooses the crew's next world: over the one the link named, for the next flight only. */
export function appStart_chooseSeed(crew: ProtocolRoomState, seed: number): void {
  urlFlags_dropAskedSeed();
  const params = urlFlags_withoutSeed(crew.params);
  if (params !== crew.params) lobbySocket_send({ t: 'setParams', params });
  lobbySocket_send({ t: 'setSeed', seed });
}

/** While the crew waits, its host makes the next world's past. */
export function appStart_ahead(crew: ProtocolRoomState): void {
  const { past } = urlFlags_start(crew.params);
  if (!crew.loaded && past) appPast_prepare(appStart_crewSeed(crew), past).catch(() => null); // asked again at take-off, and told then
}

/** The start the crew takes off with. */
export function appStart_crew(crew: ProtocolRoomState): string {
  const seed = appStart_crewSeed(crew);
  return crew.loaded ? appStart_loaded(seed, crew.params) : urlFlags_startQuery(crew.params, seed);
}

/** The flight options of a start. */
export function appStart_options(start: string, difficulty: number, crewName: string, robotName = ''): AppFlightOptions {
  return { difficulty, crewName, robotName, ...urlFlags_start(start) };
}

/** The same for a crew in flight: every member knows them, so any of them can take over as host. */
export function appStart_crewOptions(crew: ProtocolRoomState): AppFlightOptions {
  const options = appStart_options(crew.start, crew.difficulty, crew.crewName, crew.robotName);
  return crew.loaded ? { ...options, loaded: () => appSave_stateFor(crew) } : { ...options, intro: true };
}
