// @file What a radiation sensor gives a robot (decision 0066): the crew's robot tells over the comm whether the CB it arrived on has uranium, and searches its caves for some time; any robot sees uranium near it and grabs it.
//
// The sensor knows that there is uranium, not where. The search goes from place to place, picked at random in the caves:
// first the nearest cave with a hole, sometimes on to another. All of it is in the robot's own numbers (thing.scanned,
// search, goal), so a new host carries on. What is told on arrival, times and distances: lifeRobots.config.json (NPC lab).
import { config_TICK_RATE_HZ } from '../../shared/config';
import { gameCave_LAYER } from './gameCave';
import { gameEvents_KIND } from './gameEvents';
import { gameLiquid_lavaAt } from './gameLiquid';
import { gameMaterials_id } from './gameMaterials';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import { gameRobot_PHRASE, gameRobot_reserve } from './gameRobot';
import type { GameRobotKitSum } from './gameRobotKit';
import type { GameState, GameStateThing } from './gameState';
import { gameState_event } from './gameState';
import { hexGrid_ring } from './hexGrid';
import { lifeMind_hops } from './lifeMind';
import config from './lifeRobots.config.json';
import { lifeRobotsMaterials_accepts, lifeRobotsMaterials_inReach } from './lifeRobotsMaterials';
import { lifeRobotsWalk_can, lifeRobotsWalk_holes, lifeRobotsWalk_nearest, lifeRobotsWalk_reachable, lifeRobotsWalk_reaches, lifeRobotsWalk_to } from './lifeRobotsWalk';
import { lifeWalk_step } from './lifeWalk';
import { thingTypes_get } from './thingTypes';
import type { WorldCave } from './worldCave';
import { worldCave_KIND } from './worldCave';

/** Uranium lying on the entered CB (not what someone carries). */
export function lifeRobotsSearch_uranium(state: GameState): GameStateThing[] {
  const uranium = gameMaterials_id('uranium');
  return [...state.things.values()].filter((t) => t.material === uranium && t.holder === 0 && t.body === state.here && t.health > 0);
}

/** The crew's robot, once per arrival on a CB (or when it gets its sensor): tells what it senses, and starts the search. */
export function lifeRobotsSearch_arrive(state: GameState, robot: GameStateThing, kit: GameRobotKitSum, uranium: readonly GameStateThing[]): void {
  if (!kit.kinds.has('radiation') || robot.scanned === state.here || thingTypes_get(robot.type).key !== 'robot') return;
  robot.scanned = state.here;
  robot.goal = 0;
  robot.search = uranium.length > 0 ? state.header.tick + config.uranium.searchSeconds * config_TICK_RATE_HZ : 0;
  if (config.report.uranium) gameState_event(state, gameEvents_KIND.say, robot.id, uranium.length > 0 ? gameRobot_PHRASE.uraniumHere : gameRobot_PHRASE.uraniumNone);
}

/** Whether it can take uranium at all: a sensor to see it, an arm, room in its storages. */
function lifeRobotsSearch_able(state: GameState, robot: GameStateThing, kit: GameRobotKitSum): boolean {
  return kit.grabbing > 0 && kit.kinds.has('radiation') && lifeRobotsMaterials_accepts(state, robot, gameMaterials_id('uranium'), 1);
}

/** The nearest uranium it sees and can get to: on its layer (in a cave: the same one), within `seeRings`; or in a cave under its reach. */
export function lifeRobotsSearch_seen(state: GameState, robot: GameStateThing, kit: GameRobotKitSum, uranium: readonly GameStateThing[]): GameStateThing | undefined {
  if (uranium.length === 0 || !lifeRobotsSearch_able(state, robot, kit)) return undefined;
  const cave = robot.layer === gameCave_LAYER ? state.cave : null;
  const cutter = robot.charge > gameRobot_reserve(state, robot) ? kit.laser : 0;
  const lifeRobotsSearch_arm = (thing: GameStateThing) => (thingTypes_get(thing.type).size === 'large' ? cutter : kit.grabbing); // what it takes it with
  const near = uranium
    .filter((thing) => lifeRobotsSearch_arm(thing) > 0 && (thing.layer === robot.layer || thingTypes_get(thing.type).size !== 'large'))
    .map((thing) => ({ thing, hops: lifeMind_hops(state, robot.cell, thing.cell) }))
    .filter(({ thing, hops }) => (thing.layer === robot.layer || lifeRobotsMaterials_inReach(state, robot, kit, thing)) && thing.holder === 0 && thing.flight === 0 && hops <= config.uranium.seeRings && (!cave || cave.system[thing.cell] === cave.system[robot.cell]))
    .sort((a, b) => a.hops - b.hops || a.thing.id - b.thing.id);
  return near.find(({ thing, hops }) => lifeRobotsMaterials_inReach(state, robot, kit, thing, lifeRobotsSearch_arm(thing)) || (hops > 1 && kit.moves && (cave ? lifeRobotsWalk_reaches(state, robot, thing.cell) : lifeRobotsWalk_can(state, robot, thing.cell, lifeRobotsSearch_arm(thing)))))?.thing;
}

/** Whether it is in its search time, with uranium still lying there, and could bring some. */
export function lifeRobotsSearch_wants(state: GameState, robot: GameStateThing, kit: GameRobotKitSum, uranium: readonly GameStateThing[]): boolean {
  return robot.search > state.header.tick && robot.scanned === state.here && uranium.length > 0
    && kit.moves && lifeRobotsSearch_able(state, robot, kit);
}

/** One hop of the search: toward its goal, a new one once there or when the way is closed. `near`: how far it goes (lifeRobots_allowed). */
export function lifeRobotsSearch_step(state: GameState, robot: GameStateThing, near: (cell: number) => boolean, uranium: readonly GameStateThing[]): void {
  if (!uranium.some((thing) => thing.layer === gameCave_LAYER) && robot.layer !== gameCave_LAYER) return lifeRobotsSearch_surface(state, robot, near);
  const inside = robot.layer === gameCave_LAYER;
  if (robot.goal === 0 || (inside && lifeMind_hops(state, robot.cell, robot.goal - 1) <= 1)) robot.goal = lifeRobotsSearch_goal(state, robot, near) + 1;
  if (robot.goal === 0) return;
  const { cell, cooldown } = robot;
  lifeRobotsWalk_to(state, robot, robot.goal - 1, gameCave_LAYER);
  if (robot.cell !== cell || cooldown > 0 || !inside !== (robot.layer !== gameCave_LAYER)) return;
  robot.goal = 0; // the way is closed: another goal, and on the surface a step aside first
  if (inside) return;
  const ring = hexGrid_ring(state.grid, cell, 1);
  lifeWalk_step(state, robot, undefined, ring[gameRandom_below(ring.length, state.header.seed, state.header.tick, robot.id + 24, gameRandom_PURPOSE.behavior)], 1);
}

/** A CB whose uranium lies on the surface (a system without caves, or caves full of lava): from place to place there. */
function lifeRobotsSearch_surface(state: GameState, robot: GameStateThing, near: (cell: number) => boolean): void {
  if (robot.goal === 0 || lifeMind_hops(state, robot.cell, robot.goal - 1) <= 1) {
    const cells = Array.from({ length: 12 }, (_, i) => gameRandom_below(state.grid.cellCount, state.header.seed, state.header.tick, robot.id + 40 + i, gameRandom_PURPOSE.behavior));
    robot.goal = (cells.find(near) ?? robot.cell) + 1;
  }
  const { cell, cooldown } = robot;
  lifeRobotsWalk_to(state, robot, robot.goal - 1, 1);
  if (robot.cell === cell && cooldown === 0) robot.goal = 0; // the way is closed: another place
}

/** A cell to search next: anywhere it can walk to in its cave or, now and then, in another; from the surface, in the cave with the nearest hole. -1: no cave to go into. */
function lifeRobotsSearch_goal(state: GameState, robot: GameStateThing, near: (cell: number) => boolean): number {
  const cave = state.cave as WorldCave;
  const lifeRobotsSearch_roll = (n: number, salt: number) => gameRandom_below(n, state.header.seed, state.header.tick, robot.id + salt, gameRandom_PURPOSE.behavior);
  const systems = [...lifeRobotsWalk_holes(cave)].filter(([system, holes]) => holes.some(near) && lifeRobotsSearch_cells(state, cave, system).length > 0);
  if (systems.length === 0) return -1;
  let cells: number[];
  if (robot.layer === gameCave_LAYER) {
    const others = systems.filter(([other]) => other !== cave.system[robot.cell]);
    const leaves = others.length > 0 && lifeRobotsSearch_roll(100, 21) < config.uranium.otherCavePercent;
    cells = leaves ? lifeRobotsSearch_cells(state, cave, others[lifeRobotsSearch_roll(others.length, 22)][0]) : lifeRobotsWalk_reachable(state, robot);
  } else cells = lifeRobotsSearch_cells(state, cave, cave.system[lifeRobotsWalk_nearest(state, robot.cell, systems.flatMap(([, holes]) => holes))]);
  const allowed = cells.filter(near);
  return allowed.length > 0 ? allowed[lifeRobotsSearch_roll(allowed.length, 23)] : cells[lifeRobotsSearch_roll(cells.length, 23)];
}

/** Each cave system's floor without lava, worked out once per world. */
const floors = new WeakMap<WorldCave, Map<number, number[]>>();

function lifeRobotsSearch_cells(state: GameState, cave: WorldCave, system: number): number[] {
  let map = floors.get(cave);
  if (!map) {
    map = new Map();
    for (let c = 0; c < cave.kind.length; c++) {
      if (cave.kind[c] !== worldCave_KIND.open || gameLiquid_lavaAt(state, gameCave_LAYER, c)) continue;
      const list = map.get(cave.system[c]);
      if (list) list.push(c);
      else map.set(cave.system[c], [c]);
    }
    floors.set(cave, map);
  }
  return map.get(system) ?? [];
}
