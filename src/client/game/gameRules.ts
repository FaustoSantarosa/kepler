// @file Rules every thing shares: damage, death (turning into its death result), fusion when things meet, crafting.
import type { GameState, GameStateThing } from './gameState';
import { gameState_event, gameState_heldBy, gameState_remove, gameState_setHolder, gameState_spawn } from './gameState';
import { gameEvents_KIND } from './gameEvents';
import { gameRecipes_craft, gameRecipes_fusion } from './gameRecipes';
import { gameShipDevices_hit, gameShipDevices_isShip } from './gameShipDevices';
import { hexGrid_ring } from './hexGrid';
import { lifeRelations_hurt, lifeRelations_isCrew } from './lifeRelations';
import { lifeSleep_wake } from './lifeSleep';
import { thingTypes_get, thingTypes_id } from './thingTypes';

/** Lowers health; at 0 the thing dies. `by` = who did it (0 = nobody). */
export function gameRules_damage(state: GameState, thing: GameStateThing, amount: number, by: number): void {
  if (amount <= 0 || thing.health <= 0) return;
  thing.health = Math.max(0, thing.health - amount);
  gameState_event(state, gameEvents_KIND.damage, thing.id, amount, by);
  if (gameShipDevices_isShip(thing)) gameShipDevices_hit(state, thing, amount); // a hit on a ship may also break its devices
  if (by !== 0) lifeRelations_hurt(state, thing, by);
  lifeSleep_wake(thing);
  if (thing.health === 0) gameRules_kill(state, thing);
}

/**
 * Death: the thing turns into its death result. An astronaut is never removed: it stays (a crew member's death freezes the game).
 * Things it held fall where it was.
 */
export function gameRules_kill(state: GameState, thing: GameStateThing): void {
  const type = thingTypes_get(thing.type);
  if (state.header.immortal && type.key === 'astronaut' && lifeRelations_isCrew(state, thing.id)) {
    thing.health = 1; // test flag ?inmortal: a crew member lives on at 1 health
    return;
  }
  thing.health = 0;
  gameState_event(state, gameEvents_KIND.death, thing.id, thing.type);
  if (type.key === 'astronaut') {
    // A crew member's death ends the game; another human's body just stays (what it held falls).
    if (!lifeRelations_isCrew(state, thing.id)) {
      const at = gameRules_worldCell(state, thing);
      for (const held of gameState_heldBy(state, thing.id)) gameState_setHolder(state, held, 0, 0, at);
      return;
    }
    if (!state.header.gameOver) {
      state.header.gameOver = 1;
      state.header.deadThingId = thing.id;
      gameState_event(state, gameEvents_KIND.gameOver, thing.id);
    }
    return;
  }
  const cell = gameRules_worldCell(state, thing);
  const layer = thing.layer;
  for (const held of gameState_heldBy(state, thing.id)) gameState_setHolder(state, held, 0, 0, cell);
  gameRules_removeThing(state, thing.id);
  const resultType = thingTypes_id(type.deathResult);
  for (let i = 0; resultType && i < type.deathCount; i++) gameState_spawn(state, resultType, cell, { layer, facing: thing.facing });
}

/** Removes a thing and tells guests. */
export function gameRules_removeThing(state: GameState, id: number): void {
  for (const held of gameState_heldBy(state, id)) gameState_event(state, gameEvents_KIND.removed, held.id);
  gameState_remove(state, id);
  gameState_event(state, gameEvents_KIND.removed, id);
}

/** After a thing is dropped or lands: fuses with a partner lying in the same or a neighbor cell, if a recipe says so. */
export function gameRules_tryFusion(state: GameState, thing: GameStateThing): boolean {
  if (thing.holder !== 0) return false;
  const key = thingTypes_get(thing.type).key;
  for (const cell of hexGrid_ring(state.grid, thing.cell, 1)) {
    for (const other of state.things.values()) {
      if (other.id === thing.id || other.holder !== 0 || other.body !== thing.body || other.cell !== cell || other.layer !== thing.layer) continue;
      const fusion = gameRecipes_fusion(key, thingTypes_get(other.type).key);
      if (!fusion) continue;
      const at = thing.cell;
      gameRules_removeThing(state, thing.id);
      gameRules_removeThing(state, other.id);
      for (const result of fusion.results) gameState_spawn(state, thingTypes_id(result), at, { layer: thing.layer });
      gameState_event(state, gameEvents_KIND.fusion, thingTypes_id(fusion.results[0]), at);
      return true;
    }
  }
  return false;
}

/**
 * Crafting by action: `tool` held (or undefined = empty hand) on `component`. Results appear on the component's cell
 * (or the actor's cell when the component was held). Returns true when a recipe matched.
 */
export function gameRules_craft(state: GameState, actor: GameStateThing, tool: GameStateThing | undefined, component: GameStateThing): boolean {
  const recipe = gameRecipes_craft(tool ? thingTypes_get(tool.type).key : '', thingTypes_get(component.type).key);
  if (!recipe) return false;
  const cell = component.holder === 0 ? component.cell : actor.cell;
  const layer = actor.layer;
  if (recipe.consumesComponent) gameRules_removeThing(state, component.id);
  else gameRules_damage(state, component, 1, actor.id); // picking/working wears it down, so it cannot be repeated forever
  if (tool && recipe.consumesTool) gameRules_removeThing(state, tool.id);
  for (const result of recipe.results) gameState_spawn(state, thingTypes_id(result), cell, { layer });
  gameState_event(state, gameEvents_KIND.craft, thingTypes_id(recipe.results[0]), actor.id);
  return true;
}

/** Where a thing physically is: its own cell when lying, its holder's cell when carried. */
export function gameRules_worldCell(state: GameState, thing: GameStateThing): number {
  let current = thing;
  for (let depth = 0; current.holder !== 0 && depth < 4; depth++) {
    const holder = state.things.get(current.holder);
    if (!holder) break;
    current = holder;
  }
  return current.cell;
}
