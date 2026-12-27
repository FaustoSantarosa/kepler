// @file What the loose things around a player are made of, for the bubbles over them (decision 0124): at most MOST of them, within REACH cells; first those the keys act on, then the nearest.
import { gameComposition_of, gameComposition_total } from './gameComposition';
import type { GameState, GameStatePlayer, GameStateThing } from './gameState';
import { gameState_at } from './gameState';
import { gameTales_isObject } from './gameTales';
import { hexGrid_ring } from './hexGrid';
import { thingTypes_get, thingTypes_isGenerated } from './thingTypes';

export interface GameViewMatter {
  id: number;
  /** Units of each material, by its place in gameMaterials_LIST. */
  units: number[];
}

const REACH = 2;
const MOST = 3;
/** Fixed types that live, or are nobody's to take. */
const NOT_LOOSE: ReadonlySet<string> = new Set(['none', 'astronaut', 'tree', 'grass', 'robot', 'otherRobot', 'oxygenBubble', 'dust', 'spark']);

/** `marked`: the things J and K would act on (gameViewKeys_marked). None while the player talks, or is inside something. */
export function gameViewMatter_near(state: GameState, player: GameStatePlayer, marked: readonly number[]): GameViewMatter[] {
  const astro = state.things.get(player.thingId);
  const suit = state.suits.get(player.thingId);
  if (!astro || !suit || astro.health <= 0 || astro.holder !== 0 || suit.talkWith || suit.passage) return [];
  const near = hexGrid_ring(state.grid, astro.cell, REACH).flatMap((cell) => gameState_at(state, astro.layer, cell)).flatMap((id) => state.things.get(id) ?? []);
  const loose = near.filter((thing) => gameViewMatter_isLoose(state, thing));
  return [...loose.filter((t) => marked.includes(t.id)), ...loose.filter((t) => !marked.includes(t.id))]
    .map((thing) => ({ id: thing.id, units: gameComposition_of(state, thing) }))
    .filter(({ units }) => gameComposition_total(units) > 0)
    .slice(0, MOST);
}

/** Anything that lies there: rocks of any size, food, tools, parts, books; not life, robots, ships, domes, nor what is part of the ground. */
function gameViewMatter_isLoose(state: GameState, thing: GameStateThing): boolean {
  const { key, footprint } = thingTypes_get(thing.type);
  if (thing.health <= 0 || thing.holder !== 0 || footprint > 0 || thingTypes_isGenerated(thing.type) || NOT_LOOSE.has(key)) return false;
  return key !== 'record' || gameTales_isObject(state, thing);
}
