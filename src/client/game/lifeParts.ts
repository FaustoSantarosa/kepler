// @file NPC astronauts and robot parts: when they have nothing better to do they fetch loose parts and fit them to a robot, any group's they do not dislike; and robots standing still for whoever is about to do something to them.
//
// Numbers: lifeNpc.config.json `astronauts.parts` (NPC lab). They look for parts within lookRings, only when a robot that
// takes them is within robotRings, and only fit robots of a group they feel assembleAbove or more for (7 = neutral; their
// own always). Fitting one betters what that group thinks of them by `opinion` (gameHands_assemble, players too).
import { gameActions_ON_ROBOT, gameActions_fits, gameActions_pick } from './gameActions';
import { gameEvents_KIND } from './gameEvents';
import { gameHands_assemble } from './gameHands';
import { gameRobotKit_group, gameRobotKit_isRobot } from './gameRobotKit';
import type { GameState, GameStateThing } from './gameState';
import { gameState_SLOT, gameState_event, gameState_inSlot, gameState_setHolder } from './gameState';
import { hexGrid_ring } from './hexGrid';
import type { LifeMind, LifeMindOption } from './lifeMind';
import { lifeMind_ACTION, lifeMind_hops, lifeMind_walk } from './lifeMind';
import config from './lifeNpc.config.json';
import { lifeOpinion_felt, lifeOpinion_group } from './lifeOpinion';
import { lifeWalk_faceToward } from './lifeWalk';
import { thingTypes_get } from './thingTypes';

const T = config.astronauts.parts;

/** Loose robot parts and the robots of the entered planet, found once a tick. */
export interface LifePartsLoose {
  parts: GameStateThing[];
  robots: GameStateThing[];
}

export function lifeParts_loose(state: GameState): LifePartsLoose {
  const found: LifePartsLoose = { parts: [], robots: [] };
  for (const thing of state.things.values()) {
    if (thing.body !== state.here || thing.holder !== 0 || thing.health <= 0) continue;
    if (thingTypes_get(thing.type).key === 'robotPart') found.parts.push(thing);
    else if (gameRobotKit_isRobot(thing)) found.robots.push(thing);
  }
  return found;
}

/** What an NPC holds in its left hand, when it is a part. */
function lifeParts_held(state: GameState, npc: GameStateThing): GameStateThing | undefined {
  const held = gameState_inSlot(state, npc.id, gameState_SLOT.left);
  return held && thingTypes_get(held.type).key === 'robotPart' ? held : undefined;
}

/** The nearest robot this NPC would fit the part to. */
function lifeParts_robot(state: GameState, npc: GameStateThing, part: GameStateThing, robots: readonly GameStateThing[]): GameStateThing | undefined {
  let best: GameStateThing | undefined;
  let bestHops = T.robotRings + 1;
  for (const robot of robots) {
    const hops = lifeMind_hops(state, npc.cell, robot.cell);
    if (robot.layer !== npc.layer || hops >= bestHops || !gameActions_fits(state, robot, part)) continue;
    const group = gameRobotKit_group(robot);
    if (group !== lifeOpinion_group(npc) && lifeOpinion_felt(state, npc, group) < T.assembleAbove) continue;
    best = robot;
    bestHops = hops;
  }
  return best;
}

/** Take the part in hand to a robot; with empty hands, go for the nearest one some robot around would take. */
export function lifeParts_options(state: GameState, npc: GameStateThing, loose: LifePartsLoose): LifeMindOption[] {
  const A = lifeMind_ACTION;
  const held = lifeParts_held(state, npc);
  if (held) {
    const robot = lifeParts_robot(state, npc, held, loose.robots);
    if (robot) return [{ action: A.assemble, score: T.scores.assemble, to: robot }];
    gameState_setHolder(state, held, 0, 0, npc.cell); // no robot takes it any more
    gameState_event(state, gameEvents_KIND.drop, held.id, npc.id);
    return [];
  }
  if (gameState_inSlot(state, npc.id, gameState_SLOT.left)) return [];
  let best: GameStateThing | undefined;
  let bestHops = T.lookRings + 1;
  for (const part of loose.parts) {
    const hops = lifeMind_hops(state, npc.cell, part.cell);
    if (part.holder !== 0 || part.layer !== npc.layer || hops >= bestHops || !lifeParts_robot(state, npc, part, loose.robots)) continue;
    best = part;
    bestHops = hops;
  }
  return best ? [{ action: A.fetchPart, score: T.scores.fetchPart, to: best }] : [];
}

/** Does one of those options; false for any other. */
export function lifeParts_do(state: GameState, npc: GameStateThing, mind: LifeMind, option: LifeMindOption): boolean {
  const { to, action } = option;
  if (!to || (action !== lifeMind_ACTION.fetchPart && action !== lifeMind_ACTION.assemble)) return false;
  if (lifeMind_hops(state, npc.cell, to.cell) > 1) {
    lifeMind_walk(state, npc, mind, to.cell);
    return true;
  }
  npc.facing = lifeWalk_faceToward(state, npc, to.cell);
  const held = lifeParts_held(state, npc);
  if (action === lifeMind_ACTION.assemble) {
    if (held) gameHands_assemble(state, npc, to, held);
  } else {
    gameState_setHolder(state, to, npc.id, gameState_SLOT.left, npc.cell);
    gameState_event(state, gameEvents_KIND.grab, to.id, npc.id);
  }
  return true;
}

/** Whether someone is about to do something to this robot: a player beside it whose J or K would, or an NPC bringing it a part. */
export function lifeParts_holds(state: GameState, robot: GameStateThing): boolean {
  const reach = Math.max(...[...gameActions_ON_ROBOT].map((id) => config.astronauts.actions[id].reach));
  let near: Set<number> | null = null;
  for (const player of state.players.values()) {
    const astro = state.things.get(player.thingId);
    if (!astro || astro.holder !== 0 || astro.body !== robot.body || astro.layer !== robot.layer || astro.health <= 0) continue;
    if (!(near ??= new Set(hexGrid_ring(state.grid, robot.cell, reach))).has(astro.cell)) continue;
    for (const hand of ['left', 'right'] as const) {
      const option = gameActions_pick(state, astro, hand);
      if (option && option.target === robot && gameActions_ON_ROBOT.has(option.id)) return true;
    }
  }
  for (const npc of state.things.values()) {
    if (npc.action === lifeMind_ACTION.assemble && npc.target === robot.id && npc.health > 0 && thingTypes_get(npc.type).key === 'astronaut' && lifeParts_held(state, npc)) return true;
  }
  return false;
}
