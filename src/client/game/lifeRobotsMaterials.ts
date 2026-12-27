// @file Which raw materials a robot goes for: what its next build lacks (gameRobotNext: its ship's repair first), then the other parts it could make, among the rocks lying where it reaches, sees or senses them; and the nearest iron when it has nothing better to do.
//
// It only takes raw pieces (rocks, copper, wood), never the crew's things. It leaves alone what would clog its storages, where
// nothing comes back out: no material over half its room (the user's rule for iron, for all; Claude), and always room
// for one iron while it has none. A rock too big to load it cuts with its laser first (one battery level).
import type { GameComposition } from './gameComposition';
import { gameComposition_raw, gameComposition_total } from './gameComposition';
import { gameCave_LAYER } from './gameCave';
import { gameMaterials_id } from './gameMaterials';
import type { GameRobotKitSum } from './gameRobotKit';
import { gameRobotLoad_pick, gameRobotLoad_room, gameRobotLoad_units } from './gameRobotLoad';
import { gameRobotNext_of } from './gameRobotNext';
import { gameRobotRecipes_missing, gameRobotRecipes_wishes } from './gameRobotRecipes';
import type { GameState, GameStateThing } from './gameState';
import { lifeMind_hops } from './lifeMind';
import { lifeRobotsDome_needs } from './lifeRobotsDome';
import { thingTypes_get } from './thingTypes';

/** A raw piece lying on the entered CB. */
export interface LifeRobotsMaterialsPiece {
  thing: GameStateThing;
  material: number;
  units: number;
  /** Too big to load. */
  big: boolean;
}

export function lifeRobotsMaterials_lying(state: GameState): LifeRobotsMaterialsPiece[] {
  return [...state.things.values()].flatMap((thing) => {
    if (thing.holder !== 0 || thing.body !== state.here || thing.health <= 0 || thing.flight > 0) return [];
    const raw = gameComposition_raw(thing);
    return raw ? [{ thing, material: gameMaterials_id(raw[0]), units: raw[1], big: thingTypes_get(thing.type).size === 'large' }] : [];
  });
}

/** Cells a level 1 grabber or laser reaches, and one more per level. */
const lifeRobotsMaterials_range = (level: number): number => (level > 0 ? level + 1 : 0);

/** Whether its grabbers reach a thing: also down into a cave, through the rock, never up. */
export function lifeRobotsMaterials_inReach(state: GameState, robot: GameStateThing, kit: GameRobotKitSum, thing: GameStateThing, level = kit.grabbing): boolean {
  return level > 0 && (thing.layer === robot.layer || (robot.layer !== gameCave_LAYER && thing.layer === gameCave_LAYER)) && lifeMind_hops(state, robot.cell, thing.cell) <= lifeRobotsMaterials_range(level);
}

/** Whether it takes so many units of a material in now. */
export function lifeRobotsMaterials_accepts(state: GameState, robot: GameStateThing, material: number, units: number): boolean {
  if (gameRobotLoad_pick(state, robot, units) < 0) return false;
  const load = gameRobotLoad_units(state, robot);
  const room = gameRobotLoad_room(state, robot);
  const iron = gameMaterials_id('iron');
  if (load[material] + units > Math.max(1, Math.floor(room / 2))) return false;
  return material === iron || load[iron] > 0 || gameComposition_total(load) + units < room;
}

/** Units it lacks: for its next build, then for each part it would make, best first. */
export function lifeRobotsMaterials_needs(state: GameState, robot: GameStateThing, kit: GameRobotKitSum): GameComposition[] {
  const load = gameRobotLoad_units(state, robot);
  const next = gameRobotNext_of(state, robot);
  const parts = kit.laser > 0 ? gameRobotRecipes_wishes(state, robot).map((wish) => gameRobotRecipes_missing(wish, load, kit.battery, kit.computing)) : [];
  return [...(next ? [next.missing] : []), ...parts, lifeRobotsDome_needs(state, robot)].filter((units) => gameComposition_total(units) > 0);
}

/** The nearest piece among `pieces` for the first need one of them meets: it can load it, or cut it. */
export function lifeRobotsMaterials_best(state: GameState, robot: GameStateThing, kit: GameRobotKitSum, needs: readonly GameComposition[], pieces: readonly LifeRobotsMaterialsPiece[]): LifeRobotsMaterialsPiece | undefined {
  const accepted = new Map<number, boolean>();
  const usable = pieces.filter(({ material, units, big }) => {
    if (big && kit.laser === 0) return false;
    const key = material * 8 + (big ? 1 : units);
    if (!accepted.has(key)) accepted.set(key, lifeRobotsMaterials_accepts(state, robot, material, big ? 1 : units));
    return accepted.get(key);
  });
  for (const need of needs) {
    const found = usable.filter(({ material }) => need[material] > 0);
    if (found.length > 0) return lifeRobotsMaterials_nearest(state, robot, found);
  }
  return undefined;
}

/** The nearest one; what needs no cutting first at the same distance. */
export function lifeRobotsMaterials_nearest(state: GameState, robot: GameStateThing, pieces: readonly LifeRobotsMaterialsPiece[]): LifeRobotsMaterialsPiece | undefined {
  let best: LifeRobotsMaterialsPiece | undefined;
  let bestRank = Infinity;
  for (const piece of pieces) {
    if (piece.thing.holder !== 0 || piece.thing.health <= 0) continue; // taken this tick
    const rank = lifeMind_hops(state, robot.cell, piece.thing.cell) * 2 + (piece.big ? 1 : 0);
    if (rank < bestRank) [best, bestRank] = [piece, rank];
  }
  return best;
}
