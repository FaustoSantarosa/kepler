// @file A robot crafting with its laser (what: gameRobotRecipes): starting, and paying while the piece is made.
//
// Self-craft: the part is printed in its place on the robot's own body and works as fitted when done; an upgrade takes
// the old one apart into the storages first, so meanwhile the robot may float. Craft: printed on the ground beside the
// robot, only when a player asks (J, gameHands): a loose battery, or a part its body has no joint for. The piece is a real thing from
// the start, held by the robot in gameState_SLOT.printing (on its body) or .making (with the cell it will lie on), so
// nobody can take, push or step on it yet; drawn there, cut at the laser's height (renderRobotCraft). Battery levels go
// one by one through the animation and the materials shrink in the load; at the end they are gone and the piece is
// fitted or lies in the world. Hurt enough to lose a part meanwhile, it gives the piece up (gameRobotBreak).
// robot.craft = 1 while it does (0 = no), robot.craftTick = the tick it started; the piece says what it is.
import { config_ROBOT_CRAFT } from '../../shared/config';
import type { GameComposition } from './gameComposition';
import { gameComposition_none, gameComposition_of } from './gameComposition';
import { gameCave_opening } from './gameCave';
import { gameEvents_KIND } from './gameEvents';
import { gameIce_roof } from './gameIce';
import { gameLiquid_at } from './gameLiquid';
import { gameRobotBreak_scrap } from './gameRobotBreak';
import { gameRobotCharge_wants } from './gameRobotCharge';
import type { GameRobotKitPart } from './gameRobotKit';
import { gameRobotKit_group, gameRobotKit_isRobot, gameRobotKit_of, gameRobotKit_part, gameRobotKit_value } from './gameRobotKit';
import { gameRobotLoad_keeping, gameRobotLoad_use, gameRobotLoad_using } from './gameRobotLoad';
import type { GameRobotRecipesPlan } from './gameRobotRecipes';
import { gameRobotRecipes_cost, gameRobotRecipes_plan } from './gameRobotRecipes';
import type { GameState, GameStateThing } from './gameState';
import { gameState_SLOT, gameState_at, gameState_blocked, gameState_event, gameState_inSlot, gameState_setHolder, gameState_spawn } from './gameState';
import { gameRobot_PHRASE } from './gameRobot';
import { gameWeapons_key } from './gameWeapons';
import { hexGrid_closestSlot, hexGrid_neighborAngle, hexGrid_wrap } from './hexGrid';
import { lifeMind_ACTION } from './lifeMind';
import { thingTypes_get, thingTypes_id } from './thingTypes';

/** The whole craft, in ticks. */
export const gameRobotCraft_TICKS = config_ROBOT_CRAFT.aimTicks + config_ROBOT_CRAFT.riseTicks + config_ROBOT_CRAFT.coolTicks;

/** What a tap would start (null: nothing): the player stands in for its computing. */
export function gameRobotCraft_offered(state: GameState, robot: GameStateThing): GameRobotRecipesPlan | null {
  const plan = gameRobotCraft_can(state, robot) ? gameRobotRecipes_plan(state, robot, true) : null;
  return plan && plan.place <= 0 && gameRobotCraft_ground(state, robot) < 0 ? null : plan;
}

/** What it would make for itself. */
export function gameRobotCraft_wanted(state: GameState, robot: GameStateThing): GameRobotRecipesPlan | null {
  return gameRobotCraft_can(state, robot) ? gameRobotRecipes_plan(state, robot, false) : null;
}

function gameRobotCraft_can(state: GameState, robot: GameStateThing): boolean {
  if (robot.craft !== 0 || robot.health <= 0 || robot.holder !== 0 || !gameRobotKit_isRobot(robot)) return false;
  const under = gameLiquid_at(state, robot.layer, robot.cell);
  if (under?.kind === 'lava' && robot.z <= under.level) return false; // it would stand there burning until done
  return !gameRobotCharge_wants(robot, gameRobotKit_of(state, robot).battery);
}

/** The dry slot (neighbor) the piece is made on, in front first, then the nearest to it: an empty one, or else on top of what lies there; -1 = none. */
function gameRobotCraft_ground(state: GameState, robot: GameStateThing): number {
  const { grid } = state;
  const count = grid.neighborCount[robot.cell];
  const front = hexGrid_closestSlot(grid, robot.cell, robot.facing, robot.parity);
  let onTop = -1;
  for (const turn of [0, 1, -1, 2, -2, 3]) {
    const slot = (front + turn + count) % count;
    const cell = grid.neighbors[robot.cell * 6 + slot];
    if (cell < 0 || gameState_blocked(state, robot.layer, cell, 0) || (gameLiquid_at(state, robot.layer, cell) && gameIce_roof(state, robot.layer, cell) === Infinity)) continue;
    if (robot.layer === 1 && gameCave_opening(state, cell)) continue;
    if (gameState_at(state, robot.layer, cell).length === 0) return slot;
    if (onTop < 0) onTop = slot;
  }
  return onTop;
}

/** Starts a plan (from gameRobotCraft_offered or _wanted): the piece is there, not yet seen, on its body or on the ground it turns to. */
export function gameRobotCraft_start(state: GameState, robot: GameStateThing, plan: GameRobotRecipesPlan | null): void {
  if (!plan) return;
  const self = plan.place > 0;
  let { cell } = robot;
  if (!self) {
    const slot = gameRobotCraft_ground(state, robot);
    if (slot < 0) return;
    cell = state.grid.neighbors[robot.cell * 6 + slot];
    robot.facing = hexGrid_wrap(hexGrid_neighborAngle(state.grid, robot.cell, slot)) & ~1;
  }
  const piece = plan.kind === 'computation' && plan.from ? gameRobotCraft_grow(state, robot, plan) : gameRobotCraft_new(state, robot, plan, cell);
  robot.craft = 1;
  robot.craftTick = state.header.tick;
  robot.action = self ? lifeMind_ACTION.selfCraft : lifeMind_ACTION.craft;
  robot.target = piece.id;
}

function gameRobotCraft_new(state: GameState, robot: GameStateThing, plan: GameRobotRecipesPlan, cell: number): GameStateThing {
  if (plan.from) gameRobotBreak_scrap(state, robot, plan.from);
  const own = plan.loose ? {} : { species: gameRobotKit_group(robot), value: gameRobotKit_value(plan.kind, plan.level), goal: Math.max(0, plan.place) };
  return gameState_spawn(state, thingTypes_id(plan.weapon ?? (plan.loose ? 'battery' : 'robotPart')), cell, {
    ...own, holder: robot.id, slot: plan.place > 0 ? gameState_SLOT.printing : gameState_SLOT.making,
    layer: robot.layer, body: robot.body, prevOwner: robot.id,
  });
}

/** Its own computation system, a level up: the same one, with a level more. */
function gameRobotCraft_grow(state: GameState, robot: GameStateThing, plan: GameRobotRecipesPlan): GameStateThing {
  const built = plan.from?.thing;
  const piece = built ?? gameState_spawn(state, thingTypes_id('robotPart'), robot.cell, { species: gameRobotKit_group(robot), value: plan.place - 1, goal: plan.place, holder: robot.id, layer: robot.layer, body: robot.body, prevOwner: robot.id });
  piece.charge++;
  piece.slot = gameState_SLOT.printing;
  return piece;
}

/** The piece under way, on its body or beside it. */
function gameRobotCraft_piece(state: GameState, robot: GameStateThing): GameStateThing | undefined {
  return gameState_inSlot(state, robot.id, gameState_SLOT.printing) ?? gameState_inSlot(state, robot.id, gameState_SLOT.making);
}

/** Every tick: pays what is due by now; at the end the piece is in the world. */
export function gameRobotCraft_tick(state: GameState, robot: GameStateThing): void {
  if (robot.craft === 0) return;
  const piece = gameRobotCraft_piece(state, robot);
  const elapsed = Math.min(gameRobotCraft_TICKS, state.header.tick - robot.craftTick);
  if (!piece) {
    robot.craft = robot.craftTick = 0;
    return;
  }
  const levels = gameRobotCraft_made(piece)?.level ?? 0;
  const gameRobotCraft_paid = (ticks: number) => Math.floor((levels * Math.max(0, ticks)) / gameRobotCraft_TICKS);
  robot.charge = Math.max(0, robot.charge - (gameRobotCraft_paid(elapsed) - gameRobotCraft_paid(elapsed - 1)));
  if (elapsed < gameRobotCraft_TICKS) return;
  gameRobotLoad_use(state, robot, gameRobotCraft_cost(state, robot));
  if (piece.slot === gameState_SLOT.printing) gameRobotLoad_keeping(state, robot, () => gameState_setHolder(state, piece, robot.id, gameState_SLOT.fitted, robot.cell));
  else gameState_setHolder(state, piece, 0, 0, piece.cell);
  robot.craft = robot.craftTick = 0;
  gameState_event(state, gameEvents_KIND.craft, piece.type, robot.id);
  if (thingTypes_get(robot.type).key === 'robot') gameState_event(state, gameEvents_KIND.say, robot.id, gameWeapons_key(piece) ? gameRobot_PHRASE.weapon : gameRobot_PHRASE.crafted, piece.type);
}

/** What a piece costs as: a loose battery, as a part of level 1; a weapon, a battery level like it, and what it is made of. */
function gameRobotCraft_made(piece: GameStateThing): GameRobotKitPart | undefined {
  return thingTypes_get(piece.type).key === 'battery' || gameWeapons_key(piece) ? { kind: 'battery', level: 1 } : gameRobotKit_part(piece) ?? undefined;
}

/** The units the craft under way uses up. */
function gameRobotCraft_cost(state: GameState, robot: GameStateThing): GameComposition {
  const piece = robot.craft === 0 ? undefined : gameRobotCraft_piece(state, robot);
  if (gameWeapons_key(piece)) return gameComposition_of(state, piece!);
  const part = piece && gameRobotCraft_made(piece);
  return part ? gameRobotRecipes_cost(part.kind, part.level) : gameComposition_none();
}

/** The things of its load the craft under way uses up. */
export function gameRobotCraft_using(state: GameState, robot: GameStateThing): GameStateThing[] {
  return gameRobotLoad_using(state, robot, gameRobotCraft_cost(state, robot));
}
