// @file Animals make way for people: one that stands where an astronaut is walking to steps aside, if there is a free cell off the way.
//
// Each species bears people nearer or less near (`mind.makeWay.cells`, from its seed): that many cells ahead of the
// walker it moves. What matters more to it (hunting, running, defending) comes first. Nobody moves for who stands still.
import { ecoDeed_ACTS } from './ecoDeed';
import { gameConversation_holds } from './gameConversation';
import { gameMove_FINE } from './gameMove';
import { gameNatureActs_of } from './gameNatureActs';
import type { GameState, GameStateThing } from './gameState';
import { gameState_at } from './gameState';
import { hexGrid_carryFacing, hexGrid_closestSlot, hexGrid_distance2, hexGrid_neighborAngle, hexGrid_wrap } from './hexGrid';
import { lifeMind_ACTION, lifeMind_TUNING } from './lifeMind';
import { lifeRelations_species } from './lifeRelations';
import type { LifeSpeciesDef } from './lifeSpecies';
import { lifeWalk_canEnter, lifeWalk_hop } from './lifeWalk';
import { thingTypes_get, thingTypes_isGenerated, thingTypes_wades } from './thingTypes';

/** Where an astronaut is walking: the cells ahead, nearest first. */
interface LifeMakeWay {
  walker: GameStateThing;
  cells: number[];
}

/** What its ecosystem has it do that nobody interrupts; a hunter's meal is a hunt too. */
const FIRST = new Set(['flee', 'stand', 'join', 'swim', 'ashore', 'breed'].map((name) => (ecoDeed_ACTS as readonly string[]).indexOf(name)));
const EATS = ecoDeed_ACTS.indexOf('eat');

/** The ways of all who walk now. */
function lifeMakeWay_ways(state: GameState, beings: readonly GameStateThing[]): LifeMakeWay[] {
  const ways: LifeMakeWay[] = [];
  const { grid } = state;
  for (const walker of beings) {
    if (thingTypes_get(walker.type).key !== 'astronaut' || walker.asleep || walker.flight > 0) continue;
    const dir = lifeMakeWay_heading(state, walker);
    if (dir === null) continue;
    const cells: number[] = [];
    let [cell, facing, parity] = [walker.cell, dir, walker.parity];
    for (let i = 0; i < lifeMind_TUNING.makeWay.cells[1]; i++) {
      const slot = hexGrid_closestSlot(grid, cell, facing, parity);
      const next = grid.neighbors[cell * 6 + slot];
      if (next < 0) break;
      facing = hexGrid_carryFacing(grid, cell, slot, facing);
      parity ^= 1;
      cells.push(next);
      cell = next;
    }
    ways.push({ walker, cells });
  }
  return ways;
}

/** The direction (24 steps) it is walking in, null = it stands. */
function lifeMakeWay_heading(state: GameState, walker: GameStateThing): number | null {
  for (const player of state.players.values()) {
    if (player.thingId !== walker.id) continue;
    const suit = state.suits.get(walker.id);
    return suit?.walkKeys ? hexGrid_wrap(walker.facing + Math.round(suit.walkOffset / gameMove_FINE)) : null;
  }
  return walker.action === lifeMind_ACTION.idle || walker.action === lifeMind_ACTION.attack || gameConversation_holds(state, walker) ? null : walker.facing;
}

/** How many cells ahead of a walker a species moves: the fewer, the better it bears people. */
function lifeMakeWay_notices(species: LifeSpeciesDef): number {
  const [least, most] = lifeMind_TUNING.makeWay.cells;
  return least + (species.look.seed % (most - least + 1));
}

/** Who stands in the way of someone walking and would step aside, by id, and to which cell. Every tick: walkers are fast. */
export function lifeMakeWay_asked(state: GameState, beings: readonly GameStateThing[]): Map<number, number> {
  const asked = new Map<number, number>();
  for (const way of lifeMakeWay_ways(state, beings)) {
    way.cells.forEach((cell, ahead) => {
      for (const id of gameState_at(state, way.walker.layer, cell)) {
        const thing = state.things.get(id);
        const species = thing && thingTypes_isGenerated(thing.type) ? lifeRelations_species(state, thing) : undefined;
        if (!thing || !species || species.tied || thing.asleep || ahead >= lifeMakeWay_notices(species) || asked.has(id)) continue;
        const to = lifeMakeWay_cell(state, thing, species, way);
        if (to >= 0) asked.set(id, to);
      }
    });
  }
  return asked;
}

/** The free cell off the way, farthest from the walker; -1 = no room, no need (it is walked over) or something better to do. */
function lifeMakeWay_cell(state: GameState, thing: GameStateThing, species: LifeSpeciesDef, way: LifeMakeWay): number {
  if (thing.flight > 0 || thingTypes_wades(thingTypes_get(way.walker.type), thingTypes_get(thing.type))) return -1;
  const act = gameNatureActs_of(thing);
  if (FIRST.has(act) || (act === EATS && species.diet === 'meat')) return -1;
  const { grid } = state;
  let best = -1;
  let far = -1;
  for (let k = 0; k < grid.neighborCount[thing.cell]; k++) {
    const next = grid.neighbors[thing.cell * 6 + k];
    if (way.cells.includes(next) || next === way.walker.cell || !lifeWalk_canEnter(state, thing, species, next)) continue;
    const away = hexGrid_distance2(grid, next, way.walker.cell);
    if (away > far) [best, far] = [next, away];
  }
  return best;
}

/** It steps there. */
export function lifeMakeWay_go(state: GameState, thing: GameStateThing, species: LifeSpeciesDef, cell: number): void {
  const { grid } = state;
  thing.action = lifeMind_ACTION.makeWay;
  thing.target = 0;
  thing.following = 0;
  thing.cooldown = 0; // left from a push: its ecosystem never clears it
  for (let k = 0; k < grid.neighborCount[thing.cell]; k++) if (grid.neighbors[thing.cell * 6 + k] === cell) thing.facing = hexGrid_wrap(hexGrid_neighborAngle(grid, thing.cell, k)) & ~1;
  lifeWalk_hop(state, thing, species, cell);
}
