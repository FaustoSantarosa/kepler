// @file Gestures from how long keys stay down: J / K quick presses, holds and J+K for the helmet; L jump / duck / jetpack (refills on the ground).
//
// Counted in ticks on the host from the key bits, so host and guests behave the same; labels: gameViewKeys.
// Per hand (suit.leftHold / rightHold): 0 = up; n > 0 = held n ticks; -1 = used up until released. Let go within TAP: the
// highest ranked action (gameActions). Held on, it loads, and letting go once full throws the held thing (an empty J: takes
// the oxygen tank off the back); sooner, nothing happens. With nothing to use it on, two quick presses drop what is
// in hand. After a blow at whoever bit (defend), a second quick press waits a moment for a third: none comes, the thing
// drops; it comes, and the key is in a fast series (gameControls_TAPS): each press only acts, a blow after another, until
// two seconds go by with no press. With one hand held, pressing the other cancels it: both together (bothHold) load the helmet's
// turn, done on letting go of either. In the air, or while an exchange of oxygen holds it, an astronaut's hands do nothing.
import {
  config_DOUBLE_TICKS, config_DUCK_TICKS, config_HELMET_TICKS, config_JETPACK, config_JUMP_CROUCH_TICKS, config_MANY_TICKS, config_TAP_TICKS, config_THROW,
  config_UNPACK_TICKS,
} from '../../shared/config';
import { gameActions_helmet, gameActions_pick } from './gameActions';
import { gameWorld_FULL } from './gameWorld';
import { peerProtocol_KEY } from '../../shared/peerProtocol';
import type { GameState, GameStatePlayer, GameStateSuit, GameStateThing } from './gameState';
import { gameEvents_KIND } from './gameEvents';
import type { GameHandsHand } from './gameHands';
import { gameHands_act, gameHands_drop, gameHands_held, gameHands_swings, gameHands_throw } from './gameHands';
import { gameMove_grounded, gameMove_jump } from './gameMove';
import { gameShipPower_gas } from './gameShipPower';
import { gameSuit_toggleHelmet, gameSuit_unpackTank } from './gameSuit';
import { gameState_SLOT, gameState_event, gameState_groundAt, gameState_inSlot } from './gameState';
import { gameLiquid_zone } from './gameLiquid';

/** Quick presses in a row of a hand's key: a blow with what is in hand (or nothing, with nothing to use it on); a second press, waiting for a third (else it drops); a fast series; and the same with one more blow asked for. */
export const gameControls_TAPS = { none: 0, swung: 1, twice: 2, many: 3, again: 4 } as const;
const TAPS = gameControls_TAPS;

/** Upward speed the jetpack keeps while firing (z units per tick), and fuel used per tick. */
const JET_SPEED = 4;

/** `held`: a robot mends its suit (gameSuitBroken_held): L does nothing, and an L down now counts for nothing until released. */
export function gameControls_apply(state: GameState, player: GameStatePlayer, astro: GameStateThing, canAct: boolean, held = false): void {
  const suit = state.suits.get(astro.id);
  if (!suit) return;
  if (!canAct) {
    gameControls_lock(suit, player.keys);
    suit.leftSwing = suit.rightSwing = suit.leftTaps = suit.rightTaps = 0;
    suit.ducking = 0;
    suit.jetting = 0;
    return;
  }
  const apart = !!gameState_inSlot(state, astro.id, gameState_SLOT.right); // else one thing in hand, or one in both
  gameHands_swings(state, astro, (hand) => (hand === 'left' || !apart ? suit.leftTaps === TAPS.twice : false) || (hand === 'right' || !apart ? suit.rightTaps === TAPS.twice : false), (hand) => {
    if (suit[`${hand}Taps`] !== TAPS.again) return false;
    suit[`${hand}Taps`] = TAPS.many;
    return true;
  });
  gameControls_rest(state, astro, suit);
  if (gameMove_grounded(state, astro)) gameControls_hands(state, astro, suit, player.keys);
  else gameControls_lock(suit, player.keys);
  if (held && gameMove_grounded(state, astro)) Object.assign(suit, { ducking: 0, jetting: 0, airTicks: player.keys & peerProtocol_KEY.jump ? -2 : 0 });
  else gameControls_jump(state, astro, suit, player.keys, player.prevKeys);
}

/** The hands do nothing now: keys down count for nothing until released. */
function gameControls_lock(suit: GameStateSuit, keys: number): void {
  if (suit.leftTaps < TAPS.many) suit.leftTaps = TAPS.none;
  if (suit.rightTaps < TAPS.many) suit.rightTaps = TAPS.none;
  suit.leftHold = keys & peerProtocol_KEY.leftHand ? -1 : 0;
  suit.rightHold = keys & peerProtocol_KEY.rightHand ? -1 : 0;
  suit.bothHold = suit.leftHold && suit.rightHold ? -1 : 0;
}

/** Quick presses are forgotten after a while; a second one with no third drops the thing. While a key is down for the next press, the first two wait. */
function gameControls_rest(state: GameState, astro: GameStateThing, suit: GameStateSuit): void {
  for (const hand of ['left', 'right'] as const) {
    const taps = suit[`${hand}Taps`];
    if (taps === TAPS.none || (taps < TAPS.many && suit[`${hand}Hold`] > 0) || --suit[`${hand}Rest`] > 0) continue;
    suit[`${hand}Taps`] = TAPS.none;
    if (taps !== TAPS.twice || !gameMove_grounded(state, astro)) continue;
    suit[`${hand}Swing`] = 0;
    if (!gameState_inSlot(state, astro.id, gameState_SLOT.right)) suit.leftSwing = suit.rightSwing = 0; // one thing in hand, or one in both
    gameHands_drop(state, astro, hand);
  }
}

function gameControls_hands(state: GameState, astro: GameStateThing, suit: GameStateSuit, keys: number): void {
  const left = (keys & peerProtocol_KEY.leftHand) !== 0;
  const right = (keys & peerProtocol_KEY.rightHand) !== 0;
  if (left && right && (suit.bothHold !== 0 || gameActions_helmet(state, astro) !== '')) {
    suit.bothHold = suit.bothHold < 0 ? -1 : Math.min(config_HELMET_TICKS + gameControls_FLASH_TICKS, suit.bothHold + 1);
    suit.leftHold = suit.rightHold = -1;
    return;
  }
  if (suit.bothHold >= config_HELMET_TICKS) gameSuit_toggleHelmet(state, astro);
  if (suit.bothHold !== 0) {
    gameControls_lock(suit, keys);
    suit.bothHold = left || right ? -1 : 0;
    return;
  }
  suit.leftHold = gameControls_hand(state, astro, suit, 'left', left);
  suit.rightHold = gameControls_hand(state, astro, suit, 'right', right);
}

/** Ticks a label flashes once its hold is loaded (gameViewKeys); holds are not counted further. */
export const gameControls_FLASH_TICKS = 8;

/** The ticks (after TAP) this hand's hold loads for: a throw, or the tank off the back; 0 = holding does nothing. */
export function gameControls_loadTicks(state: GameState, astro: GameStateThing, hand: GameHandsHand): number {
  if (gameHands_held(state, astro, hand)) return config_THROW.loadTicks;
  return hand === 'left' && gameState_inSlot(state, astro.id, gameState_SLOT.tank) ? config_UNPACK_TICKS : 0;
}

/** One hand's gesture step. Returns the new hold counter. */
function gameControls_hand(state: GameState, astro: GameStateThing, suit: GameStateSuit, hand: GameHandsHand, down: boolean): number {
  const hold = hand === 'left' ? suit.leftHold : suit.rightHold;
  if (down) {
    if (hold < 0) return -1;
    if (hold === config_TAP_TICKS && suit[`${hand}Taps`] < TAPS.many) suit[`${hand}Taps`] = TAPS.none; // a hold, not one more quick press
    return Math.min(hold + 1, config_TAP_TICKS + gameControls_loadTicks(state, astro, hand) + gameControls_FLASH_TICKS);
  }
  if (hold <= 0) return 0;
  const load = gameControls_loadTicks(state, astro, hand);
  if (hold <= config_TAP_TICKS) gameControls_tap(state, astro, suit, hand);
  else if (load > 0 && hold >= config_TAP_TICKS + load) {
    if (gameHands_held(state, astro, hand)) gameHands_throw(state, astro, hand);
    else gameSuit_unpackTank(state, astro);
  }
  return 0;
}

/** A quick press, done on letting go. */
function gameControls_tap(state: GameState, astro: GameStateThing, suit: GameStateSuit, hand: GameHandsHand): void {
  const [taps, swing, rest] = [`${hand}Taps`, `${hand}Swing`, `${hand}Rest`] as const;
  // Something in hand and nothing to use it on: the first of the two presses that drop it.
  const idle = !!gameHands_held(state, astro, hand) && !gameActions_pick(state, astro, hand);
  if (suit[taps] === TAPS.swung && gameHands_held(state, astro, hand)) {
    if (idle && suit[swing] === 0) {
      suit[taps] = TAPS.none;
      return gameHands_drop(state, astro, hand);
    }
    suit[taps] = TAPS.twice;
    suit[rest] = config_DOUBLE_TICKS;
    return;
  }
  const many = suit[taps] >= TAPS.twice;
  if (many) {
    suit[taps] = TAPS.many;
    suit[rest] = config_MANY_TICKS;
    if (suit[swing] > 0) return void (suit[taps] = TAPS.again); // when this swing is over
  }
  const before = suit[swing];
  if (!idle) gameHands_act(state, astro, hand);
  if (many || (!idle && suit[swing] <= before)) return;
  suit[taps] = TAPS.swung;
  suit[rest] = config_DOUBLE_TICKS;
}

/**
 * L while standing: the astronaut crouches as long as it is held (airTicks counts the ticks, the body bends down).
 * Released before config_DUCK_TICKS = jump: it keeps crouching until config_JUMP_CROUCH_TICKS (ducking = 2, the
 * push-off), then jumps. Held to config_DUCK_TICKS = ducked (ducking = 1, cannot walk) until released, then it just
 * stands up. Pressed in the air = jetpack while held, once per jump: let go, or out of fuel, L does nothing more until the
 * ground (airTicks -1 = firing, -2 = used up; still held on landing it counts for nothing until released).
 */
function gameControls_jump(state: GameState, astro: GameStateThing, suit: GameStateSuit, keys: number, prevKeys: number): void {
  const down = (keys & peerProtocol_KEY.jump) !== 0;
  const wasDown = (prevKeys & peerProtocol_KEY.jump) !== 0;
  const grounded = gameMove_grounded(state, astro);
  suit.jetting = 0;

  if (!grounded) {
    suit.ducking = 0;
    suit.peak = Math.max(suit.peak, astro.z - gameState_groundAt(state, astro.layer, astro.cell, astro.id, astro.z + 1));
    if (suit.airTicks > 0) suit.airTicks = 0;
    if (down && !wasDown && suit.airTicks === 0) suit.airTicks = -1;
    if (suit.airTicks !== -1) return;
    if (down) gameControls_jet(state, astro, suit);
    if (!suit.jetting) suit.airTicks = -2;
    return;
  }
  suit.peak = 0;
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
    if (wasDown && suit.airTicks < 0) return;
    suit.airTicks = wasDown ? Math.min(config_DUCK_TICKS + gameControls_FLASH_TICKS, suit.airTicks + 1) : 1;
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

/** On the ground the worn jetpack refills from the air, empty to full in `config_JETPACK.refillSeconds[air]`. */
function gameControls_refill(state: GameState, astro: GameStateThing): void {
  const jetpack = gameState_inSlot(state, astro.id, gameState_SLOT.jetpack);
  const full = gameWorld_FULL.fuel;
  if (!jetpack || jetpack.health <= 0 || jetpack.value >= full) return;
  // On a cave layer it fills caveRefillPercent % as fast.
  jetpack.value = Math.min(full, jetpack.value + gameShipPower_gas(state, full, gameLiquid_zone(state, astro).ambient, astro.layer === 0 ? config_JETPACK.caveRefillPercent : 100));
}
