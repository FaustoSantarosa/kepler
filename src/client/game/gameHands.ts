// @file What a hand does: tap (use / grab / interact / punch), throw, drop. Depends on what it holds and what is in front.
//
// Hands are slots on the astronaut: left (J) and right (K). A two-handed thing sits in the left slot and fills both.
import { gameShip_board, gameShip_refuel } from './gameShip';
import { gameRobot_receive } from './gameRobot';
import { gameCrew_is, gameCrew_isPlayer } from './gameCrew';
import { lifeCrew_feed } from './lifeCrew';
import { lifeOpinion_change, lifeOpinion_felt } from './lifeOpinion';
import { lifeRelations_egg } from './lifeRelations';
import { gameColony_isNpc, gameColony_receive } from './gameColony';
import { config_STORAGE_CAPACITY, config_THROW_MAX_HOPS } from '../../shared/config';
import type { GameState, GameStateThing } from './gameState';
import { gameState_SLOT, gameState_at, gameState_blocked, gameState_event, gameState_heldBy, gameState_inSlot, gameState_setHolder } from './gameState';
import { gameEvents_KIND } from './gameEvents';
import { gameRules_craft, gameRules_damage, gameRules_removeThing } from './gameRules';
import { gameSuit_breakChance, gameSuit_eat, gameSuit_oxygenNear, gameSuit_pack, gameSuit_putOnHelmet, gameSuit_transferOxygen } from './gameSuit';
import { gameRecipes_craft } from './gameRecipes';
import { hexGrid_closestSlot } from './hexGrid';
import { thingTypes_get } from './thingTypes';

export type GameHandsHand = 'left' | 'right';

/** What a tap of a hand would do now (for the HUD's helper text). 'none' = nothing happens. */
export type GameHandsVerb =
  | 'none' | 'give' | 'grab' | 'board' | 'share' | 'punch' | 'hit' | 'craft' | 'eat' | 'wear' | 'store' | 'repair'
  | 'putOn' | 'refuel' | 'recharge' | 'takeOut';

/** The verbs that act on the thing in front (shown over it); the others act on what the hands hold. */
export const gameHands_ON_TARGET: ReadonlySet<GameHandsVerb> = new Set(['give', 'grab', 'board', 'share', 'punch', 'hit', 'craft', 'repair', 'refuel']);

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

/** The topmost thing lying in front (or, if none, under the astronaut's feet), never the astronaut itself. */
export function gameHands_target(state: GameState, astro: GameStateThing): GameStateThing | undefined {
  for (const cell of [gameHands_frontCell(state, astro), astro.cell]) {
    const ids = gameState_at(state, astro.layer, cell).filter((id) => id !== astro.id);
    let best: GameStateThing | undefined;
    for (const id of ids) {
      const t = state.things.get(id);
      if (t && t.health > 0 && (!best || t.z > best.z || thingTypes_get(t.type).key === 'astronaut')) best = t;
    }
    if (best) return best;
  }
  return undefined;
}

export function gameHands_tap(state: GameState, astro: GameStateThing, hand: GameHandsHand): void {
  const held = gameHands_held(state, astro, hand);
  const otherHand: GameHandsHand = hand === 'left' ? 'right' : 'left';
  const otherHeld = gameHands_held(state, astro, otherHand);
  const target = gameHands_target(state, astro);

  if (held && target && thingTypes_get(target.type).key === 'robot') {
    gameRobot_receive(state, astro, target, held); // giving: the robot says thanks, or that it cannot use it
    return;
  }
  if (held && target && gameHands_feedsMate(state, held, target)) {
    gameState_event(state, gameEvents_KIND.give, held.id, astro.id, target.id);
    lifeCrew_feed(state, target, held.type);
    gameRules_removeThing(state, held.id);
    return;
  }
  if (held && target && gameColony_isNpc(target) && target.health > 0) {
    gameColony_receive(state, astro, target, held); // giving to another human: food, tanks, batteries, tape
    return;
  }
  if (held) {
    gameHands_useHeld(state, astro, held, target);
    return;
  }
  // Empty hand working on what the other hand holds: recharge a tank, take something out of the backpack.
  if (otherHeld && thingTypes_get(otherHeld.type).key === 'tank') {
    if (gameSuit_oxygenNear(state, astro, otherHeld)) gameState_event(state, gameEvents_KIND.recharge, otherHeld.id, astro.id);
    return;
  }
  if (otherHeld && thingTypes_get(otherHeld.type).key === 'backpack') {
    const stored = gameState_heldBy(state, astro.id).filter((t) => t.slot === gameState_SLOT.storage);
    const last = stored[stored.length - 1];
    if (last) gameState_setHolder(state, last, astro.id, gameHands_slot(hand), astro.cell);
    return;
  }
  if (!target) return;
  const targetType = thingTypes_get(target.type);
  if (targetType.key === 'astronaut') {
    const before = state.events.length;
    const gave = gameSuit_transferOxygen(state, astro, target);
    // Another human: sharing oxygen is help; taking it from one who is not a friend is not.
    if (state.events.length > before && gameColony_isNpc(target)) lifeOpinion_change(state, target, 0, gave ? 1 : lifeOpinion_felt(state, target, 0) >= 9 ? 0 : -1);
    return;
  }
  if (targetType.size !== 'large' && gameHands_canHold(state, astro, target)) {
    gameState_setHolder(state, target, astro.id, targetType.hands === 2 ? gameState_SLOT.left : gameHands_slot(hand), astro.cell);
    gameState_event(state, gameEvents_KIND.grab, target.id, astro.id);
    if (targetType.key === 'egg') lifeRelations_egg(state, target, astro); // its kind sees the theft
    return;
  }
  if (targetType.key === 'ship' && !otherHeld) {
    gameShip_board(state, astro, target);
    return;
  }
  if (gameRules_craft(state, astro, undefined, target)) return;
  gameState_event(state, gameEvents_KIND.punch, astro.id, target.id);
  gameHands_hit(state, astro, target, 1);
}

/** Wholesome food offered to an NPC crew mate: it eats it. */
function gameHands_feedsMate(state: GameState, held: GameStateThing, target: GameStateThing): boolean {
  const food = thingTypes_get(held.type);
  return food.feeding > 0 && food.healing >= 0 && target.health > 0 && gameCrew_is(target) && !gameCrew_isPlayer(state, target.id);
}

/**
 * What gameHands_tap would do with this hand, without doing it (same order of checks; keep the two in step).
 * Recharging is shown whenever the other hand holds a tank, even where there is no oxygen to take.
 */
export function gameHands_preview(state: GameState, astro: GameStateThing, hand: GameHandsHand): GameHandsVerb {
  const held = gameHands_held(state, astro, hand);
  const otherHeld = gameHands_held(state, astro, hand === 'left' ? 'right' : 'left');
  const target = gameHands_target(state, astro);
  const targetKey = target ? thingTypes_get(target.type).key : '';
  if (held && target && (targetKey === 'robot' || gameHands_feedsMate(state, held, target) || (gameColony_isNpc(target) && target.health > 0))) return 'give';
  if (held) {
    const type = thingTypes_get(held.type);
    if (type.key === 'battery' && targetKey === 'ship' && state.header.shipMode === 0) return 'refuel';
    switch (type.heldAction) {
      case 'pack': return 'wear';
      case 'store': {
        const stored = gameState_heldBy(state, astro.id).filter((t) => t.slot === gameState_SLOT.storage).length;
        return gameState_inSlot(state, astro.id, gameState_SLOT.backpack) && stored < config_STORAGE_CAPACITY ? 'store' : 'none';
      }
      case 'eat': return 'eat';
      case 'repair': return target && state.suits.get(target.id)?.suitBroken ? 'repair' : 'none';
      case 'use': return type.key === 'helmet' ? 'putOn' : 'none';
      default:
        if (target && gameRecipes_craft(type.key, targetKey)) return 'craft';
        return target ? 'hit' : 'none';
    }
  }
  if (otherHeld && thingTypes_get(otherHeld.type).key === 'tank') return 'recharge';
  if (otherHeld && thingTypes_get(otherHeld.type).key === 'backpack') {
    return gameState_heldBy(state, astro.id).some((t) => t.slot === gameState_SLOT.storage) ? 'takeOut' : 'none';
  }
  if (!target) return 'none';
  const targetType = thingTypes_get(target.type);
  if (targetType.key === 'astronaut') return 'share';
  if (targetType.size !== 'large' && gameHands_canHold(state, astro, target)) return 'grab';
  if (targetType.key === 'ship' && !otherHeld) return 'board';
  if (gameRecipes_craft('', targetType.key)) return 'craft';
  return 'punch';
}

/** Throw: the thing flies forward 1..THROW_MAX_HOPS cells (longer hold = farther) and hurts what it hits. */
export function gameHands_throw(state: GameState, astro: GameStateThing, hand: GameHandsHand, holdTicks: number): void {
  const held = gameHands_held(state, astro, hand);
  if (!held) return;
  const hops = Math.min(config_THROW_MAX_HOPS, 1 + Math.floor(holdTicks / 3));
  gameState_setHolder(state, held, 0, 0, astro.cell);
  held.z = astro.z + 70;
  held.vz = 3;
  held.facing = astro.facing;
  held.parity = astro.parity;
  held.flight = hops;
  held.thrower = astro.id;
  held.prevOwner = astro.id;
  gameState_event(state, gameEvents_KIND.throw, held.id, astro.id, hops);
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

/** Damage from a hit; hitting an astronaut may break their suit. */
export function gameHands_hit(state: GameState, by: GameStateThing, target: GameStateThing, amount: number): void {
  gameRules_damage(state, target, amount, by.id);
  if (thingTypes_get(target.type).key === 'astronaut') gameSuit_breakChance(state, target, amount);
}

function gameHands_useHeld(state: GameState, astro: GameStateThing, held: GameStateThing, target: GameStateThing | undefined): void {
  const type = thingTypes_get(held.type);
  if (type.key === 'battery' && target && thingTypes_get(target.type).key === 'ship' && gameShip_refuel(state, held, target)) return;
  switch (type.heldAction) {
    case 'pack':
      gameSuit_pack(state, astro, held);
      return;
    case 'store': {
      const stored = gameState_heldBy(state, astro.id).filter((t) => t.slot === gameState_SLOT.storage).length;
      const hasBackpack = !!gameState_inSlot(state, astro.id, gameState_SLOT.backpack);
      if (hasBackpack && stored < config_STORAGE_CAPACITY) {
        gameState_setHolder(state, held, astro.id, gameState_SLOT.storage, astro.cell);
        gameState_event(state, gameEvents_KIND.store, held.id, astro.id);
      }
      return;
    }
    case 'eat':
      gameSuit_eat(state, astro, held);
      return;
    case 'repair': {
      const suit = target ? state.suits.get(target.id) : undefined;
      if (target && suit && suit.suitBroken) {
        suit.suitBroken = 0;
        gameRules_removeThing(state, held.id);
        gameState_event(state, gameEvents_KIND.suitRepaired, target.id, astro.id);
      }
      return;
    }
    case 'use':
      if (type.key === 'helmet') gameSuit_putOnHelmet(state, astro, held);
      return;
    default:
      if (target && gameRules_craft(state, astro, held, target)) return;
      if (target) gameHands_hit(state, astro, target, type.hitDamage);
  }
}

/** A two-handed thing needs both hands empty (this hand is empty already when we get here). */
function gameHands_canHold(state: GameState, astro: GameStateThing, thing: GameStateThing): boolean {
  if (thingTypes_get(thing.type).hands === 2) return !gameHands_held(state, astro, 'left') && !gameHands_held(state, astro, 'right');
  return true;
}
