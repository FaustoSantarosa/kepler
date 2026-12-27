// @file What the history and the game do to an ecosystem from outside: a catastrophe takes a share of its life, a meteorite or an eruption leaves nobody around it and cools the rest, a gas gives the place another air, some of a society die or leave. The bodies stay where they fall; an air is not matter of its cycle.
import { ecoMatter_LIST, ecoMatter_NONE, ecoMatter_of, ecoMatter_score } from './ecoMatter';
import { ecoRules_CONFIG } from './ecoRules';
import type { EcoSpecies } from './ecoSpecies';
import type { EcoState } from './ecoState';
import { ecoState_add, ecoState_dice, ecoState_die, ecoState_remove } from './ecoState';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import type { WorldBodyGameAir } from './worldBodyGame';

/** ecoState_CAUSES: killed from outside. */
export const ecoActs_CAUSE = 8;

/** About `percent` of everyone dies, eggs and seeds too. */
export function ecoActs_kill(state: EcoState, percent: number): void {
  if (percent <= 0) return;
  const top = state.top;
  for (let slot = 0; slot < top; slot++) if (state.kind[slot] >= 0 && !ecoActs_spared(state.species[state.kind[slot]], percent) && (percent >= 100 || ecoState_dice(state, slot, 9, 100) < percent)) ecoState_die(state, slot, ecoActs_CAUSE);
}

/** Whoever empties a CB does not do it to missions, which have a history of their own; what leaves nothing alive leaves only robots. */
function ecoActs_spared(s: EcoSpecies, percent: number): boolean {
  return s.folk?.kind === 'robot' || (s.folk?.kind === 'human' && percent < 100);
}

/** Something falls from the sky or breaks out of the ground: nobody is left on that share of the surface (%), round where it hits (caves are spared); dust then cools what is left. */
export function ecoActs_strike(state: EcoState, percent: number): void {
  const { cells, grid } = state.place;
  const p = grid.positions;
  const hit = gameRandom_below(cells, state.seed, state.step, 1, gameRandom_PURPOSE.ecologyFolk);
  // The product of two directions is 1 where they meet and −1 at the other end: a cap of that share of a ball.
  const reach = ((p[hit * 3] >> 4) ** 2 + (p[hit * 3 + 1] >> 4) ** 2 + (p[hit * 3 + 2] >> 4) ** 2) * (100 - percent * 2);
  const top = state.top;
  for (let slot = 0; slot < top; slot++) {
    const c = state.node[slot];
    if (state.kind[slot] < 0 || c >= cells) continue;
    if (((p[c * 3] >> 4) * (p[hit * 3] >> 4) + (p[c * 3 + 1] >> 4) * (p[hit * 3 + 1] >> 4) + (p[c * 3 + 2] >> 4) * (p[hit * 3 + 2] >> 4)) * 100 >= reach) ecoState_die(state, slot, ecoActs_CAUSE);
  }
  state.place.chill = Math.max(state.place.chill, Math.trunc((percent * ecoRules_CONFIG.strike.chill) / 100));
}

/** The dust settles, a degree or a third of it each year. */
export function ecoActs_clear(state: EcoState): void {
  const { place } = state;
  if (place.chill > 0) place.chill -= Math.max(1, Math.trunc(place.chill / ecoRules_CONFIG.strike.years));
}

/** `count` of a species are lost: killed where they stand, or gone from here with all they are. */
export function ecoActs_cull(state: EcoState, species: number, count: number, away: boolean): void {
  const slots: number[] = [];
  for (let slot = 0; slot < state.top; slot++) if (state.kind[slot] === species) slots.push(slot);
  for (let i = 0; i < count && slots.length; i++) {
    const [slot] = slots.splice(gameRandom_below(slots.length, state.seed, state.step, 100 + i, gameRandom_PURPOSE.ecologyFolk), 1);
    if (away) ecoActs_take(state, slot);
    else ecoState_die(state, slot, ecoActs_CAUSE);
  }
}

/** Somebody looks after the weakest species there is, and it grows by a few. */
export function ecoActs_save(state: EcoState, count: number): void {
  let weakest = -1;
  for (const s of state.species) if (!s.folk && state.living[s.id] > 0 && (weakest < 0 || state.living[s.id] < state.living[weakest])) weakest = s.id;
  if (weakest < 0) return;
  let at = 0;
  while (state.kind[at] !== weakest || state.egg[at]) at++;
  for (let i = 0; i < count; i++) if (ecoState_add(state, weakest, state.node[at], false) >= 0) state.gone -= state.species[weakest].units;
}

/** The surface gets another air: it is the place's own from now on. What life had given off of it is no longer told apart. */
export function ecoActs_air(state: EcoState, air: WorldBodyGameAir): void {
  const zone = state.place.zones[0];
  const own = ecoMatter_of(air);
  if (zone.air.own === own && zone.air.lead === own) return;
  const next = ecoMatter_score(own, ecoRules_CONFIG.scores.air);
  // The gases of life stay, thinned out so that the new air rules.
  for (let i = 0; i < next.others.length; i++) {
    const kept = i === own ? 0 : Math.trunc(zone.air.others[i] / 4);
    next.others[i] = kept;
    next.sum += kept;
  }
  state.gone += zone.air.sum - next.sum;
  zone.air = next;
}

/** The surface's air now, as the game names it. */
export function ecoActs_airOf(state: EcoState): WorldBodyGameAir {
  const { lead } = state.place.zones[0].air;
  return lead === ecoMatter_NONE ? 'none' : (ecoMatter_LIST[lead] as WorldBodyGameAir);
}

/** One leaves the ecosystem for good, body and meal: killed or carried away by someone who is not in it. */
export function ecoActs_take(state: EcoState, slot: number): void {
  state.gone += state.species[state.kind[slot]].units + state.fed[slot] + state.gut[slot].length;
  ecoState_remove(state, slot, ecoActs_CAUSE);
}
