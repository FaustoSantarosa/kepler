// @file What robots add to the list of things to draw: the parts they fitted, their load, and the piece one is crafting (gameRobotCraft).
import { config_TICK_RATE_HZ } from '../../shared/config';
import { gameRobotCharge_source } from './gameRobotCharge';
import { gameRobotCraft_TICKS, gameRobotCraft_using } from './gameRobotCraft';
import { gameRobotCut_rock } from './gameRobotCut';
import { gameRobotKit_body, gameRobotKit_fitted, gameRobotKit_isRobot, gameRobotKit_of } from './gameRobotKit';
import { gameRobotLoad_things } from './gameRobotLoad';
import { gameRobotMend_part } from './gameRobotMend';
import { gameRobotSuit_part } from './gameRobotSuit';
import type { GameShipDevicesKey } from './gameShipDevices';
import type { GameState } from './gameState';
import { gameState_SLOT } from './gameState';
import type { GameSuitBrokenKey } from './gameSuitBroken';
import { gameSuitBroken_at } from './gameSuitBroken';

/** A thing in a robot's storages: which one (-1: none of them), its place there (0 first) and its size, 1 whole … 0 used up by the craft under way. */
export interface GameViewRobotLoad {
  store: number;
  place: number;
  size: number;
}

/** A piece being crafted: by which robot, for how long now (seconds; the phases: config_ROBOT_CRAFT). */
export interface GameViewRobotMaking {
  by: number;
  elapsed: number;
}

/** A robot cutting a rock (gameRobotCut): which, for how long now (seconds; the phases: config_ROBOT_CUT). */
export interface GameViewRobotCutting {
  rock: number;
  elapsed: number;
}

/** A robot repairing a ship (gameRobotMend) or a suit on its astronaut (gameRobotSuit): which, what of it, for how long now (seconds; the phases: config_ROBOT_MEND). */
export interface GameViewRobotMending {
  /** The ship; the astronaut, or the helmet they wear when its comm device is what is broken. */
  target: number;
  part: GameShipDevicesKey | GameSuitBrokenKey;
  elapsed: number;
}

export interface GameViewRobot {
  /** By robot: how its body differs from as built (gameRobotKit_body): what it lost, what it fitted and, last, the one it is printing on itself. */
  fitted: Map<number, number[]>;
  /** By the thing carried. */
  load: Map<number, GameViewRobotLoad>;
  /** By the piece on the ground, or by the robot itself when it prints one on its body (self-craft). */
  making: Map<number, GameViewRobotMaking>;
  /** By the robot. */
  cutting: Map<number, GameViewRobotCutting>;
  mending: Map<number, GameViewRobotMending>;
  /** Robots being charged now, and the ships (domes, dwellings) charging them. */
  charging: Set<number>;
}

export function gameViewRobot_of(state: GameState): GameViewRobot {
  const view: GameViewRobot = { fitted: new Map(), load: new Map(), making: new Map(), cutting: new Map(), mending: new Map(), charging: new Set() };
  const loaded = new Set<number>();
  for (const t of state.things.values()) {
    if (t.body !== state.here) continue;
    if (gameRobotKit_isRobot(t)) {
      const body = gameRobotKit_body(t, gameRobotKit_fitted(state, t));
      if (body.length > 0) view.fitted.set(t.id, body);
      const source = t.charge < 0 ? undefined : gameRobotCharge_source(state, t, gameRobotKit_of(state, t).battery);
      if (source) view.charging.add(t.id).add(source.id);
      const rock = gameRobotCut_rock(state, t);
      const mend = gameRobotMend_part(state, t);
      const elapsed = (state.header.tick - t.craftTick) / config_TICK_RATE_HZ;
      if (rock) view.cutting.set(t.id, { rock: rock.id, elapsed });
      if (mend) view.mending.set(t.id, { target: mend.ship.id, part: mend.part, elapsed });
      const suit = gameRobotSuit_part(state, t);
      if (suit) view.mending.set(t.id, { target: gameSuitBroken_at(state, suit.astro, suit.part).id, part: suit.part, elapsed });
    }
    if (t.holder === 0) continue;
    const printing = t.slot === gameState_SLOT.printing;
    if (t.slot === gameState_SLOT.storage) loaded.add(t.holder);
    if (t.slot === gameState_SLOT.making || printing) {
      const robot = state.things.get(t.holder);
      if (robot) view.making.set(printing ? robot.id : t.id, { by: robot.id, elapsed: (state.header.tick - robot.craftTick) / config_TICK_RATE_HZ });
    }
  }
  for (const id of loaded) {
    const robot = state.things.get(id);
    if (!robot || !gameRobotKit_isRobot(robot)) continue; // astronauts' backpacks stay closed
    const using = new Set(gameRobotCraft_using(state, robot));
    const left = Math.max(0, 1 - (state.header.tick - robot.craftTick) / gameRobotCraft_TICKS);
    const places = new Map<number, number>();
    for (const t of gameRobotLoad_things(state, robot)) {
      const place = places.get(t.bay) ?? 0;
      places.set(t.bay, place + 1);
      view.load.set(t.id, { store: t.bay - 1, place, size: using.has(t) ? left : 1 });
    }
  }
  return view;
}
