// @file Rules every thing shares: damage, death (turning into its death result), fusion when things meet, crafting.
import type { GameState, GameStateThing } from './gameState';
import { gameState_SLOT, gameState_event, gameState_groundAt, gameState_heldBy, gameState_remove, gameState_setHolder, gameState_spawn } from './gameState';
import { gameConversation_end } from './gameConversation';
import { gameDefend_hurt } from './gameDefend';
import { gameDifficulty_isLow } from './gameDifficulty';
import { gameDomeSite_is } from './gameDomeSite';
import { gameEvents_KIND } from './gameEvents';
import { gameComposition_none, gameComposition_of, gameComposition_raw, gameComposition_spill } from './gameComposition';
import { gameImmortal_is } from './gameImmortal';
import { gameMaterials_id, gameMaterials_isRock, gameMaterials_of } from './gameMaterials';
import type { GameRecipesCraft } from './gameRecipes';
import { gameRobotBreak_fallsApart, gameRobotBreak_hurt } from './gameRobotBreak';
import { gameRobotKit_isRobot } from './gameRobotKit';
import { gameRecipes_craft, gameRecipes_fusion } from './gameRecipes';
import { gameShipDevices_hit, gameShipDevices_isShip, gameShipDevices_spared } from './gameShipDevices';
import { hexGrid_ring } from './hexGrid';
import { lifeRelations_hurt, lifeRelations_isCrew, lifeRelations_species } from './lifeRelations';
import { lifeSleep_wake } from './lifeSleep';
import { thingTypes_get, thingTypes_id, thingTypes_isGenerated } from './thingTypes';

/** Lowers health; at 0 the thing dies. `by` = who did it (0 = nobody). */
export function gameRules_damage(state: GameState, thing: GameStateThing, amount: number, by: number): void {
  if (amount <= 0 || thing.health <= 0 || thingTypes_get(thing.type).key === 'rock') return; // a rock is one unit: it breaks no further
  if (thingTypes_get(thing.type).key === 'helmet' && gameDifficulty_isLow(state)) return; // the comm device cannot break
  if (gameImmortal_is(state, thing)) return;
  const ship = gameShipDevices_isShip(thing);
  if (gameShipDevices_spared(state, thing)) amount = 1;
  if (ship) gameShipDevices_hit(state, thing, amount); // a ship has no health: a hit may break its systems
  else if (!gameRobotBreak_hurt(state, thing, amount)) thing.health = Math.max(0, thing.health - amount); // a robot loses parts instead
  gameState_event(state, gameEvents_KIND.damage, thing.id, amount, by);
  if (by !== 0) lifeRelations_hurt(state, thing, by);
  if (by !== 0) gameDefend_hurt(state, thing, by);
  lifeSleep_wake(thing);
  gameConversation_end(state, thing);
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
  gameState_event(state, gameEvents_KIND.death, thing.id, thing.type, gameState_groundAt(state, thing.layer, gameRules_worldCell(state, thing), thing.id));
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
  let left = gameRules_leftover(state, thing);
  if (gameRobotKit_isRobot(thing)) left = gameRobotBreak_fallsApart(state, thing);
  for (const held of gameState_heldBy(state, thing.id)) {
    const raw = type.key === 'base' && held.slot === gameState_SLOT.storage ? gameComposition_raw(held) : null;
    if (raw) left[gameMaterials_id(raw[0])] += held.value; // a dome's stock: one thing per material, its units in `value`
    else gameState_setHolder(state, held, 0, 0, cell);
  }
  gameRules_removeThing(state, thing.id);
  const resultType = thingTypes_id(type.deathResult);
  const material = gameMaterials_isRock(type.deathResult) ? thing.material : 0; // a boulder breaks into rocks of its own material
  // The fruit of a plant that bears them can grow into another (gameNatureThings).
  const plant = type.tied && type.deathResult === 'fruit' ? lifeRelations_species(state, thing) : undefined;
  const species = plant?.reproduction === 'fruit' ? 100 + plant.index : 0;
  for (let i = 0; i < gameRules_resultCount(state, thing); i++) gameState_spawn(state, resultType, cell, { layer, material, facing: thing.facing, species });
  gameComposition_spill(state, left, cell, layer);
}

/** What a broken thing's results do not hold of what it was made of: it falls as raw rocks. A plant leaves only its fruit. */
function gameRules_leftover(state: GameState, thing: GameStateThing): number[] {
  const type = thingTypes_get(thing.type);
  if ((thingTypes_isGenerated(thing.type) && type.deathResult) || type.heldAction === 'eat' || type.key === 'grass') return gameComposition_none();
  const count = gameRules_resultCount(state, thing);
  const result = gameRules_resultUnits(state, thing);
  return gameComposition_of(state, thing).map((n, i) => Math.max(0, n - result[i] * count));
}

function gameRules_resultUnits(state: GameState, thing: GameStateThing): number[] {
  const type = thingTypes_id(thingTypes_get(thing.type).deathResult);
  return type ? gameComposition_of(state, { ...thing, type }) : gameComposition_none();
}

/** How many death results it leaves: as many as its type says, no more than it is made of (life: always all). */
function gameRules_resultCount(state: GameState, thing: GameStateThing): number {
  const type = thingTypes_get(thing.type);
  if (!thingTypes_id(type.deathResult) || gameDomeSite_is(thing)) return 0;
  const own = gameComposition_of(state, thing);
  if (thingTypes_isGenerated(thing.type) || own.every((n) => n === 0)) return type.deathCount;
  return gameRules_resultUnits(state, thing).reduce((most, n, i) => (n > 0 ? Math.min(most, Math.floor(own[i] / n)) : most), type.deathCount);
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

/** The names a thing goes by in the recipes: its type and, for a rock, its material. */
function gameRules_craftOf(thing: GameStateThing | undefined): string[] {
  if (!thing) return [''];
  const { key } = thingTypes_get(thing.type);
  const material = key === 'rock' ? gameMaterials_of(thing) : undefined;
  return material ? [key, material] : [key];
}

export function gameRules_recipe(tool: GameStateThing | undefined, component: GameStateThing): GameRecipesCraft | undefined {
  return gameRecipes_craft(gameRules_craftOf(tool), gameRules_craftOf(component));
}

/**
 * Crafting by action: `tool` held (or undefined = empty hand) on `component`. Results appear on the component's cell
 * (or the actor's cell when the component was held), or in the actor's empty hand `slot`. Returns true when a recipe matched.
 */
export function gameRules_craft(state: GameState, actor: GameStateThing, tool: GameStateThing | undefined, component: GameStateThing, slot = 0): boolean {
  const recipe = gameRules_recipe(tool, component);
  if (!recipe) return false;
  const cell = component.holder === 0 ? component.cell : actor.cell;
  const layer = actor.layer;
  if (recipe.consumesComponent) gameRules_removeThing(state, component.id);
  else gameRules_damage(state, component, 1, actor.id); // picking/working wears it down, so it cannot be repeated forever
  if (tool && recipe.consumesTool) gameRules_removeThing(state, tool.id);
  recipe.results.forEach((result, i) => gameState_spawn(state, thingTypes_id(result), slot && i === 0 ? actor.cell : cell, slot && i === 0 ? { layer, holder: actor.id, slot } : { layer }));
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
