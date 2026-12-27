// @file What each key does for a player right now, as plain data for the HUD: its label, dimmed or not, how far its contour is loaded, and which walking keys answer.
//
// A key with nothing to do is left out and the HUD hides it. J and K: the highest ranked action (gameActions), never the same on both; one press with nothing to do, or a blow:
// "drop", its contour the time left to press again, then dimmed while it waits for a third press (gameControls); held: "throw" (an empty J: "unpack") dimmed while it loads, then one blink; with one
// held, the other says "helmet", and both together are one key of their own. L on the ground: jump, "duck" while held; in
// the air "jet", its contour the height over the ground (full at the top), full while firing, gone once used. In a
// conversation the three are its own (gameTalk).
import { config_DOUBLE_TICKS, config_DUCK_TICKS, config_HELMET_TICKS, config_TAP_TICKS } from '../../shared/config';
import { gameActions_helmet, gameActions_pick } from './gameActions';
import type { GameActionsHand, GameActionsOption } from './gameActions';
import { gameControls_TAPS, gameControls_loadTicks } from './gameControls';
import { gameDome_is } from './gameDome';
import { gameHands_held } from './gameHands';
import { gameMove_grounded } from './gameMove';
import { gameRobotKit_isRobot } from './gameRobotKit';
import { gameRobotShip_offers } from './gameRobotShip';
import { gameShip_mayCall, gameShip_mayTakeOff } from './gameShip';
import { gameShipPilot_of } from './gameShipPilot';
import { gameShipDevices_works } from './gameShipDevices';
import type { GameState, GameStatePlayer, GameStateSuit, GameStateThing } from './gameState';
import { gameState_SLOT, gameState_groundAt, gameState_inSlot } from './gameState';
import { gameSuitBroken_held } from './gameSuitBroken';
import { gameTalk_ask, gameTalk_hasBack, gameTalk_words } from './gameTalk';
import { gameViewFlight_of } from './gameViewFlight';

export interface GameViewKeysLabel {
  /** Text id without its prefix (ui/uiText verb_… / act_…). */
  id: string;
  /** Whom it is about, for words with a {name} ('' = no name of its own). */
  name?: string;
  /** Not in force yet: letting go now does nothing (or something else). */
  dim: boolean;
  /** How much of the contour around key and label is drawn, 0..1 (0 = none). */
  load: number;
  /** Blinking, in its dark half. */
  off: boolean;
  /** The thing the action would be done to, when it is drawn with a contour (gameViewKeys_marked). */
  target?: number;
  /** The thing the label's second line names: what is in hand, or what it would be done to. */
  about?: number;
}

export interface GameViewKeys {
  /** W A S D and Q E do something. */
  walk: boolean;
  turn: boolean;
  labels: { leftHand?: GameViewKeysLabel; rightHand?: GameViewKeysLabel; jump?: GameViewKeysLabel; both?: GameViewKeysLabel };
}

/** Ticks an action that just became possible shows, then hides, once (user 2026-12-27: one blink). */
const BLINK = 2;

/** Whether a label is in the dark part of its one blink, `age` ticks after its action became possible. */
export function gameViewKeys_blinks(age: number): boolean {
  return age >= BLINK && age < BLINK * 2;
}

export function gameViewKeys_of(state: GameState, player: GameStatePlayer): GameViewKeys {
  const none: GameViewKeys = { walk: false, turn: false, labels: {} };
  const astro = state.things.get(player.thingId);
  const suit = state.suits.get(player.thingId);
  if (!astro || !suit || astro.health <= 0 || suit.passage !== 0) return none;
  if (astro.holder !== 0) return gameViewKeys_aboard(state, player, astro);
  if (suit.talkWith) {
    const ask = gameTalk_ask(state, suit);
    const words = gameTalk_words(state, suit);
    return { walk: false, turn: false, labels: { ...(gameTalk_hasBack(state, suit) && { leftHand: gameViewKeys_plain(words.back) }), ...(ask && { rightHand: { ...gameViewKeys_plain(ask), name: player.name } }), jump: gameViewKeys_plain(words.leave) } };
  }
  if (suit.immobile || astro.asleep || astro.exchange !== 0) return none;
  const grounded = gameMove_grounded(state, astro);
  const still = gameSuitBroken_held(state, astro); // a robot mends its suit
  const keys: GameViewKeys = { walk: suit.ducking === 0 && !still, turn: true, labels: {} };
  const jump = still ? null : grounded ? gameViewKeys_ground(suit) : gameViewKeys_air(state, astro, suit);
  if (jump) keys.labels.jump = jump;
  if (!grounded) return keys;
  const helmet = gameActions_helmet(state, astro);
  if (suit.bothHold > 0) {
    keys.labels.both = gameViewKeys_hold(helmet === 'off' ? 'helmetOff' : 'helmetOn', suit.bothHold, config_HELMET_TICKS);
    return keys;
  }
  for (const hand of ['left', 'right'] as const) {
    const label = helmet !== '' && (hand === 'left' ? suit.rightHold : suit.leftHold) > config_TAP_TICKS ? gameViewKeys_plain('helmet') : gameViewKeys_hand(state, astro, suit, hand);
    if (label) keys.labels[hand === 'left' ? 'leftHand' : 'rightHand'] = label;
  }
  return keys;
}

function gameViewKeys_plain(id: string, load = 0): GameViewKeysLabel {
  return { id, dim: false, load, off: false };
}

/** A hold: dimmed while it loads, one blink once full. */
function gameViewKeys_hold(id: string, ticks: number, full: number): GameViewKeysLabel {
  const over = ticks - full;
  return { id, dim: over < 0, load: Math.min(1, ticks / full), off: gameViewKeys_blinks(over) };
}

function gameViewKeys_hand(state: GameState, astro: GameStateThing, suit: GameStateSuit, hand: GameActionsHand): GameViewKeysLabel | null {
  const hold = hand === 'left' ? suit.leftHold : suit.rightHold;
  const held = gameHands_held(state, astro, hand);
  const [taps, rest] = [suit[`${hand}Taps`], suit[`${hand}Rest`]];
  const about = held?.id;
  if (held && hold === 0 && taps === gameControls_TAPS.swung) return { ...gameViewKeys_plain('drop', rest / config_DOUBLE_TICKS), about };
  if (held && taps === gameControls_TAPS.twice) return { ...gameViewKeys_plain('drop', 1 - rest / config_DOUBLE_TICKS), dim: true, about };
  const load = gameControls_loadTicks(state, astro, hand);
  if (hold > config_TAP_TICKS && load > 0) return { ...gameViewKeys_hold(held ? 'throw' : 'unpack', hold - config_TAP_TICKS, load), about };
  const option = gameActions_pick(state, astro, hand);
  return option && { ...gameViewKeys_plain(option.label), dim: hold > config_TAP_TICKS, target: gameViewKeys_contour(option), about: gameViewKeys_about(option, held) };
}

/** Actions about what is in hand; those whose words say it all; any other is about its target. */
const WITH_HELD: ReadonlySet<string> = new Set(['eat', 'give', 'load', 'assembly', 'wear', 'charge']);
const SAYS_ALL: ReadonlySet<string> = new Set(['pick', 'putOn', 'make']);

function gameViewKeys_about({ id, target }: GameActionsOption, held: GameStateThing | undefined): number | undefined {
  return SAYS_ALL.has(id) ? undefined : WITH_HELD.has(id) ? held?.id : target?.id;
}

/** Whom an action marks: the thing or life it is done to; not robots, nor whom one talks to or what one reads (user 2026-12-27). */
function gameViewKeys_contour({ id, target }: GameActionsOption): number | undefined {
  return target && id !== 'talk' && id !== 'read' && !gameRobotKit_isRobot(target) ? target.id : undefined;
}

/** The things the player's J and K would act on now: drawn with a white contour (renderContour). */
export function gameViewKeys_marked(state: GameState, player: GameStatePlayer): number[] {
  const { leftHand, rightHand } = gameViewKeys_of(state, player).labels;
  return [...new Set([leftHand?.target, rightHand?.target])].filter((id) => id !== undefined);
}

/** L standing: jump; held: duck, dimmed until it holds. */
function gameViewKeys_ground(suit: GameStateSuit): GameViewKeysLabel {
  if (suit.ducking === 2 || suit.airTicks <= 0) return gameViewKeys_plain('jump');
  return suit.ducking === 1 ? gameViewKeys_plain('duck') : { id: 'duck', dim: true, load: suit.airTicks / config_DUCK_TICKS, off: false };
}

/** L in the air: the jetpack, until it was used or when there is none to use. */
function gameViewKeys_air(state: GameState, astro: GameStateThing, suit: GameStateSuit): GameViewKeysLabel | null {
  const jetpack = gameState_inSlot(state, astro.id, gameState_SLOT.jetpack);
  if (!jetpack || jetpack.value <= 0 || jetpack.health <= 0 || suit.airTicks === -2) return null;
  if (suit.airTicks === -1) return gameViewKeys_plain('jet', 1);
  const height = Math.max(0, astro.z - gameState_groundAt(state, astro.layer, astro.cell, astro.id, astro.z + 1));
  // Rising: the top is where gravity stops it (v² / 2g).
  const rest = astro.vz > 0 ? (astro.vz * astro.vz * state.planet.gravityEvery) / (2 * Math.max(1, state.planet.gravity)) : 0;
  return gameViewKeys_plain('jet', Math.min(1, height / Math.max(1, suit.peak, height + rest)));
}

/** In a ship or a dome: K out; in the crew's, once out of it before, J calls the robots and its pilot's L takes off; flying, the pilot's keys. */
function gameViewKeys_aboard(state: GameState, player: GameStatePlayer, astro: GameStateThing): GameViewKeys {
  const labels: GameViewKeys['labels'] = {};
  const place = state.things.get(astro.holder);
  const flight = gameViewFlight_of(state, astro.id);
  if (!place || gameDome_is(place) || !flight) return { walk: false, turn: false, labels: place ? { rightHand: gameViewKeys_plain('leave') } : labels };
  if (!flight.flying) {
    labels.rightHand = gameViewKeys_plain('leave');
    const call = gameShip_mayCall(state, astro) ? gameRobotShip_offers(state, place) : '';
    if (call) labels.leftHand = call === 'many' ? gameViewKeys_plain('callRobots') : { ...gameViewKeys_plain('callRobot'), name: state.robotName };
    if (gameShip_mayTakeOff(state, player, astro, place)) labels.jump = gameViewKeys_plain('takeOff');
    return { walk: false, turn: false, labels };
  }
  if (gameShipPilot_of(state, place) !== player || flight.warp > 0) return { walk: false, turn: false, labels };
  if (gameShipDevices_works(place, 'negativeEnergy') && flight.warpCharged && flight.warpBody) labels.leftHand = gameViewKeys_plain('warp');
  const flies = gameShipDevices_works(place, 'thrusters');
  if (flies) Object.assign(labels, { rightHand: gameViewKeys_plain('reverse'), jump: gameViewKeys_plain('propulsion') });
  return { walk: flies, turn: flies, labels };
}
