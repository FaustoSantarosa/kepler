// @file What a robot crafts next (LIFE.md §17, decision 0078): the parts it lacks, then better ones in place of its lowest, then second batteries and storages; each at the highest level its materials, battery and computing allow.
//
// A part costs one iron and, per level, a unit of its kind's material (gameComposition), and as many battery levels as
// its own level. Highest level = its computing (a player's J stands in for it). An upgrade first takes the old part
// apart, so its materials count too: with a grabber, any part that holds no other and is not its only battery, laser,
// storage or grabber. For another kind it only takes apart one it has twice. A computation system is never made nor
// taken apart: one of each of the nine materials adds a level to it, in place, whatever its computing (or one of level 1
// could never grow; Claude). A final part, new or better, is only made where the robot can still grow after; while one it lacks
// has no such joint, it makes one battery or storage more at a time to open some (decision 0098). There is always a next build (decision 0110).
// Asked by a player (J) it also makes a loose battery (1 iron, 1 lithium), which charges the ship (gameShipPower): first of
// all when the ship runs down with a broken reactor, else when it can make nothing it wants.
import type { GameComposition } from './gameComposition';
import { gameComposition_KIND, gameComposition_add, gameComposition_none, gameComposition_part } from './gameComposition';
import { gameMaterials_id } from './gameMaterials';
import type { GameRobotKitHas, GameRobotKitKind } from './gameRobotKit';
import { gameRobot_reserve } from './gameRobot';
import { gameRobotKit_group, gameRobotKit_growsWith, gameRobotKit_of, gameRobotKit_ordered, gameRobotKit_place, gameRobotKit_value } from './gameRobotKit';
import { gameRobotLoad_units } from './gameRobotLoad';
import { gameShipPower_wants } from './gameShipPower';
import type { GameState, GameStateThing } from './gameState';
import type { GameWeaponsKey } from './gameWeapons';

/** The highest level of each kind (storage: no limit; it stays under config_ROBOT_MADE_LEVELS). */
export const gameRobotRecipes_MAX: Record<GameRobotKitKind, number> = { battery: 6, wheels: 4, helix: 4, light: 1, magnetism: 1, radiation: 1, storage: 99, grabbing: 4, laser: 4, computation: 3 };
/** What it makes first when it has none. */
const FIRST: readonly GameRobotKitKind[] = ['battery', 'storage', 'grabbing', 'wheels', 'helix', 'magnetism', 'light', 'radiation'];
/** What others can hang on: one more of these opens joints. */
const GROWTH: readonly GameRobotKitKind[] = ['battery', 'storage'];
/** With this many parts it makes no more of them by itself; its next build is then a spare battery, for whoever asks (J). */
const BIGGEST = 20;
/** What it makes a second of, last. */
const STILL_FIRST: readonly GameRobotKitKind[] = ['wheels', ...FIRST.filter((kind) => kind !== 'wheels')];
const SECOND: readonly GameRobotKitKind[] = ['battery', 'storage'];
/** What a player can have it make when it can make nothing it wants: spares, so there is always something to craft (user 2026-12-25). A grabber takes only iron, which every CB of arrival has. */
const SPARE: readonly GameRobotKitKind[] = ['storage', 'wheels', 'grabbing'];
/** The loose battery: a thing on the ground, no part of a robot. */
const LOOSE: GameRobotRecipesWish = { kind: 'battery', place: 0, least: 1, loose: true };
/** Never taken apart when it is its only one. */
const NEEDED: readonly GameRobotKitKind[] = ['battery', 'laser', 'storage', 'grabbing'];

/** Something a robot would craft. */
export interface GameRobotRecipesWish {
  kind: GameRobotKitKind;
  /** The part it takes apart first; for a computation system, the one it adds a level to. */
  from?: GameRobotKitHas;
  /** Where it goes on its body (a fitted part's thing.goal); 0: it has no joint for it. */
  place: number;
  /** The least level worth making. */
  least: number;
  /** A loose battery for the ship, not a part; or this weapon (lifeRobotsDome). */
  loose?: true;
  weapon?: GameWeaponsKey;
}

/** A wish it can make now. */
export interface GameRobotRecipesPlan extends GameRobotRecipesWish {
  level: number;
}

/** What it would craft, best first, whether or not it has the materials. */
export function gameRobotRecipes_wishes(state: GameState, robot: GameStateThing): GameRobotRecipesWish[] {
  const parts = gameRobotKit_ordered(state, robot);
  const gameRobotRecipes_count = (kind: GameRobotKitKind) => parts.filter((part) => part.kind === kind).length;
  const usable = gameRobotRecipes_count('grabbing') === 0 ? [] : parts.filter((part) => part.bare && part.kind !== 'computation' && !(NEEDED.includes(part.kind) && gameRobotRecipes_count(part.kind) === 1)).reverse();
  const still = !gameRobotKit_of(state, robot).moves; // one that cannot walk: wheels before all
  const lacking = (still ? STILL_FIRST : FIRST).filter((kind) => gameRobotRecipes_count(kind) === 0 && (kind !== 'helix' || state.planet.air !== 'none'));
  const twice = usable.find((part) => gameRobotRecipes_count(part.kind) > 1);
  const wishes = lacking.map((kind) => gameRobotRecipes_new(state, robot, kind));
  // Of a kind it has twice: taken apart for one it lacks, where that one has a joint anyway.
  if (twice) wishes.push(...lacking.map((kind) => ({ ...gameRobotRecipes_new(state, robot, kind), from: twice })).filter((wish) => wish.place > 0));
  // One it lacks has no joint it may take: one battery or storage more, however many it has, to open some (user 2026-12-26).
  if (wishes.some((wish) => !GROWTH.includes(wish.kind) && wish.place <= 0)) wishes.push(...GROWTH.map((kind) => gameRobotRecipes_new(state, robot, kind)));
  const better = [...usable, ...parts.filter((part) => part.kind === 'computation')].filter((part) => part.level < gameRobotRecipes_MAX[part.kind]);
  wishes.push(...better.sort((a, b) => a.level - b.level).map((from) => ({ kind: from.kind, from, place: gameRobotRecipes_placeOf(from), least: from.level + 1 })));
  wishes.push(...SECOND.filter((kind) => gameRobotRecipes_count(kind) === 1).map((kind) => gameRobotRecipes_new(state, robot, kind)));
  // It has the best of everything: it goes on growing by batteries and storages, up to a size (user 2026-12-27).
  if (wishes.length === 0 && parts.length < BIGGEST) wishes.push(...GROWTH.map((kind) => gameRobotRecipes_new(state, robot, kind)));
  return wishes;
}

/** A part more, from nothing. */
function gameRobotRecipes_new(state: GameState, robot: GameStateThing, kind: GameRobotKitKind): GameRobotRecipesWish {
  return { kind, place: gameRobotKit_place(state, robot, gameRobotKit_group(robot), gameRobotKit_value(kind, 1)), least: 1 };
}

/** Where one in this part's place goes. */
function gameRobotRecipes_placeOf(part: GameRobotKitHas): number {
  return part.thing ? part.thing.goal : part.ref + 1;
}

/** The first wish it can make now. `helped`: by a player, who stands in for its computing; then also on the ground, when its body has no joint for it. */
export function gameRobotRecipes_plan(state: GameState, robot: GameStateThing, helped: boolean): GameRobotRecipesPlan | null {
  const kit = gameRobotKit_of(state, robot);
  const charge = robot.charge - gameRobot_reserve(state, robot);
  if (kit.laser === 0 || charge <= 0) return null;
  const load = gameRobotLoad_units(state, robot);
  const limit = helped ? charge : Math.min(charge, kit.computing);
  let ground: GameRobotRecipesPlan | null = null;
  if (helped && gameShipPower_wants(state, robot.body) && gameRobotRecipes_afford(LOOSE, load) > 0) return { ...LOOSE, level: 1 };
  const spares = helped ? [LOOSE, ...SPARE.map((kind) => gameRobotRecipes_new(state, robot, kind))] : [];
  for (const wish of [...gameRobotRecipes_wishes(state, robot), ...spares]) {
    if (ground && spares.includes(wish)) break; // something it wants, though only on the ground
    if (wish.place <= 0 && (!helped || ground)) continue;
    let level = Math.min(wish.loose ? 1 : gameRobotRecipes_MAX[wish.kind], wish.kind === 'computation' ? charge : limit, gameRobotRecipes_afford(wish, load));
    // Bigger parts may cover its last free joint: only as high as leaves it room to grow.
    while (wish.from && level >= wish.least && !gameRobotKit_growsWith(state, robot, wish.from, wish.kind, level, wish.place)) level--;
    if (level < wish.least) continue;
    if (wish.place > 0) return { ...wish, level };
    ground = { ...wish, level };
  }
  return ground;
}

/** The part it plans to make next: one it can make now; else the first it wants that its body, battery and computing allow; else one it needs help or more parts for; as big as it gets, a spare battery. Null: its parts are not known. */
export function gameRobotRecipes_next(state: GameState, robot: GameStateThing): GameRobotRecipesPlan | null {
  const kit = gameRobotKit_of(state, robot);
  if (kit.computing === 0) return null;
  const now = gameRobotRecipes_plan(state, robot, false);
  if (now) return now;
  const wishes = gameRobotRecipes_wishes(state, robot);
  const wish = wishes.find((w) => gameRobotRecipes_allowed(w, kit.battery, kit.computing)) ?? wishes.find((w) => w.place > 0) ?? wishes[0] ?? { kind: 'battery' as const, place: 0, least: 1 };
  return { ...wish, level: wish.least };
}

/** Whether its body has a joint for it, and its full battery and its computing are enough. */
function gameRobotRecipes_allowed(wish: GameRobotRecipesWish, battery: number, computing: number): boolean {
  return wish.place > 0 && wish.least <= battery && (wish.kind === 'computation' || wish.least <= computing);
}

/** The highest level these units make, with the part it takes apart. */
function gameRobotRecipes_afford({ kind, from }: GameRobotRecipesWish, load: GameComposition): number {
  if (kind === 'computation') return from && load.every((n) => n >= 1) ? from.level + 1 : 0;
  const units = from ? gameComposition_add(load, gameComposition_part(from)) : load;
  const iron = units[gameMaterials_id('iron')];
  return iron < 1 ? 0 : kind === 'grabbing' ? iron - 1 : units[gameMaterials_id(gameComposition_KIND[kind])];
}

/** What a plan uses up of its load, once the old part is in it. */
export function gameRobotRecipes_cost(kind: GameRobotKitKind, level: number): GameComposition {
  return gameComposition_part({ kind, level: kind === 'computation' ? 1 : level });
}

/** Units of each material still missing for the least level of a wish; none when its battery, computing or body rule it out. */
export function gameRobotRecipes_missing(wish: GameRobotRecipesWish, load: GameComposition, battery: number, computing: number): GameComposition {
  if (!gameRobotRecipes_allowed(wish, battery, computing)) return gameComposition_none();
  const units = wish.from && wish.kind !== 'computation' ? gameComposition_add(load, gameComposition_part(wish.from)) : load;
  return gameRobotRecipes_cost(wish.kind, wish.least).map((n, i) => Math.max(0, n - units[i]));
}
