// @file What a hand does: the action its key would do now (gameActions), a blow with what it holds (defend), drop, throw, hit.
//
// Hands are slots on the astronaut: left (J) and right (K). A two-handed thing sits in the left slot and fills both.
import { gameShipPower_charge } from './gameShipPower';
import { gameShipDoor_board } from './gameShipDoor';
import { gameRobot_receive } from './gameRobot';
import { gameRobotBreak_fit } from './gameRobotBreak';
import { gameRobotCraft_offered, gameRobotCraft_start } from './gameRobotCraft';
import { gameRobotKit_group, gameRobotKit_isRobot } from './gameRobotKit';
import { gameRobotLoad_throw } from './gameRobotLoad';
import { gameActions_eatsAtOnce, gameActions_pick } from './gameActions';
import type { GameActionsHand } from './gameActions';
import { gameCrew_is } from './gameCrew';
import { gameDefend_foe } from './gameDefend';
import { gameDome_enter } from './gameDome';
import { gameDomeSite_give, gameDomeSite_is } from './gameDomeSite';
import { gameErrand_receive, gameErrand_takes } from './gameErrand';
import { gameMove_face } from './gameMove';
import { gameOxygen_start } from './gameOxygen';
import { lifeCrew_feed } from './lifeCrew';
import { lifeOpinion_changeGroup, lifeOpinion_group } from './lifeOpinion';
import { lifeRelations_egg } from './lifeRelations';
import { lifeWalk_faceToward } from './lifeWalk';
import { gameColony_receive } from './gameColony';
import { config_SWING_TICKS, config_THROW } from '../../shared/config';
import type { GameState, GameStateThing } from './gameState';
import { gameState_SLOT, gameState_at, gameState_blocked, gameState_event, gameState_inSlot, gameState_setHolder } from './gameState';
import { gameEvents_KIND } from './gameEvents';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import { gameFruit_picked } from './gameFruit';
import { gameRules_craft, gameRules_damage, gameRules_removeThing } from './gameRules';
import { gameTalk_start } from './gameTalk';
import { gameSuit_eat, gameSuit_pack, gameSuit_putOnHelmet } from './gameSuit';
import { gameWeapons_blow, gameWeapons_target } from './gameWeapons';
import { hexGrid_closestSlot } from './hexGrid';
import config from './lifeNpc.config.json';
import { thingTypes_get, thingTypes_wades } from './thingTypes';

export type GameHandsHand = GameActionsHand;

export function gameHands_slot(hand: GameHandsHand): number {
  return hand === 'left' ? gameState_SLOT.left : gameState_SLOT.right;
}

/** What the hand holds (a two-handed thing counts for both hands). */
export function gameHands_held(state: GameState, astro: GameStateThing, hand: GameHandsHand): GameStateThing | undefined {
  const own = gameState_inSlot(state, astro.id, gameHands_slot(hand));
  if (own) return own;
  const other = gameState_inSlot(state, astro.id, gameHands_slot(hand === 'left' ? 'right' : 'left'));
  return other && thingTypes_get(other.type).hands === 2 ? other : undefined;
}

/** The cell in front of the astronaut. */
export function gameHands_frontCell(state: GameState, astro: GameStateThing): number {
  const slot = hexGrid_closestSlot(state.grid, astro.cell, astro.facing, astro.parity);
  return state.grid.neighbors[astro.cell * 6 + slot];
}

/** The topmost thing lying in front (a person before all), else the plant or small animal it stands in: what a blow hits. */
export function gameHands_target(state: GameState, astro: GameStateThing): GameStateThing | undefined {
  let best: GameStateThing | undefined;
  for (const id of gameState_at(state, astro.layer, gameHands_frontCell(state, astro))) {
    const t = state.things.get(id);
    if (t && id !== astro.id && t.health > 0 && (!best || t.z > best.z || thingTypes_get(t.type).key === 'astronaut')) best = t;
  }
  return best ?? gameState_at(state, astro.layer, astro.cell).map((id) => state.things.get(id)).find((t) => t && t.health > 0 && thingTypes_wades(thingTypes_get(astro.type), thingTypes_get(t.type)));
}

/** A quick press: does the hand's highest ranked action, turned toward its target. */
export function gameHands_act(state: GameState, astro: GameStateThing, hand: GameHandsHand): void {
  const option = gameActions_pick(state, astro, hand);
  if (!option) return;
  const { id, target } = option;
  const held = gameHands_held(state, astro, hand);
  const suit = state.suits.get(astro.id);
  if (id === 'board' && target) return gameShipDoor_board(state, astro, target);
  if (id === 'enter' && target) return gameDome_enter(state, astro, target);
  if ((id === 'oxygenLow' || id === 'oxygen' || id === 'refill') && target) return gameOxygen_start(state, astro, target); // it turns bit by bit
  if (target) gameMove_face(astro, lifeWalk_faceToward(state, astro, target.cell), suit);
  if ((id === 'talk' || id === 'read') && target) return gameTalk_start(state, astro, target);
  if (held) return gameHands_actWith(state, astro, hand, id, held, target);
  if (!target) return;
  switch (id) {
    case 'make': return gameRobotCraft_start(state, target, gameRobotCraft_offered(state, target));
    case 'pick': // into the hand, not on a pile under the tree
      if (gameRules_craft(state, astro, undefined, target, gameHands_slot(hand))) gameFruit_picked(state, gameState_inSlot(state, astro.id, gameHands_slot(hand)));
      return gameHands_eatAtOnce(state, astro, gameState_inSlot(state, astro.id, gameHands_slot(hand)));
    case 'defend': case 'punch':
      gameState_event(state, gameEvents_KIND.punch, astro.id, target.id);
      return gameHands_hit(state, astro, target, 1);
    default: // grabbing, whatever it is
      gameState_setHolder(state, target, astro.id, thingTypes_get(target.type).hands === 2 ? gameState_SLOT.left : gameHands_slot(hand), astro.cell);
      gameState_event(state, gameEvents_KIND.grab, target.id, astro.id);
      if (thingTypes_get(target.type).key === 'egg') lifeRelations_egg(state, target, astro); // its kind sees the theft
      gameHands_eatAtOnce(state, astro, target);
  }
}

/** Food just taken, with no helmet on: eaten. */
function gameHands_eatAtOnce(state: GameState, astro: GameStateThing, food: GameStateThing | undefined): void {
  if (food && gameActions_eatsAtOnce(state, astro, food.type)) gameSuit_eat(state, astro, food);
}

function gameHands_actWith(state: GameState, astro: GameStateThing, hand: GameHandsHand, id: string, held: GameStateThing, target: GameStateThing | undefined): void {
  if (id === 'putOn') return gameSuit_putOnHelmet(state, astro, held);
  if (id === 'eat') return gameSuit_eat(state, astro, held);
  if (id === 'wear') return gameSuit_pack(state, astro, held);
  if (id === 'defend') return gameHands_swing(state, astro, hand, held);
  if (!target) return;
  switch (id) {
    case 'assembly': return gameHands_assemble(state, astro, target, held);
    case 'load': return gameRobotLoad_throw(state, astro, target, held);
    case 'charge': return gameShipPower_charge(state, held, target);
    case 'craft': return void gameRules_craft(state, astro, held, target);
    case 'give':
      if (gameDomeSite_is(target)) return gameDomeSite_give(state, astro, target, held);
      if (gameErrand_takes(state, target, held)) return gameErrand_receive(state, astro, target, held);
      if (gameRobotKit_isRobot(target)) return gameRobot_receive(state, astro, target, held);
      if (!gameCrew_is(target)) return gameColony_receive(state, astro, target, held);
      gameState_event(state, gameEvents_KIND.give, held.id, astro.id, target.id);
      lifeCrew_feed(state, target, held.type);
      return gameRules_removeThing(state, held.id);
    default:
  }
}

function gameHands_swing(state: GameState, astro: GameStateThing, hand: GameHandsHand, held: GameStateThing): void {
  const suit = state.suits.get(astro.id);
  const both = thingTypes_get(held.type).hands === 2;
  if (suit && (both || hand === 'left')) suit.leftSwing = config_SWING_TICKS;
  if (suit && (both || hand === 'right')) suit.rightSwing = config_SWING_TICKS;
  gameState_event(state, gameEvents_KIND.swing, astro.id, gameHands_slot(hand), held.id);
}

/** Fits a robot part to any robot (players and NPCs): its people think better of whoever did it. */
export function gameHands_assemble(state: GameState, by: GameStateThing, robot: GameStateThing, part: GameStateThing): void {
  if (!gameRobotBreak_fit(state, robot, part)) return;
  part.prevOwner = by.id;
  gameState_event(state, gameEvents_KIND.assemble, part.id, by.id, robot.id);
  lifeOpinion_changeGroup(state, gameRobotKit_group(robot), lifeOpinion_group(by), config.astronauts.parts.opinion);
}

/** Once per tick: a swing not turned into a drop hits when its time is over: the creature being defended from, else what is in front. `waits`: that hand's hit waits (a second press may still drop the thing); `again`: another press asked for the next swing (it is begun here). */
export function gameHands_swings(state: GameState, astro: GameStateThing, waits: (hand: GameHandsHand) => boolean, again: (hand: GameHandsHand) => boolean): void {
  const suit = state.suits.get(astro.id);
  if (!suit) return;
  for (const hand of ['left', 'right'] as const) {
    const field = hand === 'left' ? 'leftSwing' : 'rightSwing';
    if (suit[field] === 0 || (suit[field] === 1 && waits(hand)) || --suit[field] > 0) continue;
    const held = gameState_inSlot(state, astro.id, gameHands_slot(hand)); // a two-handed thing: only from its own slot
    const foe = gameDefend_foe(state, astro);
    const target = foe ?? gameWeapons_target(state, astro, held) ?? gameHands_target(state, astro);
    // Defending with something harmless in hand hurts as the bare fist does.
    if (held && target) gameWeapons_blow(state, astro, target, held, foe ? 1 : 0);
    const still = gameHands_held(state, astro, hand);
    if (still && again(hand)) gameHands_swing(state, astro, hand, still);
  }
}

/** Throw: the thing flies forward and hurts what it hits. */
export function gameHands_throw(state: GameState, astro: GameStateThing, hand: GameHandsHand): void {
  const held = gameHands_held(state, astro, hand);
  if (!held) return;
  gameState_setHolder(state, held, 0, 0, astro.cell);
  held.z = astro.z + 70;
  held.vz = 3;
  held.facing = astro.facing;
  held.parity = astro.parity;
  held.flight = config_THROW.hops;
  held.thrower = astro.id;
  held.prevOwner = astro.id;
  gameState_event(state, gameEvents_KIND.throw, held.id, astro.id, config_THROW.hops);
}

/** Drop: puts the held thing down in front (or at the feet when the front is blocked). */
export function gameHands_drop(state: GameState, astro: GameStateThing, hand: GameHandsHand): void {
  const held = gameHands_held(state, astro, hand);
  if (!held) return;
  const front = gameHands_frontCell(state, astro);
  const cell = gameState_blocked(state, astro.layer, front, astro.id) ? astro.cell : front;
  gameState_setHolder(state, held, 0, 0, cell);
  held.facing = astro.facing & ~1;
  held.prevOwner = astro.id;
  gameState_event(state, gameEvents_KIND.drop, held.id, astro.id);
}

/** Damage from a hit, and its sound (an event of its own: a rock takes no damage but sounds). */
export function gameHands_hit(state: GameState, by: GameStateThing, target: GameStateThing, amount: number): void {
  gameState_event(state, gameEvents_KIND.hit, target.id, by.id, gameRandom_below(1000, state.header.seed, state.header.tick, by.id, gameRandom_PURPOSE.sound));
  gameRules_damage(state, target, amount, by.id);
}
