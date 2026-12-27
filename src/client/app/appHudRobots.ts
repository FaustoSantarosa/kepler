// @file The robots' part of the comm system: a bar for every robot of another mission or alien people on the player's CB, with its name (gameRobotName), and what each robot, the crew's too, needs for its next build (gameRobotNext).
import { crewColors_other } from '../../shared/crewColors';
import { gameMaterials_LIST } from '../game/gameMaterials';
import { gameRobotName_of } from '../game/gameRobotName';
import { gameRobotNext_of } from '../game/gameRobotNext';
import type { GameState, GameStateThing } from '../game/gameState';
import { thingTypes_get } from '../game/thingTypes';
import type { HudViewComm, HudViewNeed } from '../ui/hudView';
import { uiNames_symbol } from '../ui/uiNames';
import { uiText_thing } from '../ui/uiText';

/** What a robot needs is worked out again this often (ms). */
const NEEDS_MS = 400;

let needs = new Map<number, { at: number; list: HudViewNeed[] }>();

/** Everything its next build takes: what it lacks first, then what it already has. */
export function appHudRobots_needs(state: GameState, robot: GameStateThing, now: number): HudViewNeed[] {
  const known = needs.get(robot.id);
  if (known && now - known.at < NEEDS_MS && now >= known.at) return known.list;
  const next = gameRobotNext_of(state, robot);
  const list: HudViewNeed[] = [];
  if (next) {
    gameMaterials_LIST.forEach((material, i) => {
      const symbol = uiNames_symbol(material);
      if (next.missing[i] > 0) list.push({ text: symbol, have: false });
    });
    gameMaterials_LIST.forEach((material, i) => {
      if (next.cost[i] > 0 && next.missing[i] === 0) list.push({ text: uiNames_symbol(material), have: true });
    });
  }
  needs.set(robot.id, { at: now, list });
  return list;
}

/** Whether it is a robot of someone else, alive, on the player's CB: it has a comm bar. */
export function appHudRobots_heard(state: GameState, thing: GameStateThing): boolean {
  return thing.health > 0 && thing.body === state.here && state.header.shipMode === 0 && thingTypes_get(thing.type).key === 'otherRobot';
}

/** Their bars. `line`: what a thing said last. */
export function appHudRobots_comm(state: GameState, now: number, line: (id: number) => { text: string; said: number }): HudViewComm[] {
  const robots = [...state.things.values()].filter((thing) => appHudRobots_heard(state, thing));
  if (needs.size > 40) needs = new Map();
  return robots.map((robot) => ({
    id: robot.id, name: gameRobotName_of(state, robot) || uiText_thing('robot'), color: crewColors_other(robot.species), me: false, npc: true, level: 0,
    ...line(robot.id), needs: appHudRobots_needs(state, robot, now), emitter: true, receiver: true, wave: 0,
  }));
}
