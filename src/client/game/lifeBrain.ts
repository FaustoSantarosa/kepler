// @file The species' life each tick: hunger, food, and the brain's options (lifeMind) for everything generated, tied or free.
//
// Tied life (plants, whatever their level) spreads by its means of reproduction and stings whom it has learned to hate;
// free life gets hungry, eats, sleeps (lifeSleep), gathers (lifePack) and multiplies (lifeBirth).
import type { GameState, GameStateThing } from './gameState';
import { gameState_at, gameState_event } from './gameState';
import { gameEvents_KIND } from './gameEvents';
import { gameRobot_PHRASE } from './gameRobot';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import { gameRules_damage, gameRules_removeThing } from './gameRules';
import { hexGrid_ring } from './hexGrid';
import { lifeBirth_counts, lifeBirth_free, lifeBirth_hatch, lifeBirth_tied } from './lifeBirth';
import type { LifeMind, LifeMindOption } from './lifeMind';
import { lifeMind_ACTION, lifeMind_acts, lifeMind_beings, lifeMind_best, lifeMind_nearest, lifeMind_of, lifeMind_perform, lifeMind_social } from './lifeMind';
import { lifeOpinion_group } from './lifeOpinion';
import { lifeRelations_egg, lifeRelations_shared, lifeRelations_species } from './lifeRelations';
import type { LifeSpeciesDef } from './lifeSpecies';
import { lifeWalk_faceToward } from './lifeWalk';
import { thingTypes_get, thingTypes_id, thingTypes_isGenerated } from './thingTypes';

const TUNING = {
  /** Hunger +1 every this many ticks; at 100 the individual loses 1 health every starveTicks. */
  hungerTicks: 40,
  starveTicks: 200,
  /** Meat eaters bite others only when this hungry. */
  huntHunger: 50,
  /** Rings within which the clever ones speak to the crew. */
  talkRings: 3,
} as const;

/** Flyers and sea life do not fall (unless thrown). */
export function lifeBrain_hovers(state: GameState, thing: GameStateThing): boolean {
  if (thing.flight > 0 || thing.health <= 0) return false;
  const habitat = lifeRelations_species(state, thing)?.habitat;
  return habitat === 'air' || habitat === 'sea';
}

export function lifeBrain_tick(state: GameState): void {
  if (state.species.length === 0) return;
  const tick = state.header.tick;
  const eggType = thingTypes_id('egg');
  const beings = lifeMind_beings(state);
  let counts: Map<number, number> | null = null;
  for (const thing of [...state.things.values()]) {
    if (thing.holder !== 0 || thing.body !== state.here || thing.health <= 0 || !state.things.has(thing.id)) continue;
    if (thing.type === eggType) {
      if (tick >= thing.value) lifeBirth_hatch(state, thing);
      continue;
    }
    if (!thingTypes_isGenerated(thing.type)) continue;
    const mind = lifeMind_of(state, thing);
    if (!mind?.species) continue;
    if (mind.tied) {
      if (lifeBirth_tied(state, thing, mind.species, () => (counts ??= lifeBirth_counts(state)))) continue;
      if (lifeMind_acts(state, thing, mind)) lifeMind_perform(state, thing, mind, lifeMind_best(lifeMind_social(state, thing, mind, beings)));
      continue;
    }
    if ((tick + thing.id) % TUNING.hungerTicks === 0 && thing.hunger < 100) thing.hunger++;
    // Suited visitors brought rations: hungry (and desperate) where nothing grows, but alive.
    if (thing.hunger >= 100 && thing.species !== 1 && (tick + thing.id) % TUNING.starveTicks === 0) {
      gameRules_damage(state, thing, 1, 0);
      if (!state.things.has(thing.id) || thing.health <= 0) continue;
    }
    if (thing.asleep || !lifeMind_acts(state, thing, mind)) continue;
    counts ??= lifeBirth_counts(state);
    lifeBrain_act(state, thing, mind, mind.species, beings, counts);
  }
}

function lifeBrain_act(state: GameState, thing: GameStateThing, mind: LifeMind, species: LifeSpeciesDef, beings: readonly GameStateThing[], counts: Map<number, number>): void {
  const options: LifeMindOption[] = lifeMind_social(state, thing, mind, beings);
  const food = lifeBrain_food(state, thing, species);
  if (food) options.push({ action: lifeMind_ACTION.eat, score: thing.hunger, to: food });
  const best = lifeMind_best(options);
  if (!lifeMind_perform(state, thing, mind, best) && best.to) lifeBrain_eat(state, thing, best.to);

  // Intelligent beings speak now and then when the crew is close.
  if (species.intelligence === 3 && gameRandom_below(6, state.header.seed, state.header.tick, thing.id + 11, gameRandom_PURPOSE.behavior) === 0
    && lifeMind_nearest(state, thing, beings, TUNING.talkRings, (other) => lifeOpinion_group(other) === 0)) {
    gameState_event(state, gameEvents_KIND.say, thing.id, lifeBrain_phrase(thing, best.action));
  }
  lifeBirth_free(state, thing, species, counts);
}

function lifeBrain_phrase(thing: GameStateThing, action: number): number {
  if (action === lifeMind_ACTION.attack || action === lifeMind_ACTION.chase) return gameRobot_PHRASE.angry;
  if (action === lifeMind_ACTION.follow) return gameRobot_PHRASE.friendly;
  return thing.hunger > 60 ? gameRobot_PHRASE.hungry : gameRobot_PHRASE.greeting;
}

/** Something to eat in its cell or next to it: tied life or loose food for plant eaters; free life (when hungry) and others' eggs for meat eaters. */
function lifeBrain_food(state: GameState, thing: GameStateThing, species: LifeSpeciesDef): GameStateThing | undefined {
  const plants = species.diet === 'plants' || species.diet === 'all';
  const meat = species.diet === 'meat' || species.diet === 'all';
  for (const cell of hexGrid_ring(state.grid, thing.cell, 1)) {
    for (const id of gameState_at(state, thing.layer, cell)) {
      const other = state.things.get(id);
      if (!other || other.type === thing.type || other.health <= 0) continue;
      const type = thingTypes_get(other.type);
      if (type.key === 'egg') {
        if (meat && other.species !== lifeOpinion_group(thing)) return other;
      } else if (plants && type.feeding > 0) return other;
      else if (meat && thing.hunger > TUNING.huntHunger && thingTypes_isGenerated(other.type) && !type.tied) return other;
    }
  }
  return undefined;
}

function lifeBrain_eat(state: GameState, thing: GameStateThing, food: GameStateThing): void {
  thing.target = food.id;
  thing.facing = lifeWalk_faceToward(state, thing, food.cell);
  const type = thingTypes_get(food.type);
  if (type.intelligence === 0) {
    // Loose food (fruit, berries, an egg): eaten whole; if someone dropped it, that is sharing.
    if (type.key === 'egg') lifeRelations_egg(state, food, thing);
    if (food.prevOwner) lifeRelations_shared(state, thing, food.prevOwner);
    gameState_event(state, gameEvents_KIND.eat, thing.id, food.type);
    gameRules_removeThing(state, food.id);
    thing.hunger = Math.max(0, thing.hunger - 40);
    return;
  }
  gameRules_damage(state, food, 1, thing.id);
  thing.hunger = Math.max(0, thing.hunger - 20);
}
