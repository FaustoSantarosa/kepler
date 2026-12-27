// @file What the crew's robot asks for, and why (user 2026-12-27, decision 0127): the ship's repairs, a suit's, its next part, the dome, where to fly for what is not here. Never "give me something": always what, how much and what for.
//
// Events `say`, phrase = gameRobotSay_PHRASE, c = what fills it in, packed (gameRobotSay_pack), so every browser words it in its own
// language (gameRobotSayText). What fits now is a short list, and it says one after another.
import type { GameComposition } from './gameComposition';
import { gameComposition_total } from './gameComposition';
import { gameDomeSite_find, gameDomeSite_is, gameDomeSite_missing } from './gameDomeSite';
import { gameMaterials_LIST } from './gameMaterials';
import { gameMaterialsCb_of } from './gameMaterialsCb';
import { gamePast_chronicle } from './gamePast';
import { gameRobot_PHRASE, gameRobot_broken, gameRobot_canMend, gameRobot_getsTo } from './gameRobot';
import { gameRobotKit_of } from './gameRobotKit';
import type { GameRobotNext } from './gameRobotNext';
import { gameRobotNext_of } from './gameRobotNext';
import { gameRobotSuit_patient } from './gameRobotSuit';
import type { GameState, GameStateThing } from './gameState';
import { gameSuitBroken_of } from './gameSuitBroken';
import { gameTales_told } from './gameTales';
import { thingTypes_id } from './thingTypes';

/** Append only. */
export const gameRobotSay_PHRASE = { ship: 40, laser: 41, suit: 42, part: 43, domeFirst: 44, dome: 45, travel: 46, goal: 47, clue: 48, stands: 49 } as const;

/** What it can name, by its place in this list. Append only. */
export const gameRobotSay_BUILDS = [
  'thrusters', 'lifeSupport', 'reactor', 'negativeEnergy', 'ambient', 'gps', 'receiver', 'emitter', 'translator', 'battery', 'wheels', 'helix', 'radiation', 'light', 'magnetism', 'storage', 'grabbing', 'laser', 'computation', 'suitBattery',
] as const;
export type GameRobotSayBuild = (typeof gameRobotSay_BUILDS)[number];

export interface GameRobotSayFacts {
  /** Units of each material, 3 at most: more is said as 3 or more. */
  missing: GameComposition;
  build: GameRobotSayBuild | null;
}

/** Units: 2 bits each, up to 3 ("3u or more" is never wrong: it asks again); then what is built. A trip: the body in place of what is built. */
export function gameRobotSay_pack(missing: GameComposition, extra: number): number {
  return missing.reduce((sum, n, i) => sum + Math.min(3, n) * 4 ** i, 0) + extra * 4 ** gameMaterials_LIST.length;
}

export function gameRobotSay_unpack(packed: number): { missing: GameComposition; extra: number } {
  return { missing: gameMaterials_LIST.map((_, i) => Math.floor(packed / 4 ** i) % 4), extra: Math.floor(packed / 4 ** gameMaterials_LIST.length) };
}

function gameRobotSay_build(key: GameRobotSayBuild): number {
  return gameRobotSay_BUILDS.indexOf(key);
}

/** The next thing it says to the crew beside it: [phrase, c]. `turn` counts how often it spoke. */
export function gameRobotSay_next(state: GameState, robot: GameStateThing, turn: number): [number, number] {
  const list = gameRobotSay_list(state, robot);
  return list[turn % list.length];
}

export function gameRobotSay_list(state: GameState, robot: GameStateThing): [number, number][] {
  const P = gameRobotSay_PHRASE;
  if (robot.charge === 0) return [[gameRobot_PHRASE.needBattery, 0]];
  const list: [number, number][] = [];
  const next = gameRobotNext_of(state, robot);
  const lacks = !!next && gameComposition_total(next.missing) > 0;
  const ship = gameRobot_broken(state, robot);
  if (ship) {
    const near = gameRobot_getsTo(state, robot, ship);
    if (near && gameRobot_canMend(state, robot)) return [[gameRobot_PHRASE.repairing, 0]];
    if (gameRobotKit_of(state, robot).laser === 0) list.push([P.laser, 0]);
    if (next && lacks) list.push([near ? P.ship : P.part, gameRobotSay_pack(next.missing, gameRobotSay_build(next.build as GameRobotSayBuild))]);
    if (gameRobotSay_clue(state)) list.push([P.clue, 0]);
    return list.length ? list : [[gameRobot_PHRASE.needMaterials, 0]];
  }
  const patient = gameRobotSuit_patient(state, robot);
  if (gameRobotKit_of(state, robot).laser === 0) list.push([P.laser, 0]);
  else if (next && lacks) list.push(gameRobotSay_asks(state, next, patient));
  const site = gameDomeSite_find(state);
  if (!site) {
    if (gameRobotKit_of(state, robot).moves) list.push([P.domeFirst, 0]); // one that cannot walk could not lay it
  }
  else if (gameDomeSite_is(site)) {
    const missing = gameDomeSite_missing(state, site);
    list.push([P.dome, gameRobotSay_pack(missing, 0)]);
    const trip = gameRobotSay_trip(state, missing);
    if (trip) list.push(trip);
  } else list.push([P.goal, 0]);
  if (gameRobotSay_clue(state)) list.push([P.clue, 0]);
  return list.length ? list : [[gameRobot_PHRASE.offerCraft, 0]];
}

function gameRobotSay_asks(state: GameState, next: GameRobotNext, patient: GameStateThing | undefined): [number, number] {
  if (next.build !== 'suit') return [gameRobotSay_PHRASE.part, gameRobotSay_pack(next.missing, gameRobotSay_build(next.build as GameRobotSayBuild))];
  const broken = patient ? gameSuitBroken_of(state, patient)[0] : 'gps';
  return [gameRobotSay_PHRASE.suit, gameRobotSay_pack(next.missing, gameRobotSay_build(broken === 'battery' ? 'suitBattery' : broken))];
}

/** Where to fly: the CB with most of what is missing and is not here; null = it is all here. */
function gameRobotSay_trip(state: GameState, missing: GameComposition): [number, number] | null {
  const here = state.planet.bodyIndex;
  const gameRobotSay_has = (body: number) => gameMaterials_LIST.map((key, i) => (missing[i] > 0 && gameMaterialsCb_of(state.system, body).some((e) => e.key === key) ? 1 : 0));
  const own = gameRobotSay_has(here);
  let best: { body: number; units: number[]; total: number } | null = null;
  for (const { index, kind } of state.system.bodies) {
    if (index === here || kind === 'star') continue;
    const units = gameRobotSay_has(index).map((n, i) => (own[i] ? 0 : n));
    const total = gameComposition_total(units);
    if (total > (best?.total ?? 0)) best = { body: index, units, total };
  }
  return best && [gameRobotSay_PHRASE.travel, gameRobotSay_pack(best.units, best.body)];
}

/** Whether notes that nobody has read lie on this CB (gameClue). */
export function gameRobotSay_clue(state: GameState): boolean {
  const { tellers } = gamePast_chronicle(state.system, state.past);
  const type = thingTypes_id('record');
  for (const thing of state.things.values()) if (thing.type === type && thing.body === state.here && tellers[thing.value]?.clue && gameTales_told(state, thing.value) === 0) return true;
  return false;
}
