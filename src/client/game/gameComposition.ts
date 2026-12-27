// @file What everything is made of, in units of the nine raw materials (user 2026-12-25, decision 0078), and turning a thing into its raw rocks.
//
// Generated things get theirs as they are generated: a rock from its material and size, a robot's part from its kind and
// level (one iron and a unit per level of the kind's own material), a robot from its parts, a species from its rolled
// type, a ship, dome or dwelling from the run's seed and whose it is. The rest is a table (thingTypes `composition`).
import type { GameMaterialsKey } from './gameMaterials';
import { gameMaterials_CONFIG, gameMaterials_LIST, gameMaterials_hasSize, gameMaterials_id, gameMaterials_isRock, gameMaterials_of } from './gameMaterials';
import { gameRandom_PURPOSE, gameRandom_range } from './gameRandom';
import type { GameRobotKitKind, GameRobotKitPart } from './gameRobotKit';
import { gameRobotKit_isRobot, gameRobotKit_part, gameRobotKit_parts } from './gameRobotKit';
import type { GameState, GameStateThing } from './gameState';
import { gameState_blocked, gameState_spawn } from './gameState';
import { hexGrid_ring } from './hexGrid';
import type { ThingTypesDef } from './thingTypes';
import { thingTypes_get, thingTypes_id } from './thingTypes';

/** Units of each material, by its place in gameMaterials_LIST. */
export type GameComposition = number[];

/** What a part has besides its one iron: this, as many units as its level. Computation: one of each of the nine per level. */
export const gameComposition_KIND: Record<Exclude<GameRobotKitKind, 'computation'>, GameMaterialsKey> = {
  battery: 'lithium', wheels: 'carbon', helix: 'silicon', radiation: 'uranium', light: 'sodium', magnetism: 'nickel', storage: 'sulfur', grabbing: 'iron', laser: 'copper',
};
/** Built one by one for the run: how far from the table a ship's, dome's or dwelling's units go, %. */
const BUILT = ['ship', 'otherShip', 'base', 'dwelling'];
const BUILT_PERCENT = [75, 125];

export function gameComposition_none(): GameComposition {
  return gameMaterials_LIST.map(() => 0);
}

export function gameComposition_from(units: ThingTypesDef['composition']): GameComposition {
  return gameMaterials_LIST.map((key) => units[key] ?? 0);
}

export function gameComposition_total(units: GameComposition): number {
  return units.reduce((sum, n) => sum + n, 0);
}

export function gameComposition_add(a: GameComposition, b: GameComposition): GameComposition {
  return a.map((n, i) => n + b[i]);
}

/** What one more of these costs, and is made of. */
export function gameComposition_part({ kind, level }: GameRobotKitPart): GameComposition {
  if (kind === 'computation') return gameMaterials_LIST.map(() => level);
  const units = gameComposition_none();
  units[gameMaterials_id('iron')]++;
  units[gameMaterials_id(gameComposition_KIND[kind])] += level;
  return units;
}

export function gameComposition_of(state: GameState, thing: GameStateThing): GameComposition {
  const { key, composition } = thingTypes_get(thing.type);
  const units = gameComposition_none();
  if (gameMaterials_isRock(key)) {
    units[thing.material] = gameMaterials_CONFIG.levels[key];
    return units;
  }
  if (key === 'robotPart') {
    const part = gameRobotKit_part(thing);
    return part ? gameComposition_part(part) : units;
  }
  if (gameRobotKit_isRobot(thing)) return gameRobotKit_parts(state, thing).reduce((sum, part) => gameComposition_add(sum, gameComposition_part(part)), units);
  if (key === 'base' && thing.species === 0 && thing.value === 1) return units; // the crew's, being built: only what it holds (gameDomeSite)
  const table = gameComposition_from(composition);
  if (!BUILT.includes(key)) return table;
  return table.map((n, i) => Math.round((n * gameRandom_range(BUILT_PERCENT[0], BUILT_PERCENT[1], state.header.seed, thing.type * 1000 + thing.species, i, gameRandom_PURPOSE.materials)) / 100));
}

/** A raw piece's material and units (a rock of any size, a piece of copper, wood); null for anything else. */
export function gameComposition_raw(thing: Pick<GameStateThing, 'type' | 'material'>): [GameMaterialsKey, number] | null {
  const { key } = thingTypes_get(thing.type);
  const material = gameMaterials_of(thing);
  if (material) return [material, gameMaterials_CONFIG.levels[key]];
  return key === 'copper' ? ['copper', 1] : key === 'wood' ? ['carbon', 1] : null;
}

/** Puts these units in the world as raw rocks around a cell (boulders where there is a lot of a material). Nothing is lost. */
export function gameComposition_spill(state: GameState, units: GameComposition, cell: number, layer: number): void {
  const pieces: [number, string][] = [];
  const large = gameComposition_total(units) >= 8;
  units.forEach((amount, material) => {
    const { levels } = gameMaterials_CONFIG;
    let left = amount;
    if (large && gameMaterials_hasSize(gameMaterials_CONFIG.rocks[gameMaterials_LIST[material]], 'boulder')) for (; left >= levels.boulder; left -= levels.boulder) pieces.push([material, 'boulder']);
    for (; left > 0; left -= levels.rock) pieces.push([material, 'rock']);
  });
  if (pieces.length === 0) return;
  const free = hexGrid_ring(state.grid, cell, pieces.length > 7 ? 2 : pieces.length > 2 ? 1 : 0).filter((c) => !gameState_blocked(state, layer, c, 0));
  const cells = free.length > 0 ? free : [cell];
  pieces.forEach(([material, key], i) => gameState_spawn(state, thingTypes_id(key), cells[i % cells.length], { layer, material, facing: (i * 10) % 24 }));
}
