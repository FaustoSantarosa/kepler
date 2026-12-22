// @file What changes a living thing's opinion of others: being hurt by them, being helped (food shared), seeing an egg taken.
//
// Species parameters scale it: anger for harm, empathy for help. From level 1 up; what happens to a pack member counts
// for the whole pack (lifeOpinion).
import type { GameState, GameStateThing } from './gameState';
import { gameState_at } from './gameState';
import { gameCrew_is } from './gameCrew';
import { hexGrid_ring } from './hexGrid';
import { lifeOpinion_change, lifeOpinion_group } from './lifeOpinion';
import type { LifeSpeciesDef } from './lifeSpecies';
import { thingTypes_get } from './thingTypes';

const TUNING = {
  /** Another human hurt: this much. */
  humanHurt: -2,
  /** An egg taken or broken: its species' level 2+ individuals within these rings see it. */
  eggHurt: -2,
  eggRings: 5,
} as const;

/** The species of a thing, or undefined for fixed types. */
export function lifeRelations_species(state: GameState, thing: GameStateThing): LifeSpeciesDef | undefined {
  const key = thingTypes_get(thing.type).key;
  if (!key.startsWith('sp:')) return undefined;
  return state.species.find((s) => s.typeKey === key);
}

/** Whether `id` is an astronaut of the player crew (a player's or an NPC mate). */
export function lifeRelations_isCrew(state: GameState, id: number): boolean {
  return gameCrew_is(state.things.get(id));
}

/** Someone hurt a living thing: its opinion of that one's group drops (by its anger). */
export function lifeRelations_hurt(state: GameState, target: GameStateThing, byId: number): void {
  const by = state.things.get(byId);
  if (!by) return;
  const group = lifeOpinion_group(by);
  const key = thingTypes_get(target.type).key;
  if (key === 'egg') return lifeRelations_egg(state, target, by);
  if (key === 'astronaut') return lifeOpinion_change(state, target, group, TUNING.humanHurt);
  const species = lifeRelations_species(state, target);
  if (species && species.intelligence >= 1) lifeOpinion_change(state, target, group, -(1 + Math.floor(species.anger / 3)));
}

/** It ate or took something someone dropped: its opinion of that one's group rises by empathy. */
export function lifeRelations_shared(state: GameState, receiver: GameStateThing, fromId: number): void {
  const from = state.things.get(fromId);
  const species = lifeRelations_species(state, receiver);
  if (!from || !species || species.intelligence < 1) return;
  lifeOpinion_change(state, receiver, lifeOpinion_group(from), 1 + Math.floor(species.empathy / 3));
}

/** An egg was taken or broken: those of its species (level 2+) who see it hold it against the thief. Each pack once. */
export function lifeRelations_egg(state: GameState, egg: GameStateThing, by: GameStateThing): void {
  const thief = lifeOpinion_group(by);
  const told = new Set<number>();
  for (const cell of hexGrid_ring(state.grid, by.cell, TUNING.eggRings)) {
    for (const id of gameState_at(state, by.layer, cell)) {
      const kin = state.things.get(id);
      if (!kin || kin.health <= 0 || thingTypes_get(kin.type).intelligence < 2 || lifeOpinion_group(kin) !== egg.species) continue;
      if (told.has(kin.pack || kin.id)) continue;
      told.add(kin.pack || kin.id);
      lifeOpinion_change(state, kin, thief, TUNING.eggHurt);
    }
  }
}
