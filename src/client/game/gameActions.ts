// @file Which action a hand key would do now: every action allowed is found with its target, and the highest rank wins (players' chain of priorities, one per key).
//
// An action is not its label: grabbing a robot part and grabbing a rock are two actions with their own ranks, both
// labelled "Grab". Ranks, keys (J, K or both) and reach (cells from the astronaut; 1 = its own and the ones around) are in
// lifeNpc.config.json `astronauts.actions` (NPC lab). Of several targets for one action: what is in front first, then
// what is underfoot, then the nearest to the front. What an action does: gameHands_act.
// Never the same on both keys: J goes first, and K offers its next one. K takes things into its hand only when J's is full.
import { gameDefend_foe } from './gameDefend';
import { gameDome_open } from './gameDome';
import { gameDomeSite_is, gameDomeSite_takes } from './gameDomeSite';
import { gameColony_isNpc, gameColony_takes } from './gameColony';
import { gameCrew_is, gameCrew_isPlayer } from './gameCrew';
import { gameErrand_takes } from './gameErrand';
import { gameHands_held } from './gameHands';
import { gameImmortal_is } from './gameImmortal';
import { gameOxygen_offer } from './gameOxygen';
import { gameRules_recipe } from './gameRules';
import { gameRobot_wants } from './gameRobot';
import { gameRobotCraft_offered } from './gameRobotCraft';
import { gameRobotKit_isRobot, gameRobotKit_place } from './gameRobotKit';
import { gameRobotLoad_for } from './gameRobotLoad';
import { gameShipDevices_isShip } from './gameShipDevices';
import { gameShipDoor_landed } from './gameShipDoor';
import { gameShipPower_isFull, gameShipPower_takes } from './gameShipPower';
import type { GameState, GameStateThing } from './gameState';
import { gameSuitBroken_held } from './gameSuitBroken';
import { gameTales_isObject } from './gameTales';
import { gameTalk_isHostile, gameTalk_offer } from './gameTalk';
import { gameState_SLOT, gameState_at, gameState_inSlot } from './gameState';
import { gameWeapons_key, gameWeapons_target } from './gameWeapons';
import { hexGrid_closestSlot, hexGrid_ring } from './hexGrid';
import config from './lifeNpc.config.json';
import { thingTypes_get, thingTypes_id } from './thingTypes';

export type GameActionsId = keyof typeof config.astronauts.actions;
export type GameActionsHand = 'left' | 'right';

/** An action that can be done now. `label`: what the key says (verb_<label> in ui/uiText). */
export interface GameActionsOption {
  id: GameActionsId;
  label: string;
  target?: GameStateThing;
}

/** Taking something into the hand. */
const GRABS: ReadonlySet<GameActionsId> = new Set<GameActionsId>(['grabRecord', 'grabPart', 'grabHelmet', 'grabTank', 'grab', 'pick']);

/** Leaving its cell for a ship or a dome: not while a robot mends its suit. */
const LEAVES: ReadonlySet<GameActionsId> = new Set<GameActionsId>(['board', 'enter']);

/** Actions done to a robot: it stands still while someone may do one (lifeParts). */
export const gameActions_ON_ROBOT: ReadonlySet<GameActionsId> = new Set<GameActionsId>(['assembly', 'make', 'give', 'load']);

/** The living or whole things within `reach` cells, best placed first. */
export function gameActions_near(state: GameState, astro: GameStateThing, reach: number): GameStateThing[] {
  const { grid } = state;
  const count = grid.neighborCount[astro.cell];
  const front = hexGrid_closestSlot(grid, astro.cell, astro.facing, astro.parity);
  const cells: number[] = [];
  for (const turn of [0, 1, -1, 2, -2, 3]) {
    const cell = grid.neighbors[astro.cell * 6 + ((front + turn + count) % count)];
    if (!cells.includes(cell)) cells.push(cell);
    if (turn === 0) cells.push(astro.cell);
  }
  if (reach > 1) for (const cell of hexGrid_ring(grid, astro.cell, reach)) if (!cells.includes(cell)) cells.push(cell);
  const list: GameStateThing[] = [];
  for (const cell of cells) {
    for (const id of gameState_at(state, astro.layer, cell)) {
      const thing = state.things.get(id);
      if (thing && id !== astro.id && thing.health > 0 && !list.includes(thing)) list.push(thing);
    }
  }
  return list;
}

/** The highest ranked action of a hand's key, or null when it would do nothing. */
export function gameActions_pick(state: GameState, astro: GameStateThing, hand: GameActionsHand): GameActionsOption | null {
  const letter = hand === 'left' ? 'J' : 'K';
  const held = gameHands_held(state, astro, hand);
  const first = hand === 'right' ? gameActions_pick(state, astro, 'left') : null;
  const grabs = hand === 'left' || !!gameHands_held(state, astro, 'left');
  const near = new Map<number, GameStateThing[]>();
  const stays = gameSuitBroken_held(state, astro);
  const ranked = (Object.keys(config.astronauts.actions) as GameActionsId[])
    .filter((id) => config.astronauts.actions[id].keys.includes(letter))
    .sort((a, b) => config.astronauts.actions[b].rank - config.astronauts.actions[a].rank);
  for (const id of ranked) {
    if (id === first?.id || (!grabs && GRABS.has(id)) || (stays && LEAVES.has(id))) continue;
    const { reach } = config.astronauts.actions[id];
    let things = near.get(reach);
    if (!things) near.set(reach, (things = gameActions_near(state, astro, reach)));
    const option = held ? gameActions_withThing(state, astro, id, held, things) : gameActions_empty(state, astro, id, hand, things);
    if (option && option.label !== first?.label) return option;
  }
  return null;
}

/** Actions open to any hand, full or empty. */
function gameActions_any(state: GameState, astro: GameStateThing, id: GameActionsId, things: readonly GameStateThing[], held?: GameStateThing): GameActionsOption | null {
  switch (id) {
    case 'defend': return gameActions_on(id, gameWeapons_key(held) === 'staff' ? 'heal' : 'defend', gameDefend_foe(state, astro) ?? gameActions_foe(state, astro, held)); // whatever is in hand, or the fist
    case 'board': return gameActions_on(id, 'board', things.find((t) => gameShipDevices_isShip(t) && gameShipDoor_landed(state, t)));
    case 'enter': return gameActions_on(id, 'enter', things.find((t) => gameDome_open(t)));
    case 'read': {
      const target = things.find((t) => gameTales_isObject(state, t) && gameTalk_offer(state, t));
      return target ? { id, label: gameTalk_offer(state, target), target } : null;
    }
    case 'talk':
      for (const target of things) {
        if (gameTales_isObject(state, target)) continue; // read
        const label = gameTalk_offer(state, target);
        if (label && !(held && gameActions_busyWith(state, target, held))) return { id, label, target };
      }
      return null;
    case 'oxygenLow': case 'oxygen': case 'refill':
      for (const target of things) {
        const offer = gameOxygen_offer(state, astro, target);
        if (offer && (id === 'oxygenLow' ? offer.low : (offer.kind === 'refill') === (id === 'refill'))) return { id, label: `${offer.kind}Oxygen`, target };
      }
      return null;
    default: return null;
  }
}

function gameActions_empty(state: GameState, astro: GameStateThing, id: GameActionsId, hand: GameActionsHand, things: readonly GameStateThing[]): GameActionsOption | null {
  const gameActions_loose = (test: (key: string) => boolean) => things.find((t) => test(thingTypes_get(t.type).key) && gameActions_canGrab(state, astro, t, hand));
  switch (id) {
    case 'grabRecord': return gameActions_on(id, 'grab', things.find((t) => gameTales_isObject(state, t) && gameActions_canGrab(state, astro, t, hand)));
    case 'grabPart': return gameActions_on(id, 'grab', gameActions_loose((key) => key === 'robotPart'));
    case 'grabHelmet': return gameActions_on(id, 'grab', gameActions_loose((key) => key === 'helmet'));
    case 'grabTank': return gameActions_on(id, 'grab', gameActions_loose((key) => key === 'tank'));
    case 'grab': {
      const target = gameActions_loose(() => true);
      return gameActions_on(id, target && gameActions_eatsAtOnce(state, astro, target.type) ? 'eat' : 'grab', target);
    }
    case 'make': {
      const robot = things.find((t) => gameRobotKit_isRobot(t) && t.craft === 0 && gameRobotCraft_offered(state, t));
      return gameActions_on(id, robot && (gameRobotCraft_offered(state, robot)?.place ?? 0) > 0 ? 'selfMake' : 'make', robot);
    }
    case 'pick': {
      const target = things.find((t) => gameRules_recipe(undefined, t));
      const gives = target && gameRules_recipe(undefined, target)?.results[0];
      return gameActions_on(id, gives && gameActions_eatsAtOnce(state, astro, thingTypes_id(gives)) ? 'eat' : 'pick', target);
    }
    case 'punch': return gameActions_on(id, 'punch', things.find((t) => thingTypes_get(t.type).size === 'large' && thingTypes_get(t.type).footprint < 2));
    default: return gameActions_any(state, astro, id, things);
  }
}

function gameActions_withThing(state: GameState, astro: GameStateThing, id: GameActionsId, held: GameStateThing, things: readonly GameStateThing[]): GameActionsOption | null {
  const type = thingTypes_get(held.type);
  const helmetOn = state.suits.get(astro.id)?.helmetOn === 1;
  switch (id) {
    case 'assembly': return type.key === 'robotPart' ? gameActions_on(id, 'assembly', things.find((t) => gameActions_fits(state, t, held))) : null;
    case 'putOn': return type.key === 'helmet' && !helmetOn ? { id, label: 'putOn' } : null;
    case 'charge': {
      const ship = type.key === 'battery' ? things.find((t) => gameShipPower_takes(state, t)) : undefined;
      // Beside a full ship a robot goes first: it can use the materials.
      return (ship && gameShipPower_isFull(state) && gameActions_withThing(state, astro, 'load', held, things)) || gameActions_on(id, 'charge', ship);
    }
    case 'give': return gameActions_on(id, 'give', things.find((t) => gameActions_takes(state, t, held)));
    case 'load': return gameActions_on(id, 'load', things.find((t) => gameRobotKit_isRobot(t) && t.craft === 0 && gameRobotLoad_for(state, t, held) >= 0));
    case 'eat': return type.heldAction === 'eat' && !helmetOn ? { id, label: 'eat' } : null;
    case 'wear': return type.key === 'tank' || type.key === 'jetpack' ? { id, label: 'wear' } : null;
    case 'craft': return gameActions_on(id, 'craft', things.find((t) => gameRules_recipe(held, t)));
    default: return gameActions_any(state, astro, id, things, held);
  }
}

/** Without a helmet food is not kept in the hand: grabbing or picking it is eating it (user 2026-12-27). */
export function gameActions_eatsAtOnce(state: GameState, astro: GameStateThing, type: number): boolean {
  return thingTypes_get(type).heldAction === 'eat' && state.suits.get(astro.id)?.helmetOn === 0;
}

function gameActions_on(id: GameActionsId, label: string, target: GameStateThing | undefined): GameActionsOption | null {
  return target ? { id, label, target } : null;
}

/** Whether a robot takes this loose part on its body now. */
export function gameActions_fits(state: GameState, robot: GameStateThing, part: GameStateThing): boolean {
  return gameRobotKit_isRobot(robot) && robot.health > 0 && robot.holder === 0 && robot.craft === 0 && gameRobotKit_place(state, robot, part.species, part.value) > 0;
}

/** What is in hand is for them (a gift, a blow for who means harm): that goes before talking. */
function gameActions_busyWith(state: GameState, target: GameStateThing, held: GameStateThing): boolean {
  return gameActions_takes(state, target, held) || gameTalk_isHostile(state, target);
}

/** Someone who takes a gift: a hungry NPC mate food, another human what it can use, the crew's robot (its storages full) what mends the ship. */
function gameActions_takes(state: GameState, target: GameStateThing, held: GameStateThing): boolean {
  const type = thingTypes_get(held.type);
  const food = type.feeding > 0 && type.healing >= 0;
  if (gameDomeSite_is(target)) return gameDomeSite_takes(state, target, held);
  if (gameRobotKit_isRobot(target)) return target.craft === 0 && gameRobot_wants(state, target, held) && gameRobotLoad_for(state, target, held) < 0;
  if (gameCrew_is(target)) return food && !gameCrew_isPlayer(state, target.id);
  return gameErrand_takes(state, target, held) || (gameColony_isNpc(target) && gameColony_takes(held));
}

/** With a weapon in hand: whoever means harm, as far as it reaches; a staff, whoever is hurt. */
function gameActions_foe(state: GameState, astro: GameStateThing, held: GameStateThing | undefined): GameStateThing | undefined {
  const target = gameWeapons_target(state, astro, held);
  if (!target || !held) return undefined;
  if (gameWeapons_key(held) === 'staff') return target.health < thingTypes_get(target.type).maxHealth && !gameRobotKit_isRobot(target) ? target : undefined;
  return gameTalk_isHostile(state, target) ? target : undefined;
}

/** Loose, not too large, nothing on top of it, and hands enough (a two-handed thing needs both). */
function gameActions_canGrab(state: GameState, astro: GameStateThing, thing: GameStateThing, hand: GameActionsHand): boolean {
  const type = thingTypes_get(thing.type);
  if (type.size === 'large' || thing.exchange !== 0 || gameImmortal_is(state, thing)) return false;
  if (type.hands === 2 && gameHands_held(state, astro, hand === 'left' ? 'right' : 'left')) return false;
  return !gameState_at(state, thing.layer, thing.cell).some((id) => id !== astro.id && id !== thing.id && (state.things.get(id)?.z ?? 0) > thing.z);
}

/** What J + K would do: the helmet off, or on (one in a hand or within reach); '' = nothing. */
export function gameActions_helmet(state: GameState, astro: GameStateThing): '' | 'off' | 'on' {
  if (state.suits.get(astro.id)?.helmetOn) return 'off';
  return gameActions_spareHelmet(state, astro) ? 'on' : '';
}

export function gameActions_spareHelmet(state: GameState, astro: GameStateThing): GameStateThing | undefined {
  const gameActions_isHelmet = (t: GameStateThing | undefined) => !!t && thingTypes_get(t.type).key === 'helmet';
  return [gameState_SLOT.left, gameState_SLOT.right].map((slot) => gameState_inSlot(state, astro.id, slot)).find(gameActions_isHelmet)
    ?? gameActions_near(state, astro, config.astronauts.actions.grabHelmet.reach).find(gameActions_isHelmet);
}
