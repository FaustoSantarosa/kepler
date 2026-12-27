// @file The species' life each tick: hunger, food, and the brain's options (lifeMind) for everything generated, tied or free.
//
// Tied life (plants, whatever their level) spreads by its means of reproduction and stings whom it has learned to hate;
// free life gets hungry, eats, sleeps (lifeSleep), gathers (lifePack) and multiplies (lifeBirth).
import type { GameState, GameStateThing } from './gameState';
import { gameState_at, gameState_event } from './gameState';
import { gameConversation_holds } from './gameConversation';
import { gameEvents_KIND } from './gameEvents';
import { gameRobot_PHRASE } from './gameRobot';
import { gameNature_keeps } from './gameNature';
import { gameNatureFood_dropped, gameNatureFood_eat, gameNatureFood_option } from './gameNatureFood';
import { gameNatureHunt_option, gameNatureHunt_strike } from './gameNatureHunt';
import { gameRules_damage, gameRules_removeThing } from './gameRules';
import { hexGrid_ring } from './hexGrid';
import { lifeBirth_counts, lifeBirth_free, lifeBirth_hatch, lifeBirth_tied } from './lifeBirth';
import { lifeMakeWay_asked, lifeMakeWay_go } from './lifeMakeWay';
import type { LifeMind, LifeMindOption } from './lifeMind';
import { lifeMind_ACTION, lifeMind_TUNING, lifeMind_acts, lifeMind_beings, lifeMind_best, lifeMind_of, lifeMind_perform, lifeMind_social, lifeMind_walk } from './lifeMind';
import { lifeOpinion_felt, lifeOpinion_group } from './lifeOpinion';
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
  /** Asked, it speaks of its hunger from here on. */
  saysHungry: 60,
  /** An animal of an ecosystem bites once every this many ticks. */
  biteTicks: 40,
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
  const foreigners = beings.filter((b) => !gameNature_keeps(state, b));
  const asked = lifeMakeWay_asked(state, foreigners);
  const dropped = gameNatureFood_dropped(state);
  let counts: Map<number, number> | null = null;
  for (const thing of [...state.things.values()]) {
    if (thing.holder !== 0 || thing.body !== state.here || thing.health <= 0 || thing.called < 0 || !state.things.has(thing.id)) continue; // called: in the ship's door (gameShipBond)
    if (thing.type === eggType) {
      if (tick >= thing.value) lifeBirth_hatch(state, thing);
      continue;
    }
    if (!thingTypes_isGenerated(thing.type)) continue;
    const mind = lifeMind_of(state, thing);
    if (!mind?.species) continue;
    if (mind.species.intelligence === 3 && gameConversation_holds(state, thing)) continue;
    if (gameNature_keeps(state, thing, mind.species)) {
      // Its ecosystem moves and feeds it (gameNature); here it only reacts to those who are not of it.
      const aside = asked.get(thing.id);
      if (!thing.asleep && (aside !== undefined || lifeMind_acts(state, thing, mind))) lifeBrain_react(state, thing, mind, mind.species, foreigners, dropped, aside);
      continue;
    }
    if (mind.tied) {
      if (lifeBirth_tied(state, thing, mind.species, () => (counts ??= lifeBirth_counts(state)))) continue;
      if (lifeMind_acts(state, thing, mind)) lifeMind_perform(state, thing, mind, lifeMind_best(lifeMind_social(state, thing, mind, beings)));
      continue;
    }
    if ((tick + thing.id) % TUNING.hungerTicks === 0 && thing.hunger < 100) thing.hunger++;
    // Suited visitors brought rations: hungry (and desperate) where nothing grows, but alive.
    // Peoples have stores: hungry, never starved.
    if (thing.hunger >= 100 && thing.species !== 1 && mind.species.intelligence < 3 && (tick + thing.id) % TUNING.starveTicks === 0) {
      gameRules_damage(state, thing, 1, 0);
      if (!state.things.has(thing.id) || thing.health <= 0) continue;
    }
    if (thing.asleep || !lifeMind_acts(state, thing, mind)) continue;
    counts ??= lifeBirth_counts(state);
    lifeBrain_act(state, thing, mind, mind.species, beings, dropped, counts);
  }
}

function lifeBrain_react(state: GameState, thing: GameStateThing, mind: LifeMind, species: LifeSpeciesDef, foreigners: readonly GameStateThing[], dropped: readonly GameStateThing[], aside?: number): void {
  const options = lifeMind_social(state, thing, { ...mind, gregarity: 0 }, foreigners).filter((o) => o.action !== lifeMind_ACTION.wander);
  const hunt = mind.tied ? null : gameNatureHunt_option(state, thing, foreigners);
  if (hunt) options.push(hunt);
  const food = lifeBrain_offered(state, thing, species, dropped, options, true);
  if (aside !== undefined) options.push({ action: lifeMind_ACTION.makeWay, score: lifeMind_TUNING.scores.makeWay });
  const best = lifeMind_best(options);
  if (aside !== undefined && best.action === lifeMind_ACTION.makeWay) return lifeMakeWay_go(state, thing, species, aside);
  if (!lifeMind_acts(state, thing, mind)) return; // asked to step aside, but something else matters more: at its own pace
  // It bites at the pace it lives at, however fast it runs.
  if (best.action === lifeMind_ACTION.attack && (state.header.tick + thing.id) % TUNING.biteTicks >= mind.every) return;
  if (best === hunt && best.action === lifeMind_ACTION.attack && !gameNatureHunt_strike(state, thing, best.to!)) return;
  if (food && best === food && best.action === lifeMind_ACTION.eat) return gameNatureFood_eat(state, thing, best.to!, true);
  // Nobody to react to: it goes on with what its ecosystem has it do.
  if (best.action !== lifeMind_ACTION.idle && !lifeMind_perform(state, thing, mind, best) && best.to) lifeMind_walk(state, thing, mind, best.to.cell);
}

/** Food someone put down for it, among its options; not while it runs from someone. */
function lifeBrain_offered(state: GameState, thing: GameStateThing, species: LifeSpeciesDef, dropped: readonly GameStateThing[], options: LifeMindOption[], kept: boolean): LifeMindOption | null {
  if (dropped.length === 0 || options.some((o) => o.action === lifeMind_ACTION.flee)) return null;
  const food = gameNatureFood_option(state, thing, species, dropped, kept);
  if (food) options.push(food);
  return food;
}

function lifeBrain_act(state: GameState, thing: GameStateThing, mind: LifeMind, species: LifeSpeciesDef, beings: readonly GameStateThing[], dropped: readonly GameStateThing[], counts: Map<number, number>): void {
  const options: LifeMindOption[] = lifeMind_social(state, thing, mind, beings);
  const food = lifeBrain_food(state, thing, species);
  if (food) options.push({ action: lifeMind_ACTION.eat, score: thing.hunger, to: food });
  const offered = lifeBrain_offered(state, thing, species, dropped, options, false);
  const best = lifeMind_best(options);
  if (!lifeMind_perform(state, thing, mind, best) && best.to) {
    if (best !== offered) lifeBrain_eat(state, thing, best.to);
    else if (best.action === lifeMind_ACTION.eat) gameNatureFood_eat(state, thing, best.to, false);
    else lifeMind_walk(state, thing, mind, best.to.cell);
  }
  lifeBirth_free(state, thing, species, counts);
}

/** What an intelligent being answers when talked to (gameTalk): how it feels about the crew, or that it is hungry. */
export function lifeBrain_phrase(state: GameState, thing: GameStateThing): number {
  const felt = lifeOpinion_felt(state, thing, 0);
  if (felt <= lifeMind_TUNING.attackBelow) return gameRobot_PHRASE.angry;
  if (thing.hunger > TUNING.saysHungry) return gameRobot_PHRASE.hungry;
  return felt >= lifeMind_TUNING.followAbove ? gameRobot_PHRASE.friendly : gameRobot_PHRASE.greeting;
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
