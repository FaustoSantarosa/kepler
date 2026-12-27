// @file A robot's body changing (decision 0078): fitting a loose part, losing one, taking one apart; damage takes its parts one by one, and destroyed it falls apart into all of them.
//
// Every config `hurtPerPart` points of damage it loses its highest-index part (the farthest from its main computation
// system), which falls whole. Down to that system alone, it is destroyed. A piece it was crafting is given up: its
// materials are still in the load. What was in a lost storage falls as raw rocks.
import type { GameComposition } from './gameComposition';
import { gameComposition_add, gameComposition_none, gameComposition_of, gameComposition_part, gameComposition_spill } from './gameComposition';
import { gameEvents_KIND } from './gameEvents';
import type { GameRobotKitHas } from './gameRobotKit';
import { gameRobotKit_group, gameRobotKit_isRobot, gameRobotKit_lose, gameRobotKit_of, gameRobotKit_ordered, gameRobotKit_part, gameRobotKit_parts, gameRobotKit_place, gameRobotKit_standsFor } from './gameRobotKit';
import { gameRobotLoad_keeping, gameRobotLoad_putUnits, gameRobotLoad_things } from './gameRobotLoad';
import type { GameState, GameStateThing } from './gameState';
import { gameState_SLOT, gameState_event, gameState_heldBy, gameState_remove, gameState_setHolder, gameState_spawn } from './gameState';
import { hexGrid_ring } from './hexGrid';
import config from './lifeRobots.config.json';
import { thingTypes_id } from './thingTypes';

/** Fits a loose part where it goes (gameRobotKit_place); false: it has no joint for it. A battery comes charged. */
export function gameRobotBreak_fit(state: GameState, robot: GameStateThing, part: GameStateThing): boolean {
  const place = gameRobotKit_place(state, robot, part.species, part.value);
  if (place <= 0) return false;
  gameRobotLoad_keeping(state, robot, () => {
    gameState_setHolder(state, part, robot.id, gameState_SLOT.fitted, robot.cell);
    part.goal = place;
  });
  const has = gameRobotKit_part(part);
  if (has?.kind === 'battery') robot.charge = Math.max(0, robot.charge) + has.level;
  return true;
}

/** Hurts a robot by its parts; false when its parts are not known (no renderer): its health does. */
export function gameRobotBreak_hurt(state: GameState, robot: GameStateThing, amount: number): boolean {
  if (!gameRobotKit_isRobot(robot) || gameRobotKit_parts(state, robot).length === 0) return false;
  robot.hurt += amount;
  for (; robot.hurt >= config.hurtPerPart; robot.hurt -= config.hurtPerPart) {
    gameRobotBreak_giveUp(state, robot);
    const parts = gameRobotKit_ordered(state, robot);
    if (parts.length < 2) {
      robot.health = 0;
      return true;
    }
    gameRobotBreak_drop(state, robot, parts[parts.length - 1]);
  }
  return true;
}

/** Stops the craft under way: the piece is gone (a computation system is again as it was), the materials are still there. */
export function gameRobotBreak_giveUp(state: GameState, robot: GameStateThing): void {
  if (robot.craft === 0) return;
  robot.craft = robot.craftTick = 0;
  for (const piece of gameState_heldBy(state, robot.id)) {
    if (piece.slot !== gameState_SLOT.printing && piece.slot !== gameState_SLOT.making) continue;
    if (gameRobotKit_part(piece)?.kind === 'computation') {
      piece.charge--;
      piece.slot = gameState_SLOT.fitted;
    } else {
      gameState_remove(state, piece.id);
      gameState_event(state, gameEvents_KIND.removed, piece.id);
    }
  }
}

/** One part off, whole, onto the ground beside it; what its storage held falls raw. */
function gameRobotBreak_drop(state: GameState, robot: GameStateThing, part: GameRobotKitHas): void {
  const ring = hexGrid_ring(state.grid, robot.cell, 1);
  const cell = ring[(part.ref * 5 + state.header.tick) % ring.length];
  const orphans = gameRobotLoad_keeping(state, robot, () => {
    let { thing } = part;
    if (thing) {
      const built = gameRobotKit_standsFor(thing);
      if (built >= 0) gameRobotKit_lose(robot, built);
      thing.goal = 0;
      gameState_setHolder(state, thing, 0, 0, cell);
    } else {
      gameRobotKit_lose(robot, part.ref);
      thing = gameState_spawn(state, thingTypes_id('robotPart'), cell, { species: gameRobotKit_group(robot), value: part.ref, layer: robot.layer, body: robot.body });
    }
    gameState_event(state, gameEvents_KIND.drop, thing.id, robot.id);
  });
  if (orphans.length > 0) gameComposition_spill(state, gameRobotBreak_melt(state, orphans), cell, robot.layer);
  robot.charge = Math.min(robot.charge, gameRobotKit_of(state, robot).battery);
}

/** Takes one of its own parts apart into its storages. Returns whether it was one it was built with (`ref`: which). */
export function gameRobotBreak_scrap(state: GameState, robot: GameStateThing, part: GameRobotKitHas): void {
  const orphans = gameRobotLoad_keeping(state, robot, () => {
    const built = part.thing ? gameRobotKit_standsFor(part.thing) : part.ref;
    if (built >= 0) gameRobotKit_lose(robot, built);
    if (part.thing) {
      gameState_remove(state, part.thing.id);
      gameState_event(state, gameEvents_KIND.removed, part.thing.id);
    }
  });
  for (const thing of orphans) thing.bay = 1; // over its room if need be
  gameRobotLoad_putUnits(state, robot, gameComposition_part(part));
}

/** Destroyed: every part falls whole; returns what its load was, for whoever spills it. */
export function gameRobotBreak_fallsApart(state: GameState, robot: GameStateThing): GameComposition {
  gameRobotBreak_giveUp(state, robot);
  const units = gameRobotBreak_melt(state, gameRobotLoad_things(state, robot));
  for (const part of gameRobotKit_ordered(state, robot).reverse()) gameRobotBreak_drop(state, robot, part);
  return units;
}

/** These things as raw units; they are gone. */
function gameRobotBreak_melt(state: GameState, things: readonly GameStateThing[]): GameComposition {
  let units = gameComposition_none();
  for (const thing of things) {
    units = gameComposition_add(units, gameComposition_of(state, thing));
    gameState_remove(state, thing.id);
    gameState_event(state, gameEvents_KIND.removed, thing.id);
  }
  return units;
}
