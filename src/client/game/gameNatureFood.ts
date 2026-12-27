// @file Food that people put down for animals (decision 0118): one that eats what it is made of goes for it, eats it and thinks better of whoever left it.
//
// Food for an animal is what its species digests (EcoSpecies.diet): fruit, berries and roots are carbon, and only few eat that;
// for the others it is a raw piece of their material (a rock, copper, wood). Only what an astronaut dropped or threw counts, not
// what was lying about, nor gear or eggs. At home it takes it
// hungry or not, but digests one meal before the next, and the meal goes into its ecosystem, where what it cannot use comes out
// later (ecoGut); away from home it only stills its hunger. One afraid of someone nearby waits until they step back.
import { ecoDeed_ACTS, ecoDeed_DONE } from './ecoDeed';
import { ecoHunt_swallow } from './ecoHunt';
import { ecoRules_CONFIG } from './ecoRules';
import type { EcoSpecies } from './ecoSpecies';
import { gameCave_LAYER } from './gameCave';
import type { GameComposition } from './gameComposition';
import { gameComposition_of, gameComposition_raw, gameComposition_total } from './gameComposition';
import { gameEvents_KIND } from './gameEvents';
import { gameNatureHunt_slot } from './gameNatureHunt';
import { gameRules_removeThing } from './gameRules';
import type { GameState, GameStateThing } from './gameState';
import { gameState_event } from './gameState';
import type { LifeMindOption } from './lifeMind';
import { lifeMind_ACTION, lifeMind_TUNING, lifeMind_hops, lifeMind_nearest } from './lifeMind';
import { lifeNature_of } from './lifeNature';
import { lifeRelations_shared } from './lifeRelations';
import type { LifeSpeciesDef } from './lifeSpecies';
import { lifeWalk_faceToward } from './lifeWalk';
import { thingTypes_get } from './thingTypes';

/** Hunger a meal stills away from home, as any loose food does (lifeBrain). */
const STILLS = 40;
/** Away from home it goes for food from this hunger on. */
const HUNGRY = 30;
/** What it does not leave for a meal. */
const URGENT = new Set(['flee', 'stand', 'swim', 'ashore'].map((name) => (ecoDeed_ACTS as readonly string[]).indexOf(name)));

/** What astronauts put down on the entered planet that something may eat. */
export function gameNatureFood_dropped(state: GameState): GameStateThing[] {
  const list: GameStateThing[] = [];
  for (const thing of state.things.values()) {
    if (thing.prevOwner === 0 || thing.holder !== 0 || thing.body !== state.here || thing.health <= 0 || thing.flight > 0) continue;
    const { key, feeding } = thingTypes_get(thing.type);
    if (key === 'egg' || (feeding <= 0 && !gameComposition_raw(thing))) continue;
    const from = state.things.get(thing.prevOwner);
    if (from && thingTypes_get(from.type).key === 'astronaut') list.push(thing);
  }
  return list;
}

/** Whether a species can live on something made of this. */
export function gameNatureFood_suits(s: EcoSpecies, units: GameComposition): boolean {
  return gameComposition_total(units) <= s.digest && units.some((n, i) => n > 0 && s.diet[i] === 1);
}

/** Going for the nearest food put down that it sees and can eat, or null. `kept`: by the ecosystem of this planet. */
export function gameNatureFood_option(state: GameState, thing: GameStateThing, species: LifeSpeciesDef, dropped: readonly GameStateThing[], kept: boolean): LifeMindOption | null {
  // Peoples have their own ways with gifts.
  if (dropped.length === 0 || species.nature === undefined || species.tied || species.intelligence >= 3) return null;
  const { mind } = ecoRules_CONFIG;
  const s = lifeNature_of(state.system, species.home)[species.nature];
  if (!s) return null;
  const near = lifeMind_nearest(state, thing, dropped, lifeMind_TUNING.senseRings, (food) => gameNatureFood_suits(s, gameComposition_of(state, food)));
  if (!near) return null;
  let share = 100 - thing.hunger;
  if (kept) {
    const found = gameNatureHunt_slot(state, thing);
    if (!found) return null;
    const { web: { eco }, slot } = found;
    share = Math.trunc((eco.energy[slot] * 100) / found.s.stomach);
    if (eco.step < eco.digests[slot] || URGENT.has(eco.act[slot])) return null;
    // In the water, on another shore, in another cave: it would stand before it and starve.
    const node = near.thing.layer === gameCave_LAYER ? near.thing.cell + eco.place.cells : near.thing.cell;
    if (eco.place.part[node] !== eco.place.part[eco.node[slot]]) return null;
  } else if (thing.hunger < HUNGRY) return null;
  return { action: near.hops <= 1 ? lifeMind_ACTION.eat : lifeMind_ACTION.forage, score: mind.eat + ((100 - share) >> 1), to: near.thing };
}

/** Beside it: eats it whole. */
export function gameNatureFood_eat(state: GameState, thing: GameStateThing, food: GameStateThing, kept: boolean): void {
  if (!state.things.has(food.id) || lifeMind_hops(state, thing.cell, food.cell) > 1) return;
  thing.target = food.id;
  thing.facing = lifeWalk_faceToward(state, thing, food.cell);
  const found = kept ? gameNatureHunt_slot(state, thing) : null;
  if (found) {
    const { web, slot, s } = found;
    const { eco } = web;
    gameComposition_of(state, food).forEach((amount, material) => {
      for (let i = 0; i < amount; i++) ecoHunt_swallow(eco, slot, s, material);
      eco.gone -= amount; // it comes from outside the ecosystem
    });
    web.busy[slot] = eco.step + 1; // finishes its meal
  } else thing.hunger = Math.max(0, thing.hunger - STILLS);
  gameState_event(state, gameEvents_KIND.deed, thing.id, ecoDeed_DONE.ate);
  lifeRelations_shared(state, thing, food.prevOwner);
  gameRules_removeThing(state, food.id);
}
