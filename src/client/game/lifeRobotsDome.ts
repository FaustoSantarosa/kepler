// @file The crew's robot and its dome (gameDomeSite): with the ship whole it lays the foundations, then brings what it can spare: what its next build does not take. And a weapon now and then, from what is left over, simply because she can (user 2026-12-27, decision 0126).
import type { GameComposition } from './gameComposition';
import { gameComposition_from, gameComposition_none, gameComposition_total } from './gameComposition';
import { gameDomeSite_FIRST, gameDomeSite_bring, gameDomeSite_cell, gameDomeSite_find, gameDomeSite_is, gameDomeSite_lay, gameDomeSite_missing } from './gameDomeSite';
import { gameMaterials_id } from './gameMaterials';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import { gameRobot_broken } from './gameRobot';
import { gameRobotCraft_start } from './gameRobotCraft';
import type { GameRobotKitSum } from './gameRobotKit';
import { gameRobotLoad_units } from './gameRobotLoad';
import { gameRobotNext_of } from './gameRobotNext';
import type { GameState, GameStateThing } from './gameState';
import type { GameWeaponsKey } from './gameWeapons';
import { gameWeapons_MADE, gameWeapons_key } from './gameWeapons';
import type { LifeMindOption } from './lifeMind';
import { lifeMind_ACTION, lifeMind_hops } from './lifeMind';
import config from './lifeRobots.config.json';
import { lifeRobotsWalk_to, lifeRobotsWalk_way } from './lifeRobotsWalk';
import { lifeWalk_faceToward } from './lifeWalk';
import { thingTypes_get, thingTypes_id } from './thingTypes';

/** How near it works on the dome: beside it (rings from its middle). */
const RINGS = 4;
/** Weapons lying about, from which it makes no more; and the laser level that makes those of science fiction. */
const ENOUGH = 2;
const FINE = 2;
const FINE_KEYS: readonly GameWeaponsKey[] = ['blaster', 'saber'];

/** What of its load its next build does not take. */
function lifeRobotsDome_spare(state: GameState, robot: GameStateThing): GameComposition {
  const next = gameRobotNext_of(state, robot)?.cost ?? gameComposition_none();
  return gameRobotLoad_units(state, robot).map((n, i) => Math.max(0, n - next[i]));
}

/** Units it still wants for the dome (all it takes, before it is laid): none unless it is the crew's robot. */
export function lifeRobotsDome_needs(state: GameState, robot: GameStateThing): GameComposition {
  const site = lifeRobotsDome_builds(state, robot) ? gameDomeSite_find(state) : undefined;
  return site && gameDomeSite_is(site) ? gameDomeSite_missing(state, site) : gameComposition_none();
}

function lifeRobotsDome_builds(state: GameState, robot: GameStateThing): boolean {
  return thingTypes_get(robot.type).key === 'robot' && !gameRobot_broken(state, robot);
}

/** The options these give it now. `ship`: the crew's, landed here. */
export function lifeRobotsDome_options(state: GameState, robot: GameStateThing, kit: GameRobotKitSum, ship: GameStateThing | undefined, allowed: (cell: number) => boolean): LifeMindOption[] {
  if (!ship || robot.layer !== 1 || kit.laser === 0 || !kit.moves || !lifeRobotsDome_builds(state, robot)) return [];
  const spare = lifeRobotsDome_spare(state, robot);
  if (gameComposition_total(spare) === 0) return [];
  const A = lifeMind_ACTION;
  const site = gameDomeSite_find(state);
  const building = !!site && gameDomeSite_is(site);
  if (!site && spare[gameMaterials_id('iron')] >= gameDomeSite_FIRST && lifeRobotsDome_room(state, robot, ship, allowed)) return [{ action: A.dome, score: config.scores.dome, to: ship }];
  const missing = building ? gameDomeSite_missing(state, site) : gameComposition_none();
  if (building && site.body === robot.body && allowed(site.cell) && missing.some((n, i) => n > 0 && spare[i] > 0)) return [{ action: A.dome, score: config.scores.dome, to: site }];
  return lifeRobotsDome_weapon(state, robot, kit, spare.map((n, i) => Math.max(0, n - missing[i]))) ? [{ action: A.craftWeapon, score: config.scores.craftWeapon }] : [];
}

/** Whether there is ground for it that the robot may go to: without it, it does something else. */
function lifeRobotsDome_room(state: GameState, robot: GameStateThing, ship: GameStateThing, allowed: (cell: number) => boolean): boolean {
  const cell = gameDomeSite_cell(state, ship, robot);
  return cell >= 0 && allowed(cell);
}

/** Which weapon it would make of this. */
function lifeRobotsDome_weapon(state: GameState, robot: GameStateThing, kit: GameRobotKitSum, spare: GameComposition): GameWeaponsKey | undefined {
  if (robot.charge < 2) return undefined;
  let lying = 0;
  for (const thing of state.things.values()) if (thing.body === robot.body && thing.holder === 0 && gameWeapons_key(thing)) lying++;
  if (lying >= ENOUGH) return undefined;
  const can = gameWeapons_MADE.filter((key) => (kit.laser >= FINE || !FINE_KEYS.includes(key)) && gameComposition_from(thingTypes_get(thingTypes_id(key)).composition).every((n, i) => n <= spare[i]));
  return can[gameRandom_below(Math.max(1, can.length), state.header.seed, Math.floor(state.header.tick / 1200), robot.id + 51, gameRandom_PURPOSE.behavior)];
}

/** A hop toward it; when something is in the way, round it by a search. */
function lifeRobotsDome_go(state: GameState, robot: GameStateThing, cell: number): void {
  const { cell: at, cooldown } = robot;
  lifeRobotsWalk_to(state, robot, cell, 1);
  if (robot.cell === at && cooldown === 0) lifeRobotsWalk_way(state, robot, cell, 1, RINGS);
}

export function lifeRobotsDome_do(state: GameState, robot: GameStateThing, kit: GameRobotKitSum, { action, to }: LifeMindOption): void {
  const spare = lifeRobotsDome_spare(state, robot);
  if (action === lifeMind_ACTION.craftWeapon) {
    const site = gameDomeSite_find(state);
    const missing = site && gameDomeSite_is(site) ? gameDomeSite_missing(state, site) : gameComposition_none();
    const weapon = lifeRobotsDome_weapon(state, robot, kit, spare.map((n, i) => Math.max(0, n - missing[i])));
    if (weapon) gameRobotCraft_start(state, robot, { kind: 'battery', place: 0, least: 1, level: 1, loose: true, weapon });
    return;
  }
  if (!to) return;
  const site = gameDomeSite_is(to) ? to : undefined;
  const cell = site?.cell ?? gameDomeSite_cell(state, to, robot);
  if (cell < 0) return;
  if (lifeMind_hops(state, robot.cell, cell) > RINGS) return lifeRobotsDome_go(state, robot, cell);
  robot.facing = lifeWalk_faceToward(state, robot, cell);
  if (!site) return void gameDomeSite_lay(state, robot, cell);
  gameDomeSite_bring(state, robot, site, gameDomeSite_missing(state, site).map((n, i) => Math.min(n, spare[i])));
}
