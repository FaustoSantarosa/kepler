// @file Gestures from how long keys stay down: hand taps / throws / drops / unpacking, J+K helmet, L jump / duck / jetpack (refills on the ground).
//
// Counted in ticks on the host from the key bits, so host and guests behave the same. Per hand (suit.leftHold/rightHold):
//   0 = up; n > 0 = held n ticks; -1 = held but already used (drop/unpack fired, or part of J+K) until released.
// A hold action (unpack at UNPACK_TICKS, drop at DROP_TICKS) fires only after the J+K join window has passed.
import {
  config_DROP_TICKS, config_DUCK_TICKS, config_HELMET_TICKS, config_JETPACK, config_JUMP_CROUCH_TICKS, config_TAP_TICKS,
  config_TICK_RATE_HZ, config_UNPACK_TICKS,
} from '../../shared/config';
import { gameWorld_FULL } from './gameWorld';
import { peerProtocol_KEY } from '../../shared/peerProtocol';
import type { GameState, GameStatePlayer, GameStateSuit, GameStateThing } from './gameState';
import { gameState_event } from './gameState';
import { gameEvents_KIND } from './gameEvents';
import type { GameHandsHand } from './gameHands';
import { gameHands_drop, gameHands_held, gameHands_slot, gameHands_tap, gameHands_throw } from './gameHands';
import { gameMove_grounded, gameMove_jump } from './gameMove';
import { gameSuit_toggleHelmet, gameSuit_unpack } from './gameSuit';
import { gameState_SLOT, gameState_inSlot } from './gameState';
import { gameLiquid_zone } from './gameLiquid';

/** Upward speed the jetpack keeps while firing (z units per tick), and fuel used per tick. */
const JET_SPEED = 4;

export function gameControls_apply(state: GameState, player: GameStatePlayer, astro: GameStateThing, canAct: boolean): void {
  const suit = state.suits.get(astro.id);
  if (!suit) return;
  if (!canAct) {
    suit.leftHold = suit.rightHold = suit.bothHold = 0;
    suit.ducking = 0;
    suit.jetting = 0;
    return;
  }
  gameControls_hands(state, astro, suit, player.keys);
  gameControls_jump(state, astro, suit, player.keys, player.prevKeys);
}

function gameControls_hands(state: GameState, astro: GameStateThing, suit: GameStateSuit, keys: number): void {
  const left = (keys & peerProtocol_KEY.leftHand) !== 0;
  const right = (keys & peerProtocol_KEY.rightHand) !== 0;

  if (left && right) {
    suit.bothHold = suit.bothHold < 0 ? -1 : suit.bothHold + 1;
    suit.leftHold = -1;
    suit.rightHold = -1;
    if (suit.bothHold >= config_HELMET_TICKS) {
      gameSuit_toggleHelmet(state, astro);
      suit.bothHold = -1;
    }
    return;
  }
  if (!left && !right) suit.bothHold = 0;
  suit.leftHold = gameControls_hand(state, astro, 'left', left, suit.leftHold);
  suit.rightHold = gameControls_hand(state, astro, 'right', right, suit.rightHold);
}

/** One hand's gesture step. Returns the new hold counter. */
function gameControls_hand(state: GameState, astro: GameStateThing, hand: GameHandsHand, down: boolean, hold: number): number {
  if (down) {
    if (hold < 0) return -1;
    const next = hold + 1;
    const held = gameHands_held(state, astro, hand);
    if (held && next >= config_DROP_TICKS) {
      gameHands_drop(state, astro, hand);
      return -1;
    }
    if (!held && next >= config_UNPACK_TICKS) {
      gameSuit_unpack(state, astro, gameHands_slot(hand));
      return -1;
    }
    return next;
  }
  if (hold > 0) {
    if (hold <= config_TAP_TICKS) gameHands_tap(state, astro, hand);
    else if (gameHands_held(state, astro, hand)) gameHands_throw(state, astro, hand, hold);
  }
  return 0;
}

/**
 * L while standing: the astronaut crouches as long as it is held (airTicks counts the ticks, the body bends down).
 * Released before config_DUCK_TICKS = jump: it keeps crouching until config_JUMP_CROUCH_TICKS (ducking = 2, the
 * push-off), then jumps. Held to config_DUCK_TICKS = ducked (ducking = 1, cannot walk) until released, then it just
 * stands up. Pressed in the air = jetpack while held.
 */
function gameControls_jump(state: GameState, astro: GameStateThing, suit: GameStateSuit, keys: number, prevKeys: number): void {
  const down = (keys & peerProtocol_KEY.jump) !== 0;
  const wasDown = (prevKeys & peerProtocol_KEY.jump) !== 0;
  const grounded = gameMove_grounded(state, astro);
  suit.jetting = 0;

  if (!grounded) {
    suit.ducking = 0;
    if (down && !wasDown) suit.airTicks = -1; // a new press in the air arms the jetpack
    else if (!down) suit.airTicks = 0;
    if (down && suit.airTicks === -1) gameControls_jet(state, astro, suit);
    return;
  }
  suit.caveGround = astro.layer === 0 ? 1 : 0; // layer 0 = a cave
  gameControls_refill(state, astro);
  if (suit.ducking === 2) {
    // Pushing off: crouch a little longer whatever L does, then jump.
    suit.airTicks++;
    if (suit.airTicks < config_JUMP_CROUCH_TICKS) return;
    if (gameMove_jump(state, astro)) gameState_event(state, gameEvents_KIND.jump, astro.id);
    suit.airTicks = 0;
    suit.ducking = 0;
    return;
  }
  if (down) {
    suit.airTicks = wasDown ? Math.max(0, suit.airTicks) + 1 : 1;
    if (suit.airTicks >= config_DUCK_TICKS) suit.ducking = 1;
    return;
  }
  if (wasDown && suit.airTicks > 0 && suit.airTicks < config_DUCK_TICKS) {
    if (suit.airTicks < config_JUMP_CROUCH_TICKS) {
      suit.ducking = 2;
      return;
    }
    if (gameMove_jump(state, astro)) gameState_event(state, gameEvents_KIND.jump, astro.id);
  }
  suit.airTicks = 0;
  suit.ducking = 0;
}

function gameControls_jet(state: GameState, astro: GameStateThing, suit: GameStateSuit): void {
  const jetpack = gameState_inSlot(state, astro.id, gameState_SLOT.jetpack);
  if (!jetpack || jetpack.value <= 0 || jetpack.health <= 0) return;
  // Last stood in a cave: one fuel only on the ticks where tick × 100 / caveFlightPercent steps (200 = every other tick).
  const p = suit.caveGround ? Math.max(100, config_JETPACK.caveFlightPercent) : 100;
  const t = state.header.tick;
  const burn = Math.floor(((t + 1) * 100) / p) > Math.floor((t * 100) / p);
  if (burn) jetpack.value--;
  astro.vz = Math.max(astro.vz, JET_SPEED);
  suit.jetting = 1;
  if (burn && jetpack.value % 20 === 0) gameState_event(state, gameEvents_KIND.jetpack, astro.id);
}

/**
 * On the ground the worn jetpack refills from the air, empty to full in `config_JETPACK.refillSeconds[air]`.
 * Integer steps spread over the refill time by the tick count, so the fill is exact and the same on every peer.
 */
function gameControls_refill(state: GameState, astro: GameStateThing): void {
  const jetpack = gameState_inSlot(state, astro.id, gameState_SLOT.jetpack);
  const full = gameWorld_FULL.fuel;
  if (!jetpack || jetpack.health <= 0 || jetpack.value >= full) return;
  const base = (config_JETPACK.refillSeconds[gameLiquid_zone(state, astro).ambient] ?? 0) * config_TICK_RATE_HZ;
  // On a cave layer it fills caveRefillPercent % as fast.
  const ticks = astro.layer === 0 ? Math.floor((base * 100) / Math.max(1, config_JETPACK.caveRefillPercent)) : base;
  if (ticks <= 0) return;
  const n = state.header.tick % ticks;
  const add = Math.floor((full * (n + 1)) / ticks) - Math.floor((full * n) / ticks);
  jetpack.value = Math.min(full, jetpack.value + add);
}
