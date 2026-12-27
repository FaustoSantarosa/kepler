// @file The parametric body (LIFE.md §18) of any species of the run: an ecosystem's from its ecology (lifeNature), any other (a people from outside, a flight without a past) rolled from its look's seed until it fits its level and its way of life.
import type { LifeBiotaPlan } from './lifeBiotaPlan';
import { lifeBiotaPlan_make } from './lifeBiotaPlan';
import { lifeBiotaRoll_genome } from './lifeBiotaRoll';
import { lifeNature_plan } from './lifeNature';
import type { LifeSpeciesDef } from './lifeSpecies';
import { lifeSpecies_moves } from './lifeSpecies';
import type { WorldSystem } from './worldSystem';

/** Bodies tried; the first that moves as it must is taken, else the last. */
const TRIES = 60;
const MOVES = { tied: 'rooted', walker: 'terrestrial', flyer: 'free', swimmer: 'free' } as const;

/** By how it lives, level and seed: the same body object every time (the renderer keeps its shape by it). */
const rolled = new Map<string, LifeBiotaPlan>();
const MOST = 200;

export function lifeBody_plan(system: WorldSystem, species: LifeSpeciesDef): LifeBiotaPlan {
  return lifeNature_plan(system, species) ?? lifeBody_roll(species);
}

function lifeBody_roll(species: LifeSpeciesDef): LifeBiotaPlan {
  const moves = MOVES[lifeSpecies_moves(species)];
  const level = Math.max(1, Math.min(3, species.intelligence));
  const key = `${moves}|${level}|${species.look.seed}`;
  let plan = rolled.get(key);
  if (plan) return plan;
  for (let k = 0; k < TRIES; k++) {
    plan = lifeBiotaPlan_make(lifeBiotaRoll_genome(species.look.seed + k * 1_000_003, level));
    if (plan.locomotion === moves && plan.intelligence === level) break;
  }
  if (rolled.size >= MOST) rolled.clear();
  rolled.set(key, plan!);
  return plan!;
}
