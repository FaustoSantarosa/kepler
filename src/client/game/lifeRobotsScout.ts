// @file Robots and raw materials: picking up what it needs within reach, cutting what is too big, going for what it sees or senses; and, when it sees nothing it needs, scouting: from place to place, looking (user 2026-12-27: a robot keeps scouting, mining and crafting by itself; decision 0126).
import { gameLiquid_lavaAt } from './gameLiquid';
import { gameMaterials_id } from './gameMaterials';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import { gameRobot_reserve } from './gameRobot';
import type { GameRobotKitSum } from './gameRobotKit';
import type { GameState, GameStateThing } from './gameState';
import { gameWorld_underSea } from './gameWorld';
import { hexGrid_ring } from './hexGrid';
import type { LifeMindOption } from './lifeMind';
import { lifeMind_ACTION, lifeMind_hops } from './lifeMind';
import config from './lifeRobots.config.json';
import type { LifeRobotsMaterialsPiece } from './lifeRobotsMaterials';
import { lifeRobotsMaterials_accepts, lifeRobotsMaterials_best, lifeRobotsMaterials_inReach, lifeRobotsMaterials_nearest, lifeRobotsMaterials_needs } from './lifeRobotsMaterials';
import { lifeRobotsWalk_can, lifeRobotsWalk_to } from './lifeRobotsWalk';

/** How far each stretch of a scouting trip goes (rings), and how many places it considers. */
const STRETCH = 16;
const TRIES = 8;
/** One act in this many it changes its mind: a place it walks round and round without getting there. */
const BORED = 60;

/** Its options about materials. `raw`: what lies on the CB; `allowed`: how far it goes. */
export function lifeRobotsScout_materials(state: GameState, robot: GameStateThing, kit: GameRobotKitSum, raw: readonly LifeRobotsMaterialsPiece[], allowed: (cell: number) => boolean): LifeMindOption[] {
  const S = config.scores;
  const A = lifeMind_ACTION;
  const options: LifeMindOption[] = [];
  const needs = lifeRobotsMaterials_needs(state, robot, kit);
  const iron = gameMaterials_id('iron');
  const lifeRobotsScout_wants = (pieces: readonly LifeRobotsMaterialsPiece[]) => lifeRobotsMaterials_best(state, robot, kit, needs, pieces);
  const small = lifeRobotsScout_wants(raw.filter((piece) => !piece.big && lifeRobotsMaterials_inReach(state, robot, kit, piece.thing)))
    ?? raw.find((piece) => !piece.big && piece.material === iron && lifeRobotsMaterials_inReach(state, robot, kit, piece.thing) && lifeRobotsMaterials_accepts(state, robot, iron, piece.units));
  if (small) options.push({ action: A.gather, score: S.gather, to: small.thing });
  const cutter = robot.charge > gameRobot_reserve(state, robot) ? kit.laser : 0;
  const big = lifeRobotsScout_wants(raw.filter((piece) => piece.big && piece.thing.layer === robot.layer && lifeRobotsMaterials_inReach(state, robot, kit, piece.thing, cutter)));
  if (big) options.push({ action: A.cut, score: S.cut, to: big.thing });
  if (!kit.moves) return options;
  // What it cannot walk to (across water, up a cliff) it does not go for: it would stand before it forever.
  const lifeRobotsScout_open = ({ thing, big: large }: LifeRobotsMaterialsPiece) => lifeRobotsWalk_can(state, robot, thing.cell, large ? Math.max(1, cutter) : kit.grabbing);
  const sight = kit.kinds.has('light') ? config.sightRings : config.sightRingsBare;
  const around = raw.filter((piece) => (!piece.big || cutter > 0) && piece.thing.layer === robot.layer && lifeMind_hops(state, robot.cell, piece.thing.cell) <= sight && allowed(piece.thing.cell));
  let seen = lifeRobotsScout_wants(around);
  if (seen && !lifeRobotsScout_open(seen)) seen = lifeRobotsScout_wants(around.filter(lifeRobotsScout_open));
  if (seen) options.push({ action: A.seekMaterial, score: S.seekMaterial, to: seen.thing });
  if (kit.kinds.has('magnetism') && lifeRobotsMaterials_accepts(state, robot, iron, 1)) {
    const near = lifeRobotsMaterials_nearest(state, robot, raw.filter(({ thing, material, big: large }) => material === iron && (!large || cutter > 0) && thing.layer === robot.layer && allowed(thing.cell)));
    // A big one, once within the laser's reach, it cuts: only for later, so no more urgent than going there.
    const cuts = near?.big && lifeRobotsMaterials_inReach(state, robot, kit, near.thing, cutter);
    if (near && (cuts || lifeRobotsScout_open(near))) options.push({ action: cuts ? A.cut : A.seekIron, score: S.seekIron, to: near.thing });
  }
  if (needs.length > 0 && robot.layer === 1 && robot.search <= state.header.tick) options.push({ action: A.scout, score: S.scout });
  return options;
}

/** One hop toward the place it wants to look at (robot.goal = its cell + 1); there, or when the way is closed, another one. */
export function lifeRobotsScout_step(state: GameState, robot: GameStateThing, allowed: (cell: number) => boolean): void {
  const lifeRobotsScout_roll = (n: number, salt: number) => gameRandom_below(n, state.header.seed, state.header.tick, robot.id + salt, gameRandom_PURPOSE.behavior);
  if (robot.goal === 0 || lifeMind_hops(state, robot.cell, robot.goal - 1) <= 2 || lifeRobotsScout_roll(BORED, 60) === 0) {
    const cells = hexGrid_ring(state.grid, robot.cell, STRETCH).slice(3 * (STRETCH / 2) * (STRETCH / 2 + 1));
    const tries = Array.from({ length: TRIES }, (_, i) => cells[lifeRobotsScout_roll(cells.length, 61 + i)]);
    const open = tries.filter((cell) => allowed(cell) && !gameLiquid_lavaAt(state, 1, cell));
    robot.goal = (open.find((cell) => !gameWorld_underSea(state, cell)) ?? open[0] ?? robot.cell) + 1; // landed in a lake: it wades
  }
  const { cell, cooldown } = robot;
  lifeRobotsWalk_to(state, robot, robot.goal - 1, 1);
  if (robot.cell === cell && cooldown === 0) robot.goal = 0;
}
