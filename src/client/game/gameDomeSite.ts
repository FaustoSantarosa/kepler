// @file The crew's dome being built (user 2026-12-27, decision 0126): once the ship is whole the robot lays its foundations near it, and it takes in materials, some of each of the nine, until it stands.
//
// A `base` of group 0 with value = 1 and less than half its health: closed (gameDome_open). What it has been given is held in it as a
// dome's stock is (gameDome_store). No CB has all nine, so building it means travelling. It is laid once in a game;
// destroyed, its materials fall and the robot may lay another.
import type { GameComposition } from './gameComposition';
import { gameComposition_from, gameComposition_none, gameComposition_raw, gameComposition_total } from './gameComposition';
import { gameColonySite_clear, gameColonySite_clearSite } from './gameColonySite';
import { gameEvents_KIND } from './gameEvents';
import { gameMaterials_LIST, gameMaterials_id } from './gameMaterials';
import { gameRobotLoad_use } from './gameRobotLoad';
import { gameRules_removeThing } from './gameRules';
import type { GameState, GameStateThing } from './gameState';
import { gameState_SLOT, gameState_event, gameState_heldBy, gameState_spawn } from './gameState';
import { gameRobotSay_PHRASE } from './gameRobotSay';
import { hexGrid_distance2, hexGrid_ring } from './hexGrid';
import { thingTypes_get, thingTypes_id } from './thingTypes';

/** Units of each material the crew's dome takes. */
export const gameDomeSite_RECIPE = { iron: 4, silicon: 4, carbon: 3, copper: 2, sulfur: 2, sodium: 2, nickel: 1, lithium: 1, uranium: 1 } as const;
/** Units of iron that lay its foundations (they count). */
export const gameDomeSite_FIRST = 1;
/** Rings from the ship where it may stand, and how far it may in rough country. */
const RINGS = [6, 14] as const;
const WIDEST = 30;
/** thing.value while it is being built, and its health meanwhile: under half. */
const BUILDING = 1;
const HEALTH = 7;
const LEAST_SEEN = 0.15;

export function gameDomeSite_is(thing: GameStateThing): boolean {
  return thing.species === 0 && thing.value === BUILDING && thingTypes_get(thing.type).key === 'base';
}

/** The crew's dome, being built or built, wherever it is. */
export function gameDomeSite_find(state: GameState): GameStateThing | undefined {
  const type = thingTypes_id('base');
  for (const thing of state.things.values()) if (thing.type === type && thing.species === 0) return thing;
  return undefined;
}

export function gameDomeSite_has(state: GameState, site: GameStateThing): GameComposition {
  const units = gameComposition_none();
  for (const held of gameState_heldBy(state, site.id)) {
    const raw = held.slot === gameState_SLOT.storage ? gameComposition_raw(held) : null;
    if (raw) units[gameMaterials_id(raw[0])] += held.value;
  }
  return units;
}

/** Units it still lacks. */
export function gameDomeSite_missing(state: GameState, site: GameStateThing): GameComposition {
  const has = gameDomeSite_has(state, site);
  return gameComposition_from(gameDomeSite_RECIPE).map((n, i) => Math.max(0, n - has[i]));
}

/** How much of it stands, 0–100. */
export function gameDomeSite_percent(state: GameState, site: GameStateThing): number {
  const all = gameComposition_total(gameComposition_from(gameDomeSite_RECIPE));
  return Math.floor(((all - gameComposition_total(gameDomeSite_missing(state, site))) * 100) / all);
}

/** How tall it is drawn, of its whole height: its foundations are seen from the first. */
export function gameDomeSite_rise(state: GameState, thing: GameStateThing): number {
  return gameDomeSite_is(thing) ? LEAST_SEEN + ((1 - LEAST_SEEN) * gameDomeSite_percent(state, thing)) / 100 : 1;
}

/** Where the robot would lay it: clear, dry and flat ground round the ship, the nearest to the robot; -1 = none. */
export function gameDomeSite_cell(state: GameState, ship: GameStateThing, robot: GameStateThing): number {
  const inner = 1 + 3 * (RINGS[0] - 1) * RINGS[0]; // cells within the rings closer than the first
  const near = hexGrid_ring(state.grid, ship.cell, RINGS[1]);
  const under = new Set(hexGrid_ring(state.grid, robot.cell, 2)); // not where it stands
  const byRobot = near.slice(inner).filter((cell) => !under.has(cell)).map((cell) => ({ cell, far: hexGrid_distance2(state.grid, cell, robot.cell) })).sort((a, b) => a.far - b.far || a.cell - b.cell);
  const best = byRobot.find(({ cell }) => gameColonySite_clear(state, cell, true));
  if (best) return best.cell;
  return hexGrid_ring(state.grid, ship.cell, WIDEST).slice(near.length).find((cell) => gameColonySite_clear(state, cell, true)) ?? gameDomeSite_slope(state, byRobot.map(({ cell }) => cell));
}

/** Among mountains: the least steep dry ground there is. */
function gameDomeSite_slope(state: GameState, cells: readonly number[]): number {
  let best = -1;
  let least = Infinity;
  for (const cell of cells) {
    const heights = hexGrid_ring(state.grid, cell, 2).map((c) => state.ground[c]);
    const steep = Math.max(...heights) - Math.min(...heights);
    if (steep < least && gameColonySite_clear(state, cell, true, Infinity)) [best, least] = [cell, steep];
  }
  return best >= 0 ? best : gameDomeSite_bank(state, cells);
}

/** In a lake with no shore near: its shallowest place. */
function gameDomeSite_bank(state: GameState, cells: readonly number[]): number {
  let best = -1;
  for (const cell of cells) if ((best < 0 || state.ground[cell] > state.ground[best]) && gameColonySite_clear(state, cell, true, Infinity, true)) best = cell;
  return best;
}

/** Lays the foundations, paid from the robot's load. */
export function gameDomeSite_lay(state: GameState, robot: GameStateThing, cell: number): GameStateThing {
  gameColonySite_clearSite(state, cell);
  const site = gameState_spawn(state, thingTypes_id('base'), cell, { species: 0, value: BUILDING, prevOwner: robot.id });
  site.health = HEALTH;
  gameDomeSite_bring(state, robot, site, gameDomeSite_units('iron', gameDomeSite_FIRST));
  return site;
}

function gameDomeSite_units(key: (typeof gameMaterials_LIST)[number], n: number): GameComposition {
  const units = gameComposition_none();
  units[gameMaterials_id(key)] = n;
  return units;
}

/** A robot puts these units of its load in. */
export function gameDomeSite_bring(state: GameState, robot: GameStateThing, site: GameStateThing, units: GameComposition): void {
  gameRobotLoad_use(state, robot, units);
  units.forEach((n, material) => gameDomeSite_put(state, site, material, n, robot.id));
  gameDomeSite_finish(state, site);
}

/** Whether what somebody holds is a raw material it lacks. */
export function gameDomeSite_takes(state: GameState, site: GameStateThing, held: GameStateThing): boolean {
  const raw = gameDomeSite_is(site) ? gameComposition_raw(held) : null;
  return !!raw && gameDomeSite_missing(state, site)[gameMaterials_id(raw[0])] > 0;
}

/** Somebody of the crew puts what they hold in. */
export function gameDomeSite_give(state: GameState, by: GameStateThing, site: GameStateThing, held: GameStateThing): void {
  const raw = gameComposition_raw(held);
  if (!raw || !gameDomeSite_takes(state, site, held)) return;
  gameRules_removeThing(state, held.id);
  gameDomeSite_put(state, site, gameMaterials_id(raw[0]), raw[1], by.id);
  gameDomeSite_finish(state, site);
}

function gameDomeSite_put(state: GameState, site: GameStateThing, material: number, units: number, by: number): void {
  if (units <= 0) return;
  const same = gameState_heldBy(state, site.id).find((t) => t.slot === gameState_SLOT.storage && t.material === material && gameComposition_raw(t));
  if (same) same.value += units;
  else gameState_spawn(state, thingTypes_id('rock'), site.cell, { material, value: units, holder: site.id, slot: gameState_SLOT.storage, layer: site.layer, body: site.body });
  gameState_event(state, gameEvents_KIND.stock, by, site.id, material);
}

/** It has all it takes: it stands, whole and open. */
function gameDomeSite_finish(state: GameState, site: GameStateThing): void {
  if (gameComposition_total(gameDomeSite_missing(state, site)) > 0) return;
  for (const held of gameState_heldBy(state, site.id)) gameRules_removeThing(state, held.id);
  site.value = 0;
  site.health = thingTypes_get(site.type).maxHealth;
  gameState_event(state, gameEvents_KIND.dome, site.id);
  const robot = [...state.things.values()].find((t) => thingTypes_get(t.type).key === 'robot' && t.health > 0); // wherever it is: the comm bar carries it
  if (robot) gameState_event(state, gameEvents_KIND.say, robot.id, gameRobotSay_PHRASE.stands);
}
