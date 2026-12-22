// @file How species multiply: one means each, whatever their level (LIFE.md §13), up to a limit per species and planet.
//
// Tied: spread (roots, close by) or seeds (land far away). Free, when well fed: split (two of half the health), eggs (a
// thing that hatches; it can be eaten, carried or stolen), live birth (two well-fed ones in contact). Children start with their
// parents' opinions, at every level. Eggs count toward the limit.
import type { GameState, GameStateThing } from './gameState';
import { gameState_at, gameState_blocked, gameState_event, gameState_spawn } from './gameState';
import { gameEvents_KIND } from './gameEvents';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import { gameRules_removeThing } from './gameRules';
import { hexGrid_ring } from './hexGrid';
import { lifeOpinion_change, lifeOpinion_copy, lifeOpinion_get, lifeOpinion_group, lifeOpinion_meet } from './lifeOpinion';
import { lifePlace_fits, lifePlace_spawn } from './lifePlace';
import type { LifeSpeciesDef } from './lifeSpecies';
import { thingTypes_get, thingTypes_id } from './thingTypes';

const TUNING = {
  /** Tied life tries every tiedTicks (staggered), with this percent chance. */
  tiedTicks: 1200,
  tiedChance: 15,
  /** Seeds land this many rings away at most. */
  seedRings: 14,
  /** Free life: well fed (hunger below), percent chance per act; live birth needs a partner beside it, so its chance is higher. */
  hungerBelow: 20,
  freeChance: 2,
  liveChance: 15,
  hungerCost: 40,
  /** Ticks until an egg hatches (2 minutes). */
  hatchTicks: 2400,
  /** Most individuals and eggs, percent of the species' start count. */
  limitPercent: 150,
} as const;

/** Living individuals of each type on the entered planet; eggs count as their species. */
export function lifeBirth_counts(state: GameState): Map<number, number> {
  const counts = new Map<number, number>();
  const egg = thingTypes_id('egg');
  for (const thing of state.things.values()) {
    if (thing.health <= 0 || thing.body !== state.here) continue;
    const species = thing.type === egg ? lifeBirth_speciesOf(state, thing) : undefined;
    const type = species ? thingTypes_id(species.typeKey) : thing.type;
    counts.set(type, (counts.get(type) ?? 0) + 1);
  }
  return counts;
}

/** Tied life's turn to multiply: true when it was (whether or not it did). */
export function lifeBirth_tied(state: GameState, parent: GameStateThing, species: LifeSpeciesDef, counts: () => Map<number, number>): boolean {
  const tick = state.header.tick;
  if ((tick + parent.id) % TUNING.tiedTicks !== 0) return false;
  if (lifeBirth_roll(state, parent, 0) >= TUNING.tiedChance || !lifeBirth_room(state, species, counts())) return true;
  // Seeds fly; roots stay close, the closer the more gregarious.
  const rings = species.reproduction === 'seeds' ? TUNING.seedRings : species.gregarity >= 5 ? 1 : 2;
  const child = lifeBirth_child(state, parent, species, rings);
  if (child) lifeBirth_count(counts(), child.type);
  return true;
}

/** Free life after each act: well fed and with room, it may multiply by its means. */
export function lifeBirth_free(state: GameState, parent: GameStateThing, species: LifeSpeciesDef, counts: Map<number, number>): void {
  if (parent.hunger >= TUNING.hungerBelow) return;
  if (lifeBirth_roll(state, parent, 0) >= (species.reproduction === 'live' ? TUNING.liveChance : TUNING.freeChance)) return;
  if (!lifeBirth_room(state, species, counts)) return;
  const type = thingTypes_id(species.typeKey);
  if (species.reproduction === 'eggs') {
    const egg = gameState_spawn(state, thingTypes_id('egg'), parent.cell, {
      layer: parent.layer, species: lifeOpinion_group(parent), value: state.header.tick + TUNING.hatchTicks,
    });
    lifeOpinion_copy(state, parent.pack || parent.id, egg.id);
  } else if (species.reproduction === 'split') {
    if (parent.health < 2) return;
    const child = lifeBirth_child(state, parent, species, 1);
    if (!child) return;
    child.health = Math.floor(parent.health / 2);
    parent.health -= child.health;
  } else {
    const partner = lifeBirth_partner(state, parent);
    const child = partner && lifeBirth_child(state, parent, species, 1);
    if (!partner || !child) return;
    lifeBirth_inherit(state, partner, child);
    partner.hunger = Math.min(100, partner.hunger + TUNING.hungerCost);
  }
  parent.hunger = Math.min(100, parent.hunger + TUNING.hungerCost);
  lifeBirth_count(counts, type);
}

/** An egg's time has come: its young comes out (or nothing, when its place is taken or unfit: it waits). */
export function lifeBirth_hatch(state: GameState, egg: GameStateThing): void {
  const species = lifeBirth_speciesOf(state, egg);
  if (!species) return gameRules_removeThing(state, egg.id);
  if (lifeBirth_child(state, egg, species, 1)) gameRules_removeThing(state, egg.id);
  else egg.value = state.header.tick + 200;
}

function lifeBirth_speciesOf(state: GameState, egg: GameStateThing): LifeSpeciesDef | undefined {
  return state.species.find((s) => s.index === egg.species % 100);
}

/** One young of a species near its parent (or egg), with the parent's opinions. Undefined when the cell it fell on is no good. */
function lifeBirth_child(state: GameState, parent: GameStateThing, species: LifeSpeciesDef, rings: number): GameStateThing | undefined {
  const cells = hexGrid_ring(state.grid, parent.cell, rings);
  const cell = cells[gameRandom_below(cells.length, state.header.seed, state.header.tick, parent.id + 3, gameRandom_PURPOSE.spawn)];
  if (!lifePlace_fits(state, species, cell, parent.layer) || gameState_blocked(state, parent.layer, cell, 0)) return undefined;
  const child = lifePlace_spawn(state, species, cell, parent.id, parent.layer);
  if (!child) return undefined;
  if (thingTypes_get(parent.type).key !== 'egg') child.species = parent.species; // suited like its parent
  lifeOpinion_copy(state, parent.pack || parent.id, child.id);
  gameState_event(state, gameEvents_KIND.born, child.id, parent.id);
  return child;
}

/** The second parent's opinions meet the first's in the child, as two members' would. */
function lifeBirth_inherit(state: GameState, parent: GameStateThing, child: GameStateThing): void {
  if (parent.pack && parent.pack === child.pack) return;
  for (let index = -1; index < state.species.length; index++) {
    const group = index < 0 ? 0 : 100 + index;
    const now = lifeOpinion_get(state, child, group);
    lifeOpinion_change(state, child, group, lifeOpinion_meet(now, lifeOpinion_get(state, parent, group)) - now);
  }
}

/** Another well-fed, waking one of its kind in contact. */
function lifeBirth_partner(state: GameState, thing: GameStateThing): GameStateThing | undefined {
  for (const cell of hexGrid_ring(state.grid, thing.cell, 1)) {
    for (const id of gameState_at(state, thing.layer, cell)) {
      const other = state.things.get(id);
      if (other && other.id !== thing.id && other.type === thing.type && other.health > 0 && !other.asleep && other.hunger < TUNING.hungerBelow) return other;
    }
  }
  return undefined;
}

/** Below the population limit for this planet. */
function lifeBirth_room(state: GameState, species: LifeSpeciesDef, counts: Map<number, number>): boolean {
  const start = Math.max(2, Math.floor((species.population * state.grid.cellCount) / 4002));
  return (counts.get(thingTypes_id(species.typeKey)) ?? 0) * 100 < start * TUNING.limitPercent;
}

function lifeBirth_count(counts: Map<number, number>, type: number): void {
  counts.set(type, (counts.get(type) ?? 0) + 1);
}

function lifeBirth_roll(state: GameState, thing: GameStateThing, salt: number): number {
  return gameRandom_below(100, state.header.seed, state.header.tick, thing.id + salt, gameRandom_PURPOSE.spawn);
}
