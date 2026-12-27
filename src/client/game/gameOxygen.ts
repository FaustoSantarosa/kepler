// @file Oxygen: tanks refilling by themselves where there is oxygen, and the exchange between two tanks (players and NPC astronauts alike).
//
// Exchange (user 2026-12-24): between two people, both tanks end level (the giver keeps the odd one); a loose tank is
// emptied into the astronaut's until that is full. Whoever starts it puts down what its left hand (J) holds, takes its
// tank off its back into that hand, lets the oxygen flow, puts the tank back and picks its thing up again if it still
// lies within reach. Meanwhile neither side changes cell, and both turn the same way: the one who started it toward the
// other, the other (or the loose tank) as that one, its back to it. thing.exchange = ticks into it (-1: the other side),
// partner = the other side, setDown = what was put down. Numbers: lifeNpc.config.json `astronauts.oxygen`.
import { gameEvents_KIND } from './gameEvents';
import { gameLiquid_zone } from './gameLiquid';
import { gameMove_face } from './gameMove';
import type { GameState, GameStateThing } from './gameState';
import { gameState_SLOT, gameState_event, gameState_inSlot, gameState_setHolder } from './gameState';
import { gameSuit_nearBreathableShip } from './gameSuit';
import { gameWorld_FULL } from './gameWorld';
import { hexGrid_carryFacing, hexGrid_neighborAngle, hexGrid_ring, hexGrid_wrap } from './hexGrid';
import config from './lifeNpc.config.json';
import { lifeOpinion_change, lifeOpinion_group } from './lifeOpinion';
import { thingTypes_get } from './thingTypes';

const T = config.astronauts.oxygen;

/** What an exchange would do for whoever starts it; `low`: one of them is short of oxygen. */
export interface GameOxygenOffer {
  kind: 'give' | 'take' | 'refill';
  low: boolean;
}

/** The tank an astronaut breathes from: on its back, or unpacked in a hand (it is on a hose). */
export function gameOxygen_tank(state: GameState, astro: GameStateThing): GameStateThing | undefined {
  for (const slot of [gameState_SLOT.tank, gameState_SLOT.left, gameState_SLOT.right]) {
    const thing = gameState_inSlot(state, astro.id, slot);
    if (thing && thingTypes_get(thing.type).key === 'tank') return thing;
  }
  return undefined;
}

/** Whether its tank fills by itself: in an oxygen ambient, in or right beside a ship or dome with air. Not the crew's ship: it gives what it has (gameShipAir). */
export function gameOxygen_refills(state: GameState, astro: GameStateThing): boolean {
  return gameLiquid_zone(state, astro).ambient === 'oxygen' || gameSuit_nearBreathableShip(state, astro, false);
}

/** What an exchange with `target` would do now; null when there is none to make (no tank, busy, or too small a difference). */
export function gameOxygen_offer(state: GameState, astro: GameStateThing, target: GameStateThing): GameOxygenOffer | null {
  const key = thingTypes_get(target.type).key;
  if ((key !== 'tank' && key !== 'astronaut') || target.holder !== 0 || target.health <= 0 || target.exchange !== 0 || astro.exchange !== 0 || state.suits.get(target.id)?.passage) return null;
  const mine = gameOxygen_tank(state, astro);
  if (!mine) return null;
  if (key === 'tank') {
    if (gameWorld_FULL.oxygen - mine.value < T.leastDifference || target.value < 2) return null;
    return { kind: 'refill', low: mine.value < T.low };
  }
  const theirs = gameOxygen_tank(state, target);
  if (!theirs || Math.abs(mine.value - theirs.value) < Math.max(2, T.leastDifference)) return null;
  return { kind: mine.value > theirs.value ? 'give' : 'take', low: Math.min(mine.value, theirs.value) < T.low };
}

/** Starts an exchange (when there is one to make). */
export function gameOxygen_start(state: GameState, astro: GameStateThing, target: GameStateThing): void {
  const mine = gameOxygen_tank(state, astro);
  if (!mine || !gameOxygen_offer(state, astro, target)) return;
  Object.assign(astro, { exchange: 1, partner: target.id, setDown: 0, push: 0 });
  Object.assign(target, { exchange: -1, partner: astro.id, push: 0 });
  if (mine.slot !== gameState_SLOT.tank) return; // in a hand already
  const held = gameState_inSlot(state, astro.id, gameState_SLOT.left);
  if (held) {
    gameState_setHolder(state, held, 0, 0, astro.cell);
    astro.setDown = held.id;
    gameState_event(state, gameEvents_KIND.drop, held.id, astro.id);
  }
  gameState_setHolder(state, mine, astro.id, gameState_SLOT.left, astro.cell);
  gameState_event(state, gameEvents_KIND.unpack, mine.id, astro.id);
}

/** Every tick, on the entered planet: exchanges go on. */
export function gameOxygen_tick(state: GameState): void {
  for (const thing of state.things.values()) {
    if (thing.exchange === 0 || thing.body !== state.here) continue;
    if (thing.exchange > 0) gameOxygen_step(state, thing);
    else {
      const other = state.things.get(thing.partner);
      if (!other || other.exchange <= 0 || other.partner !== thing.id) thing.exchange = thing.partner = 0;
    }
  }
}

function gameOxygen_step(state: GameState, astro: GameStateThing): void {
  const target = state.things.get(astro.partner);
  const mine = gameOxygen_tank(state, astro);
  const theirs = target && (thingTypes_get(target.type).key === 'tank' ? target : gameOxygen_tank(state, target));
  const slot = target ? gameOxygen_slot(state, astro.cell, target.cell) : -1;
  if (!target || !mine || !theirs || astro.health <= 0 || target.health <= 0 || astro.holder !== 0 || target.holder !== 0 || (slot < 0 && target.cell !== astro.cell)) return gameOxygen_end(state, astro);
  if (slot >= 0) gameOxygen_turn(state, astro, hexGrid_neighborAngle(state.grid, astro.cell, slot));
  gameOxygen_turn(state, target, slot >= 0 ? hexGrid_carryFacing(state.grid, astro.cell, slot, astro.facing) : astro.facing);
  const at = astro.exchange++;
  if (at < T.takeTicks) return;
  const loose = theirs === target;
  const gives = !loose && mine.value > theirs.value;
  if (at === T.takeTicks) {
    gameState_event(state, gameEvents_KIND.exchange, astro.id, target.id);
    if (!loose) lifeOpinion_change(state, target, lifeOpinion_group(astro), gives ? T.opinionGive : T.opinionTake);
  }
  const left = T.takeTicks + T.flowTicks - at;
  if (left > 0) {
    const [from, to] = gives ? [mine, theirs] : [theirs, mine];
    const all = loose ? Math.min(gameWorld_FULL.oxygen - mine.value, theirs.value) : Math.floor((from.value - to.value) / 2);
    const moved = Math.ceil(all / left);
    from.value -= moved;
    to.value += moved;
    if (left === 1) gameState_event(state, gameEvents_KIND.oxygenGiven, gives ? astro.id : target.id, gives ? target.id : astro.id);
  }
  if (at >= T.takeTicks + T.flowTicks + T.backTicks) gameOxygen_end(state, astro);
}

/** Over, or broken off: the tank goes back, and the thing put down is picked up again if it is still within reach. */
function gameOxygen_end(state: GameState, astro: GameStateThing): void {
  const target = state.things.get(astro.partner);
  if (target && target.partner === astro.id) target.exchange = target.partner = 0;
  const mine = gameOxygen_tank(state, astro);
  const down = state.things.get(astro.setDown);
  astro.exchange = astro.partner = astro.setDown = 0;
  if (astro.health <= 0 || !mine) return;
  if (mine.slot !== gameState_SLOT.tank) {
    gameState_setHolder(state, mine, astro.id, gameState_SLOT.tank, astro.cell);
    gameState_event(state, gameEvents_KIND.pack, mine.id, astro.id);
  }
  const reach = hexGrid_ring(state.grid, astro.cell, config.astronauts.actions.grab.reach);
  if (!down || down.holder !== 0 || down.body !== astro.body || down.layer !== astro.layer || !reach.includes(down.cell)) return;
  gameState_setHolder(state, down, astro.id, gameState_SLOT.left, astro.cell);
  gameState_event(state, gameEvents_KIND.grab, down.id, astro.id);
}

/** One 15° step toward a facing. */
function gameOxygen_turn(state: GameState, thing: GameStateThing, facing: number): void {
  const gap = ((facing - thing.facing) % 24 + 36) % 24 - 12;
  if (gap !== 0) gameMove_face(thing, hexGrid_wrap(thing.facing + Math.sign(gap)), state.suits.get(thing.id));
}

/** The neighbor slot of `cell` that is `next`, or -1. */
function gameOxygen_slot(state: GameState, cell: number, next: number): number {
  for (let k = 0; k < state.grid.neighborCount[cell]; k++) if (state.grid.neighbors[cell * 6 + k] === next) return k;
  return -1;
}
