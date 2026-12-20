// @file Relations of living things to the crew (0 enmity … 7 neutral … 14 friendship): damage worsens, sharing improves.
//
// Stored per individual in thing.relation (LIFE.md §5). Species parameters scale the change: anger for damage,
// empathy for help. Seeing a friend of the same species attacked nearby also worsens it (contagion).
// Relations between species are species-level only for now (not stored per individual; see dev/assumptions.md).
import type { GameState, GameStateThing } from './gameState';
import { gameState_at } from './gameState';
import { hexGrid_ring } from './hexGrid';
import type { LifeSpeciesDef } from './lifeSpecies';
import { thingTypes_get } from './thingTypes';

export const lifeRelations_RANGE = { min: 0, neutral: 7, max: 14, contagionRings: 2 } as const;

/** The species of a thing, or undefined for fixed types. */
export function lifeRelations_species(state: GameState, thing: GameStateThing): LifeSpeciesDef | undefined {
  const key = thingTypes_get(thing.type).key;
  if (!key.startsWith('sp:')) return undefined;
  return state.species.find((s) => s.typeKey === key);
}

/** Whether `id` is an astronaut of the crew (a player's thing). */
export function lifeRelations_isCrew(state: GameState, id: number): boolean {
  for (const player of state.players.values()) if (player.thingId === id) return true;
  return false;
}

/** A crew member hurt a living thing: its relation drops (by anger), and so does that of its kin nearby. */
export function lifeRelations_hurt(state: GameState, target: GameStateThing, byId: number): void {
  if (!lifeRelations_isCrew(state, byId)) return;
  if (thingTypes_get(target.type).key === 'astronaut') return lifeRelations_hurtHuman(state, target);
  const species = lifeRelations_species(state, target);
  if (!species || species.intelligence < 2) return;
  lifeRelations_change(target, -(1 + Math.floor(species.anger / 3)));
  for (const cell of hexGrid_ring(state.grid, target.cell, lifeRelations_RANGE.contagionRings)) {
    for (const id of gameState_at(state, target.layer, cell)) {
      const kin = state.things.get(id);
      if (kin && kin.id !== target.id && kin.type === target.type && kin.health > 0) lifeRelations_change(kin, -1);
    }
  }
}

/** A crew member's thing was shared with it (it ate or took something the crew dropped): relation rises by empathy. */
export function lifeRelations_shared(state: GameState, receiver: GameStateThing, fromId: number): void {
  if (!lifeRelations_isCrew(state, fromId)) return;
  const species = lifeRelations_species(state, receiver);
  if (!species || species.intelligence < 2) return;
  lifeRelations_change(receiver, 1 + Math.floor(species.empathy / 3));
}

/** Another human (an NPC astronaut, thing.species = its group) hurt by the crew: −2, and −1 for its group nearby. */
function lifeRelations_hurtHuman(state: GameState, target: GameStateThing): void {
  if (lifeRelations_isCrew(state, target.id)) return; // crew members hold no relation to their own crew
  lifeRelations_change(target, -2);
  for (const cell of hexGrid_ring(state.grid, target.cell, lifeRelations_RANGE.contagionRings)) {
    for (const id of gameState_at(state, target.layer, cell)) {
      const kin = state.things.get(id);
      if (kin && kin.id !== target.id && kin.type === target.type && kin.species === target.species && kin.health > 0) lifeRelations_change(kin, -1);
    }
  }
}

function lifeRelations_change(thing: GameStateThing, amount: number): void {
  thing.relation = Math.max(lifeRelations_RANGE.min, Math.min(lifeRelations_RANGE.max, thing.relation + amount));
}
