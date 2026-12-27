// @file The robots' own minds (the crew's robot and other missions' and alien species' otherRobot): options allowed by their parts (gameRobotKit), the highest score wins, like any NPC (lifeMind).
//
// In order (LIFE.md §17, decision 0078): out of battery, it goes to charge and wants nothing else until full
// (gameRobotCharge); a tank for whoever fired an emergency flare (lifeRobotsRescue); repairing its ship with its load (gameRobotMend); uranium (lifeRobotsSearch); fitting a loose part in
// reach; with nothing of its ship broken, mending a crew member's suit (gameRobotSuit); crafting or upgrading a part (gameRobotCraft); picking up a material it needs in reach, or cutting a rock of it too
// big to load (gameRobotCut); going to a loose part it senses (magnetism); to a material it sees (vision); home
// when too far; to the nearest iron (magnetism), cutting it if big; wandering. How far from home it goes, for anything: by its computing.
// Reach = its grabbing level. Without a grabber and a storage it never goes looking for materials; with no battery part
// it stands still. While it crafts, cuts or repairs it decides nothing. While someone is about to do something to it, it stands still
// (lifeParts_holds). Called from the crew ship, it only goes there and in (gameRobotShip), once done crafting or cutting.
import { gameConversation_holds } from './gameConversation';
import { gameCrashRobot_arrive } from './gameCrashRobot';
import { gameEvents_KIND } from './gameEvents';
import { gameMaterials_id } from './gameMaterials';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import { gameRobot_broken, gameRobot_canMend, gameRobot_reserve } from './gameRobot';
import { gameRobotBreak_fit } from './gameRobotBreak';
import { gameRobotCharge_act, gameRobotCharge_nearest, gameRobotCharge_wants } from './gameRobotCharge';
import { gameRobotCraft_start, gameRobotCraft_tick, gameRobotCraft_wanted } from './gameRobotCraft';
import { gameRobotCut_IS, gameRobotCut_start, gameRobotCut_tick } from './gameRobotCut';
import type { GameRobotKitSum } from './gameRobotKit';
import { gameRobotKit_of, gameRobotKit_place } from './gameRobotKit';
import { gameRobotLoad_for, gameRobotLoad_put } from './gameRobotLoad';
import { gameRobotMend_IS, gameRobotMend_start, gameRobotMend_tick } from './gameRobotMend';
import { gameRobotSuit_can, gameRobotSuit_patient, gameRobotSuit_start, gameRobotSuit_tick } from './gameRobotSuit';
import { gameRobotShip_atDoor, gameRobotShip_enter } from './gameRobotShip';
import { gameShipFront_keepsOut, gameShipFront_waits } from './gameShipFront';
import type { GameState, GameStateThing } from './gameState';
import { gameState_event } from './gameState';
import { gameSuitBroken_MENDING } from './gameSuitBroken';
import { hexGrid_ring } from './hexGrid';
import type { LifeMindOption } from './lifeMind';
import { lifeMind_ACTION, lifeMind_aim, lifeMind_best, lifeMind_hops } from './lifeMind';
import { lifeParts_holds } from './lifeParts';
import config from './lifeRobots.config.json';
import type { LifeRobotsMaterialsPiece } from './lifeRobotsMaterials';
import { lifeRobotsMaterials_accepts, lifeRobotsMaterials_best, lifeRobotsMaterials_inReach, lifeRobotsMaterials_lying, lifeRobotsMaterials_nearest, lifeRobotsMaterials_needs } from './lifeRobotsMaterials';
import { lifeRobotsRescue_do, lifeRobotsRescue_option } from './lifeRobotsRescue';
import { lifeRobotsSearch_arrive, lifeRobotsSearch_seen, lifeRobotsSearch_step, lifeRobotsSearch_uranium, lifeRobotsSearch_wants } from './lifeRobotsSearch';
import { lifeRobotsWalk_to, lifeRobotsWalk_way } from './lifeRobotsWalk';
import { lifeWalk_faceToward, lifeWalk_step } from './lifeWalk';
import { thingTypes_get, thingTypes_id } from './thingTypes';

/**
 * Numbers in lifeRobots.config.json (NPC lab). They act on the music (user 2026-12-24): once every
 * `musicSteps` steps of the score (an eighth note, 0.3–0.5 s), so faster music makes them faster; one hop at most per act.
 * homeRings = how far from their home (the crew's robot: its ship) they go with computing 1; at wholeCbAt, anywhere.
 * chargeRings = rings from its middle at which a robot come to charge stops: by the reactor (gameRobotCharge_TUNING.rings);
 * repairing its ship too. suitRings = how near an astronaut it mends the suit. sightRings = how far a vision sensor sees materials.
 * hurtPerPart: gameRobotBreak. scores = each option's priority: the highest it can do now wins (wandering up to 9 more).
 * report, uranium: lifeRobotsSearch; ship: gameRobotShip.
 */
export const lifeRobots_TUNING = config;

/** Other missions' homes; the crew robot's is its ship. */
const HOMES = ['otherShip', 'base', 'dwelling'];

/** What the crew's robot does while the crew comes out of the ship: nothing that takes it across the door. */
function lifeRobots_stays(action: number): boolean {
  const A = lifeMind_ACTION;
  return ([A.idle, A.wander, A.recharge, A.fitPart, A.selfCraft, A.gather, A.cut] as number[]).includes(action);
}

/** What lies on the entered CB for robots, found once a tick. */
interface LifeRobotsLying {
  parts: GameStateThing[];
  uranium: GameStateThing[];
  raw: LifeRobotsMaterialsPiece[];
}

export function lifeRobots_tick(state: GameState): void {
  const T = lifeRobots_TUNING;
  const { music } = state;
  const types = [thingTypes_id('robot'), thingTypes_id('otherRobot')];
  let lying: LifeRobotsLying | null = null;
  for (const robot of state.things.values()) {
    if (!types.includes(robot.type) || robot.holder !== 0 || robot.body !== state.here || robot.health <= 0 || robot.called < 0) continue;
    gameCrashRobot_arrive(state, robot);
    if (robot.craft > 0) {
      if (robot.craft === gameRobotCut_IS) gameRobotCut_tick(state, robot);
      else if (robot.craft === gameRobotMend_IS) gameRobotMend_tick(state, robot);
      else if (robot.craft === gameSuitBroken_MENDING) gameRobotSuit_tick(state, robot);
      else gameRobotCraft_tick(state, robot);
      continue;
    }
    const turn = (music?.score.step ?? 0) + robot.id;
    if (!music?.beat || turn % T.musicSteps !== 0) continue;
    lying ??= { parts: lifeRobots_looseParts(state), uranium: lifeRobotsSearch_uranium(state), raw: lifeRobotsMaterials_lying(state) };
    const kit = gameRobotKit_of(state, robot);
    if (kit.computing === 0) continue; // its parts are not known (no renderer)
    const act = turn / T.musicSteps;
    gameRobotCharge_act(state, robot, kit.battery, act);
    lifeRobotsSearch_arrive(state, robot, kit, lying.uranium);
    const rescue = lifeRobotsRescue_option(state, robot, kit, lifeRobots_home(state, robot, true));
    const talks = gameConversation_holds(state, robot);
    if (!rescue && (talks || lifeParts_holds(state, robot))) {
      robot.action = lifeMind_ACTION.idle;
      robot.target = 0;
      // Whoever waits beside it may be waiting for just this.
      const patient = talks || !gameRobotSuit_can(state, robot) ? undefined : gameRobotSuit_patient(state, robot);
      if (patient && lifeRobots_beside(state, robot, patient)) gameRobotSuit_start(state, robot, patient);
      continue;
    }
    if (!rescue && robot.called > 0 && lifeRobots_called(state, robot, kit)) continue;
    const options = lifeRobots_options(state, robot, kit, lying);
    if (rescue && options[0].action !== lifeMind_ACTION.recharge) options.push(rescue);
    const best = lifeMind_best(gameShipFront_waits(state, robot) ? options.filter((o) => lifeRobots_stays(o.action)) : options);
    lifeMind_aim(robot, best.action, best.to?.id ?? 0);
    lifeRobots_do(state, robot, best, lying);
  }
}

/** Called by a player in the crew ship: there, and in. False when it cannot come. */
function lifeRobots_called(state: GameState, robot: GameStateThing, kit: GameRobotKitSum): boolean {
  const ship = lifeRobots_home(state, robot, true);
  if (!ship || kit.battery === 0) return false;
  const there = gameRobotShip_atDoor(state, robot, ship);
  if (!there && !kit.moves) return false;
  lifeMind_aim(robot, lifeMind_ACTION.board, ship.id);
  if (there) gameRobotShip_enter(state, robot, ship);
  else lifeRobots_go(state, robot, ship);
  return true;
}

/** Robot parts lying loose on the entered planet. */
function lifeRobots_looseParts(state: GameState): GameStateThing[] {
  const type = thingTypes_id('robotPart');
  return [...state.things.values()].filter((t) => t.type === type && t.holder === 0 && t.body === state.here && t.health > 0);
}

/** How many cells from home its computing lets it go: from homeRings at 1 to half way round the CB. */
export function lifeRobots_distance(state: GameState, computing: number): number {
  const { homeRings, wholeCbAt } = lifeRobots_TUNING;
  const whole = Math.max(homeRings, Math.floor(Math.sqrt(state.grid.cellCount * 68) / 10));
  return homeRings + Math.floor(((whole - homeRings) * (Math.min(computing, wholeCbAt) - 1)) / (wholeCbAt - 1));
}

/** Whether a cell is no farther from its home than it goes (no home here: anywhere). */
function lifeRobots_allowed(state: GameState, robot: GameStateThing, computing: number): (cell: number) => boolean {
  const home = lifeRobots_home(state, robot, thingTypes_get(robot.type).key === 'robot');
  const limit = lifeRobots_distance(state, computing);
  return (cell) => !home || lifeMind_hops(state, home.cell, cell) <= limit;
}

/** What this robot may do now, scored. */
function lifeRobots_options(state: GameState, robot: GameStateThing, kit: GameRobotKitSum, lying: LifeRobotsLying): LifeMindOption[] {
  const T = lifeRobots_TUNING;
  const S = T.scores;
  const A = lifeMind_ACTION;
  const options: LifeMindOption[] = [{ action: A.idle, score: S.idle }];
  if (kit.battery === 0) return options;
  const home = lifeRobots_home(state, robot, thingTypes_get(robot.type).key === 'robot');
  const ship = gameRobot_broken(state, robot);
  const mends = !!ship && gameRobot_canMend(state, robot);
  // With the battery it has left it repairs the reactor that would charge it.
  if (gameRobotCharge_wants(robot, kit.battery) && !(mends && gameRobot_reserve(state, robot) > 0)) return [{ action: A.recharge, score: 0, to: gameRobotCharge_nearest(state, robot) ?? home }];
  if (mends && (kit.moves || lifeMind_hops(state, robot.cell, ship.cell) <= T.chargeRings + 1)) options.push({ action: A.mend, score: S.mend, to: ship });
  const seen = lifeRobotsSearch_seen(state, robot, kit, lying.uranium);
  if (seen) options.push({ action: A.grabUranium, score: S.grabUranium, to: seen });
  if (lifeRobotsSearch_wants(state, robot, kit, lying.uranium)) options.push({ action: A.searchUranium, score: S.searchUranium });
  const allowed = lifeRobots_allowed(state, robot, kit.computing);
  if (kit.grabbing > 0) {
    const parts = lying.parts.filter((part) => part.holder === 0 && gameRobotKit_place(state, robot, part.species, part.value) > 0);
    const near = lifeRobots_nearest(state, robot, parts.filter((part) => lifeRobotsMaterials_inReach(state, robot, kit, part)));
    if (near) options.push({ action: A.fitPart, score: S.fitPart, to: near });
    const sensed = kit.moves && kit.kinds.has('magnetism') ? lifeRobots_nearest(state, robot, parts.filter((part) => part.layer === robot.layer && allowed(part.cell))) : undefined;
    if (sensed) options.push({ action: A.seekPart, score: S.seekPart, to: sensed });
  }
  const patient = gameRobotSuit_can(state, robot) ? gameRobotSuit_patient(state, robot) : undefined;
  if (patient && (kit.moves ? allowed(patient.cell) : lifeRobots_beside(state, robot, patient))) options.push({ action: A.mendSuit, score: S.mendSuit, to: patient });
  if (gameRobotCraft_wanted(state, robot)) options.push({ action: A.selfCraft, score: S.selfCraft });
  if (kit.grabbing > 0 && kit.stores.length > 0) options.push(...lifeRobots_materials(state, robot, kit, lying.raw, allowed));
  if (!kit.moves) return options;
  if (home && (robot.layer !== home.layer || !allowed(robot.cell))) options.push({ action: A.home, score: S.home, to: home });
  else options.push({ action: A.wander, score: S.wander + gameRandom_below(10, state.header.seed, state.header.tick, robot.id, gameRandom_PURPOSE.behavior) });
  return options;
}

/** Picking up, cutting and going for raw materials. */
function lifeRobots_materials(state: GameState, robot: GameStateThing, kit: GameRobotKitSum, raw: readonly LifeRobotsMaterialsPiece[], allowed: (cell: number) => boolean): LifeMindOption[] {
  const T = lifeRobots_TUNING;
  const A = lifeMind_ACTION;
  const options: LifeMindOption[] = [];
  const needs = lifeRobotsMaterials_needs(state, robot, kit);
  const iron = gameMaterials_id('iron');
  const lifeRobots_wants = (pieces: readonly LifeRobotsMaterialsPiece[]) => lifeRobotsMaterials_best(state, robot, kit, needs, pieces);
  const small = lifeRobots_wants(raw.filter((piece) => !piece.big && lifeRobotsMaterials_inReach(state, robot, kit, piece.thing)))
    ?? raw.find((piece) => !piece.big && piece.material === iron && lifeRobotsMaterials_inReach(state, robot, kit, piece.thing) && lifeRobotsMaterials_accepts(state, robot, iron, piece.units));
  if (small) options.push({ action: A.gather, score: T.scores.gather, to: small.thing });
  const cutter = robot.charge > gameRobot_reserve(state, robot) ? kit.laser : 0;
  const big = lifeRobots_wants(raw.filter((piece) => piece.big && piece.thing.layer === robot.layer && lifeRobotsMaterials_inReach(state, robot, kit, piece.thing, cutter)));
  if (big) options.push({ action: A.cut, score: T.scores.cut, to: big.thing });
  if (!kit.moves) return options;
  const seen = kit.kinds.has('light') ? lifeRobots_wants(raw.filter(({ thing }) => thing.layer === robot.layer && lifeMind_hops(state, robot.cell, thing.cell) <= T.sightRings && allowed(thing.cell))) : undefined;
  if (seen) options.push({ action: A.seekMaterial, score: T.scores.seekMaterial, to: seen.thing });
  if (kit.kinds.has('magnetism') && lifeRobotsMaterials_accepts(state, robot, iron, 1)) {
    const near = lifeRobotsMaterials_nearest(state, robot, raw.filter(({ thing, material, big: large }) => material === iron && (!large || cutter > 0) && thing.layer === robot.layer && allowed(thing.cell)));
    // A big one, once within the laser's reach, it cuts: only for later, so no more urgent than going there.
    const cuts = near?.big && lifeRobotsMaterials_inReach(state, robot, kit, near.thing, cutter);
    if (near) options.push({ action: cuts ? A.cut : A.seekIron, score: T.scores.seekIron, to: near.thing });
  }
  return options;
}

function lifeRobots_do(state: GameState, robot: GameStateThing, best: LifeMindOption, lying: LifeRobotsLying): void {
  const A = lifeMind_ACTION;
  const { to, action } = best;
  if (action === A.wander) return lifeRobots_wander(state, robot);
  if (action === A.selfCraft) return gameRobotCraft_start(state, robot, gameRobotCraft_wanted(state, robot));
  const kit = gameRobotKit_of(state, robot);
  if (action === A.fetchTank || action === A.searchTank || action === A.bringTank) {
    if (lifeRobotsRescue_do(state, robot, kit, best) || (to && lifeRobotsWalk_way(state, robot, to.cell, to.layer))) return;
    return to ? lifeRobots_go(state, robot, to) : lifeRobots_wander(state, robot);
  }
  if (action === A.searchUranium) return lifeRobotsSearch_step(state, robot, lifeRobots_allowed(state, robot, kit.computing), lying.uranium);
  if (!to) return;
  switch (action) {
    case A.fitPart:
      robot.facing = lifeWalk_faceToward(state, robot, to.cell);
      if (gameRobotBreak_fit(state, robot, to)) gameState_event(state, gameEvents_KIND.grab, to.id, robot.id);
      return;
    case A.grabUranium: case A.gather: {
      if (!lifeRobotsMaterials_inReach(state, robot, kit, to)) return lifeRobotsWalk_to(state, robot, to.cell, to.layer);
      const store = gameRobotLoad_for(state, robot, to);
      robot.facing = lifeWalk_faceToward(state, robot, to.cell);
      if (store < 0) return;
      gameRobotLoad_put(state, robot, to, store);
      gameState_event(state, gameEvents_KIND.grab, to.id, robot.id);
      return;
    }
    case A.cut: return gameRobotCut_start(state, robot, to);
    case A.recharge: case A.mend:
      if (robot.layer !== to.layer || lifeMind_hops(state, robot.cell, to.cell) > lifeRobots_TUNING.chargeRings) {
        if (kit.moves) lifeRobots_go(state, robot, to);
        if (action === A.recharge || kit.moves) return;
      }
      if (action === A.mend) gameRobotMend_start(state, robot, to);
      return;
    case A.mendSuit:
      if (lifeRobots_beside(state, robot, to)) gameRobotSuit_start(state, robot, to);
      else lifeRobots_go(state, robot, to);
      return;
    case A.seekPart: case A.home: case A.seekMaterial: case A.seekIron:
      return lifeRobots_go(state, robot, to);
    default:
  }
}

/** Near enough to an astronaut to mend the suit. */
function lifeRobots_beside(state: GameState, robot: GameStateThing, astro: GameStateThing): boolean {
  return robot.layer === astro.layer && lifeMind_hops(state, robot.cell, astro.cell) <= lifeRobots_TUNING.suitRings;
}

/** A hop toward a thing; when the way is closed, a step aside. */
function lifeRobots_go(state: GameState, robot: GameStateThing, to: GameStateThing): void {
  const { cell, layer, cooldown } = robot;
  lifeRobotsWalk_to(state, robot, to.cell, to.layer);
  if (robot.cell === cell && robot.layer === layer && cooldown === 0 && layer === 1) lifeRobots_wander(state, robot);
}

function lifeRobots_wander(state: GameState, robot: GameStateThing): void {
  robot.following = 0;
  const near = hexGrid_ring(state.grid, robot.cell, 1).filter((c) => !gameShipFront_keepsOut(state, robot, c));
  if (near.length > 0) lifeWalk_step(state, robot, undefined, near[gameRandom_below(near.length, state.header.seed, state.header.tick, robot.id + 7, gameRandom_PURPOSE.behavior)], 1);
}

/** The nearest of these parts (hops; a tie: the oldest). */
function lifeRobots_nearest(state: GameState, robot: GameStateThing, parts: readonly GameStateThing[]): GameStateThing | undefined {
  let best: { thing: GameStateThing; hops: number } | undefined;
  for (const part of parts) {
    const hops = lifeMind_hops(state, robot.cell, part.cell);
    if (!best || hops < best.hops || (hops === best.hops && part.id < best.thing.id)) best = { thing: part, hops };
  }
  return best?.thing;
}

/** The nearest structure of its group on its planet (the crew's robot: the crew ship). */
function lifeRobots_home(state: GameState, robot: GameStateThing, crew: boolean): GameStateThing | undefined {
  let best: GameStateThing | undefined;
  let bestHops = Infinity;
  const ship = thingTypes_id('ship');
  for (const thing of state.things.values()) {
    if (thing.body !== robot.body) continue;
    if (crew ? thing.type !== ship : thing.species !== robot.species || !HOMES.includes(thingTypes_get(thing.type).key)) continue;
    const hops = lifeMind_hops(state, robot.cell, thing.cell);
    if (hops < bestHops) {
      best = thing;
      bestHops = hops;
    }
  }
  return best;
}
