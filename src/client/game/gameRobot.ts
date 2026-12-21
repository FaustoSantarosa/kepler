// @file The ship's robot: asks for materials and a battery, repairs the ship step by step, then offers to craft.
//
// LIFE.md §8. Players give it things by tapping a hand key with the thing held while facing the robot (gameHands_tap).
// Given things go into its storage. Charge = batteries given (each battery is used up for gameRobot_TUNING.repairsPerBattery
// repairs). Each step mends 1 chassis health; with the chassis whole, each step fixes one broken ship device
// (gameShipDevices, in HUD order). Once the ship is whole it crafts from what it holds, using the same recipes as players (gameRecipes).
// It speaks through 'say' events (phrase ids in gameRobot_PHRASE; the UI turns them into bubbles in the player's language).
import type { GameState, GameStateThing } from './gameState';
import { gameState_SLOT, gameState_event, gameState_heldBy, gameState_remove, gameState_setHolder, gameState_spawn } from './gameState';
import { gameEvents_KIND } from './gameEvents';
import { gameRecipes_CRAFTS } from './gameRecipes';
import { gameShipDevices_firstBroken, gameShipDevices_repair } from './gameShipDevices';
import { hexGrid_distance2, hexGrid_ring } from './hexGrid';
import { thingTypes_get, thingTypes_id } from './thingTypes';

/** Phrases (say events, b = phrase, c = a thing type when the phrase names one). Shared by robots and intelligent beings. */
export const gameRobot_PHRASE = {
  needMaterials: 1,
  needBattery: 2,
  thanks: 3,
  repairing: 4,
  shipRepaired: 5,
  offerCraft: 6,
  crafted: 7,
  hungry: 8,
  angry: 9,
  friendly: 10,
  greeting: 11,
  cannotUse: 12,
} as const;

export const gameRobot_TUNING = {
  /** Things the robot repairs the ship with. */
  materials: ['copper', 'beam', 'wood', 'rock'] as readonly string[],
  /** Ticks between repair steps, and ship health per step. */
  repairTicks: 60,
  repairsPerBattery: 3,
  /** Ticks between things it says while the crew is near; how near (rings). */
  sayTicks: 160,
  hearRings: 4,
  /** Ticks between crafting attempts once the ship is whole. */
  craftTicks: 100,
};

/** One robot next to the ship at the start (ring 3, first free cell in neighbor order). */
export function gameRobot_place(state: GameState): void {
  const ship = gameRobot_ship(state, state.here);
  if (!ship) return;
  const cell = hexGrid_ring(state.grid, ship.cell, 3).find((c) => !hexGrid_ring(state.grid, ship.cell, 2).includes(c)) ?? ship.cell;
  gameState_spawn(state, thingTypes_id('robot'), cell, { facing: 0, value: 0 });
}

/** Whether the robot takes this thing from a player (a material, a battery, or anything while it can craft with it). */
export function gameRobot_wants(robot: GameStateThing, item: GameStateThing): boolean {
  if (thingTypes_get(robot.type).key !== 'robot' || robot.health <= 0) return false;
  const key = thingTypes_get(item.type).key;
  if (key === 'battery' || gameRobot_TUNING.materials.includes(key)) return true;
  return gameRecipes_CRAFTS.some((r) => r.tool === key || r.component === key);
}

/** A player hands the robot something (it goes into its storage). */
export function gameRobot_receive(state: GameState, giver: GameStateThing, robot: GameStateThing, item: GameStateThing): void {
  if (!gameRobot_wants(robot, item)) {
    gameState_event(state, gameEvents_KIND.say, robot.id, gameRobot_PHRASE.cannotUse, item.type);
    return;
  }
  gameState_setHolder(state, item, robot.id, gameState_SLOT.storage, robot.cell);
  item.prevOwner = giver.id;
  gameState_event(state, gameEvents_KIND.give, item.id, giver.id, robot.id);
  gameState_event(state, gameEvents_KIND.say, robot.id, gameRobot_PHRASE.thanks, item.type);
}

export function gameRobot_tick(state: GameState): void {
  const tick = state.header.tick;
  const robotType = thingTypes_id('robot');
  for (const robot of state.things.values()) {
    if (robot.type !== robotType || robot.health <= 0 || robot.holder !== 0 || robot.body !== state.here) continue;
    const ship = gameRobot_ship(state, robot.body);
    const broken = ship ? ship.health < thingTypes_get(ship.type).maxHealth || gameShipDevices_firstBroken(ship) !== null : false;
    if (ship && broken && (tick + robot.id) % gameRobot_TUNING.repairTicks === 0) gameRobot_repair(state, robot, ship);
    if (!broken && (tick + robot.id) % gameRobot_TUNING.craftTicks === 0) gameRobot_craft(state, robot);
    if ((tick + robot.id) % gameRobot_TUNING.sayTicks === 0 && gameRobot_crewNear(state, robot)) {
      const stored = gameState_heldBy(state, robot.id);
      const hasMaterial = stored.some((t) => gameRobot_TUNING.materials.includes(thingTypes_get(t.type).key));
      const phrase = !broken
        ? gameRobot_PHRASE.offerCraft
        : !hasMaterial
          ? gameRobot_PHRASE.needMaterials
          : robot.value <= 0 && !stored.some((t) => thingTypes_get(t.type).key === 'battery')
            ? gameRobot_PHRASE.needBattery
            : gameRobot_PHRASE.repairing;
      gameState_event(state, gameEvents_KIND.say, robot.id, phrase, phrase === gameRobot_PHRASE.needMaterials ? thingTypes_id('copper') : 0);
    }
  }
}

/** One repair step: needs charge (a stored battery is used up for several steps) and one material. */
function gameRobot_repair(state: GameState, robot: GameStateThing, ship: GameStateThing): void {
  const stored = gameState_heldBy(state, robot.id);
  if (robot.value <= 0) {
    const battery = stored.find((t) => thingTypes_get(t.type).key === 'battery');
    if (!battery) return;
    gameState_remove(state, battery.id);
    gameState_event(state, gameEvents_KIND.removed, battery.id);
    robot.value = gameRobot_TUNING.repairsPerBattery;
  }
  const material = stored.find((t) => gameRobot_TUNING.materials.includes(thingTypes_get(t.type).key));
  if (!material) return;
  gameState_remove(state, material.id);
  gameState_event(state, gameEvents_KIND.removed, material.id);
  robot.value--;
  const max = thingTypes_get(ship.type).maxHealth;
  const device = ship.health >= max ? gameShipDevices_firstBroken(ship) : null;
  if (device) gameShipDevices_repair(ship, device);
  else ship.health = Math.min(max, ship.health + 1);
  const whole = ship.health === max && gameShipDevices_firstBroken(ship) === null;
  gameState_event(state, gameEvents_KIND.say, robot.id, whole ? gameRobot_PHRASE.shipRepaired : gameRobot_PHRASE.repairing);
}

/** Crafts the first recipe it can with what it holds (empty-hand recipes are left to players); drops the result next to it. */
function gameRobot_craft(state: GameState, robot: GameStateThing): void {
  const stored = gameState_heldBy(state, robot.id);
  for (const recipe of gameRecipes_CRAFTS) {
    if (!recipe.tool) continue;
    const tool = stored.find((t) => gameRobot_keyOf(t) === recipe.tool);
    const component = stored.find((t) => gameRobot_keyOf(t) === recipe.component && t !== tool);
    if (!tool || !component) continue;
    for (const used of [recipe.consumesComponent ? component : null, recipe.consumesTool ? tool : null]) {
      if (!used) continue;
      gameState_remove(state, used.id);
      gameState_event(state, gameEvents_KIND.removed, used.id);
    }
    for (const result of recipe.results) {
      const cell = hexGrid_ring(state.grid, robot.cell, 1).find((c) => c !== robot.cell) ?? robot.cell;
      gameState_spawn(state, thingTypes_id(result), cell, { prevOwner: robot.id });
    }
    gameState_event(state, gameEvents_KIND.craft, thingTypes_id(recipe.results[0]), robot.id);
    gameState_event(state, gameEvents_KIND.say, robot.id, gameRobot_PHRASE.crafted, thingTypes_id(recipe.results[0]));
    return;
  }
}

function gameRobot_keyOf(thing: GameStateThing): string {
  return thingTypes_get(thing.type).key;
}

/** The ship, when it is on this planet (body index + 1). */
function gameRobot_ship(state: GameState, body: number): GameStateThing | undefined {
  const shipType = thingTypes_id('ship');
  for (const thing of state.things.values()) if (thing.type === shipType && thing.body === body) return thing;
  return undefined;
}

function gameRobot_crewNear(state: GameState, robot: GameStateThing): boolean {
  const limit = (gameRobot_TUNING.hearRings + 0.5) ** 2 * 256;
  for (const player of state.players.values()) {
    const astro = state.things.get(player.thingId);
    if (astro && astro.health > 0 && astro.body === robot.body && hexGrid_distance2(state.grid, astro.cell, robot.cell) <= limit) return true;
  }
  return false;
}
