// @file Astronauts and robots as prey of an ecosystem's hunters (ECOLOGY.md §7.1): the rules are the simulation's. It hunts who it can digest (something of its diet in it, not too many units), when hungry and done with its last meal, unless it fears them more than it starves or likes them; it catches as it does any prey, better with its pack beside it.
import { ecoDeed_DONE, ecoDeed_allowed } from './ecoDeed';
import { ecoRules_CONFIG } from './ecoRules';
import type { EcoSpecies } from './ecoSpecies';
import { gameComposition_of, gameComposition_total } from './gameComposition';
import { gameEvents_KIND } from './gameEvents';
import type { GameNatureWeb } from './gameNature';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import type { GameState, GameStateThing } from './gameState';
import { gameState_at, gameState_event } from './gameState';
import { hexGrid_ring } from './hexGrid';
import type { LifeMindOption } from './lifeMind';
import { lifeMind_ACTION, lifeMind_TUNING, lifeMind_nearest } from './lifeMind';
import { lifeOpinion_felt, lifeOpinion_get, lifeOpinion_group } from './lifeOpinion';

/** Its slot in the ecosystem, -1 = none. */
export function gameNatureHunt_slot(state: GameState, thing: GameStateThing): { web: GameNatureWeb; slot: number; s: EcoSpecies } | null {
  const web = state.nature?.live.get(state.planet.bodyIndex);
  const slot = web ? web.things.indexOf(thing.id) : -1;
  return web && slot >= 0 && web.eco.kind[slot] >= 0 ? { web, slot, s: web.eco.species[web.eco.kind[slot]] } : null;
}

/** Going for the nearest outsider it could eat now, or null. */
export function gameNatureHunt_option(state: GameState, thing: GameStateThing, outsiders: readonly GameStateThing[]): LifeMindOption | null {
  const { animal, mind } = ecoRules_CONFIG;
  // Cheap first: most are not hungry, or have nobody near.
  if (100 - thing.hunger >= animal.hungry || outsiders.length === 0) return null;
  const near = lifeMind_nearest(state, thing, outsiders, lifeMind_TUNING.senseRings, () => true);
  const found = near && gameNatureHunt_slot(state, thing);
  if (!found) return null;
  const { web: { eco }, slot, s } = found;
  if (s.rooted || !ecoDeed_allowed('hunt', s.level) || !ecoDeed_allowed('outsiders', s.level) || eco.step < eco.digests[slot]) return null;
  const share = Math.trunc((eco.energy[slot] * 100) / s.stomach);
  if (share >= animal.hungry) return null;
  const prey = lifeMind_nearest(state, thing, outsiders, lifeMind_TUNING.senseRings, (other) => {
    const group = lifeOpinion_group(other);
    if (group < 0 || lifeOpinion_felt(state, thing, group) >= lifeMind_TUNING.followAbove) return false;
    if (lifeOpinion_get(state, thing, group) <= mind.fear && share >= mind.dare) return false;
    const units = gameComposition_of(state, other);
    return gameComposition_total(units) <= s.digest && units.some((n, i) => n > 0 && s.diet[i] === 1);
  });
  return prey ? { action: prey.hops <= 1 ? lifeMind_ACTION.attack : lifeMind_ACTION.chase, score: mind.eat + ((100 - share) >> 1), to: prey.thing } : null;
}

/** Beside its prey: whether it catches it this time. A bite is a meal: it digests, and is less hungry. */
export function gameNatureHunt_strike(state: GameState, thing: GameStateThing, prey: GameStateThing): boolean {
  const found = gameNatureHunt_slot(state, thing);
  if (!found) return false;
  const { web: { eco }, slot, s } = found;
  const { animal, pack } = ecoRules_CONFIG;
  let helpers = 0;
  if (thing.pack) for (const cell of hexGrid_ring(state.grid, prey.cell, 1)) for (const id of gameState_at(state, prey.layer, cell)) if (id !== thing.id && state.things.get(id)?.pack === thing.pack) helpers++;
  const chance = Math.max(1, Math.min(95, animal.catch + helpers * pack.help));
  const caught = gameRandom_below(100, state.header.seed, state.header.tick, thing.id + 13, gameRandom_PURPOSE.behavior) < chance;
  gameState_event(state, gameEvents_KIND.deed, thing.id, caught ? ecoDeed_DONE.ate : ecoDeed_DONE.missed);
  if (!caught) return false;
  eco.energy[slot] = Math.min(s.stomach, eco.energy[slot] + animal.perUnit);
  eco.digests[slot] = eco.step + Math.trunc(animal.digestion / s.step);
  return true;
}
