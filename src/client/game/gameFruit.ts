// @file Fruit picked from a tree sprouts into another tree (user 2026-12-27), by the rules of the fruit of an ecosystem's plants (gameNatureThings): after a while, beside whoever holds it, or it waits; it dries up in the end.
//
// thing.value of a fruit = the tick from which it can sprout; 0 = plain food (scattered at the start, supplies, left by
// a plant that bears none). Trees are not of any ecosystem, so this has its own clock.
import { ecoRules_CONFIG } from './ecoRules';
import { gameCave_LAYER, gameCave_opening } from './gameCave';
import { gameEvents_KIND } from './gameEvents';
import { gameRandom_PURPOSE, gameRandom_range } from './gameRandom';
import { gameRoom_free } from './gameRoom';
import { gameRules_removeThing } from './gameRules';
import type { GameState, GameStateThing } from './gameState';
import { gameState_at, gameState_blocked, gameState_event, gameState_spawn } from './gameState';
import { gameWorld_barren, gameWorld_underSea } from './gameWorld';
import { hexGrid_ring } from './hexGrid';
import { thingTypes_id } from './thingTypes';

/** It is looked at every so many ticks. */
const EVERY = 20;

/** Just picked from a tree: from when it can sprout. */
export function gameFruit_picked(state: GameState, fruit: GameStateThing | undefined): void {
  if (!fruit || fruit.type !== thingTypes_id('fruit')) return;
  const { time, breed } = ecoRules_CONFIG;
  const [least, most] = breed.fruit;
  fruit.value = state.header.tick + gameRandom_range(least * time.stepTicks, most * time.stepTicks, state.header.seed, state.header.tick, fruit.id, gameRandom_PURPOSE.spawn);
}

/** The entered planet's picked fruit: those whose time has come sprout where there is room, or dry up after waiting too long. */
export function gameFruit_tick(state: GameState): void {
  const { tick } = state.header;
  if (tick % EVERY !== 0) return;
  const type = thingTypes_id('fruit');
  const { time, breed } = ecoRules_CONFIG;
  for (const fruit of [...state.things.values()]) {
    if (fruit.type !== type || fruit.value === 0 || fruit.value > tick || fruit.body !== state.here || fruit.flight > 0) continue;
    const cell = gameFruit_place(state, fruit);
    if (cell >= 0) {
      gameRules_removeThing(state, fruit.id);
      const tree = gameState_spawn(state, thingTypes_id('tree'), cell, { facing: gameRandom_range(0, 11, state.header.seed, tick, fruit.id, gameRandom_PURPOSE.worldKind) * 2 });
      gameState_event(state, gameEvents_KIND.born, tree.id, fruit.id);
    } else if (tick - fruit.value > breed.eggLife * time.stepTicks) gameRules_removeThing(state, fruit.id);
  }
}

/** Where its tree would stand: its own cell or one beside it, beside its holder when held; -1 = nowhere (in a ship, a cave, a barren land, no room). */
function gameFruit_place(state: GameState, fruit: GameStateThing): number {
  const at = fruit.holder ? state.things.get(fruit.holder) : fruit;
  if (!at || at.holder !== 0 || at.layer === gameCave_LAYER || gameWorld_barren(state)) return -1;
  const gameFruit_open = (cell: number): boolean => !(fruit.holder && cell === at.cell) && !gameState_at(state, at.layer, cell).some((id) => id !== fruit.id) && !gameState_blocked(state, at.layer, cell, 0)
    && !gameWorld_underSea(state, cell) && !gameCave_opening(state, cell) && gameRoom_free(state, at.layer, cell);
  if (gameFruit_open(at.cell)) return at.cell;
  return hexGrid_ring(state.grid, at.cell, 1).find(gameFruit_open) ?? -1;
}
