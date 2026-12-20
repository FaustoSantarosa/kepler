// @file Living things each tick: plants spread; animals and intelligent beings get hungry and pick the best action.
//
// Action priority (LIFE.md §7b): every option gets an integer score from needs (hunger), the relation to the crew
// member nearby and species parameters (anger, empathy); the highest wins. Same state → same choice in every browser.
// Individuals act once every `moveEvery` ticks, staggered by id. Tunables are in lifeBrain_TUNING.
import { config_STEP_UP } from '../../shared/config';
import type { GameState, GameStateThing } from './gameState';
import { gameState_at, gameState_blocked, gameState_event, gameState_groundAt, gameState_moveTo } from './gameState';
import { gameEvents_KIND } from './gameEvents';
import { gameHands_hit } from './gameHands';
import { gameRobot_PHRASE } from './gameRobot';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import { gameRules_damage, gameRules_removeThing } from './gameRules';
import { hexGrid_distance2, hexGrid_neighborAngle, hexGrid_ring, hexGrid_wrap } from './hexGrid';
import type { LifeSpeciesDef } from './lifeSpecies';
import { lifePlace_FLY_HEIGHT, lifePlace_fits, lifePlace_spawn } from './lifePlace';
import { lifeRelations_isCrew, lifeRelations_shared, lifeRelations_species } from './lifeRelations';
import { thingTypes_get, thingTypes_id } from './thingTypes';

export const lifeBrain_ACTION = { idle: 0, wander: 1, eat: 2, flee: 3, attack: 4, follow: 5 } as const;

export const lifeBrain_TUNING = {
  /** Hunger +1 every this many ticks; at 100 the individual loses 1 health every starveTicks. */
  hungerTicks: 40,
  starveTicks: 200,
  /** Plants try to spread every spreadTicks (staggered), with this percent chance, up to spreadLimit % of their start count. */
  spreadTicks: 1200,
  spreadChance: 15,
  spreadLimit: 150,
  /** Births: well fed (hunger below) individuals, percent chance per action, below the same population limit. */
  birthHunger: 20,
  birthChance: 2,
  /** How far (rings) an individual notices the crew. */
  senseRings: 5,
  /** Relation at or below which it may attack / flee; at or above which it follows. */
  attackBelow: 3,
  fleeBelow: 6,
  followAbove: 10,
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
  let counts: Map<number, number> | null = null;
  for (const thing of [...state.things.values()]) {
    if (thing.holder !== 0 || thing.body !== state.here || thing.health <= 0 || !state.things.has(thing.id)) continue;
    const type = thingTypes_get(thing.type);
    if (type.intelligence < 1 || !type.key.startsWith('sp:')) continue;
    const species = lifeRelations_species(state, thing);
    if (!species) continue;
    if (species.intelligence === 1) {
      if ((tick + thing.id) % lifeBrain_TUNING.spreadTicks !== 0) continue;
      counts ??= lifeBrain_counts(state);
      lifeBrain_spread(state, thing, species, counts);
      continue;
    }
    if ((tick + thing.id) % lifeBrain_TUNING.hungerTicks === 0 && thing.hunger < 100) thing.hunger++;
    if (thing.hunger >= 100 && (tick + thing.id) % lifeBrain_TUNING.starveTicks === 0) {
      gameRules_damage(state, thing, 1, 0);
      if (!state.things.has(thing.id) || thing.health <= 0) continue;
    }
    if ((tick + thing.id) % species.moveEvery !== 0) continue;
    counts ??= lifeBrain_counts(state);
    lifeBrain_act(state, thing, species, counts);
  }
}

function lifeBrain_act(state: GameState, thing: GameStateThing, species: LifeSpeciesDef, counts: Map<number, number>): void {
  const seed = state.header.seed;
  const tick = state.header.tick;
  const near = hexGrid_ring(state.grid, thing.cell, 1);
  const crew = lifeBrain_nearestCrew(state, thing);
  const crewDist = crew ? lifeBrain_hops(state, thing.cell, crew.cell) : 99;
  const food = lifeBrain_food(state, thing, species, near);

  // Score every option; the highest wins (ties: the first listed).
  const options: [number, number][] = [
    [lifeBrain_ACTION.wander, 10 + gameRandom_below(10, seed, tick, thing.id, gameRandom_PURPOSE.behavior)],
    [lifeBrain_ACTION.idle, 8],
  ];
  if (food) options.push([lifeBrain_ACTION.eat, thing.hunger]);
  if (crew) {
    const rel = thing.relation;
    if (crewDist <= 1 && rel <= lifeBrain_TUNING.attackBelow) options.push([lifeBrain_ACTION.attack, (lifeBrain_TUNING.attackBelow + 1 - rel) * 15 + species.anger * 5 + (thing.hunger > 70 ? 20 : 0)]);
    if (crewDist <= 2 && rel <= lifeBrain_TUNING.fleeBelow && species.anger < 4) options.push([lifeBrain_ACTION.flee, (lifeBrain_TUNING.fleeBelow + 1 - rel) * 10]);
    if (crewDist > 1 && rel >= lifeBrain_TUNING.followAbove) options.push([lifeBrain_ACTION.follow, rel * 3]);
  }
  let best = options[0];
  for (const option of options) if (option[1] > best[1]) best = option;
  thing.action = best[0];
  thing.target = 0;

  switch (best[0]) {
    case lifeBrain_ACTION.eat:
      if (food) lifeBrain_eat(state, thing, food);
      break;
    case lifeBrain_ACTION.attack:
      if (crew) {
        thing.target = crew.id;
        thing.facing = lifeBrain_faceToward(state, thing, crew.cell);
        gameHands_hit(state, thing, crew, species.bite);
      }
      break;
    case lifeBrain_ACTION.flee:
      if (crew) lifeBrain_step(state, thing, species, crew.cell, -1);
      break;
    case lifeBrain_ACTION.follow:
      if (crew) {
        thing.target = crew.id;
        lifeBrain_step(state, thing, species, crew.cell, 1);
      }
      break;
    case lifeBrain_ACTION.wander: {
      const to = near[gameRandom_below(near.length, seed, tick, thing.id + 7, gameRandom_PURPOSE.behavior)];
      lifeBrain_step(state, thing, species, to, 1);
      break;
    }
  }

  // Intelligent beings speak now and then when the crew is close.
  if (species.intelligence === 3 && crew && crewDist <= 3 && gameRandom_below(6, seed, tick, thing.id + 11, gameRandom_PURPOSE.behavior) === 0) {
    const phrase =
      best[0] === lifeBrain_ACTION.attack ? gameRobot_PHRASE.angry
        : best[0] === lifeBrain_ACTION.follow ? gameRobot_PHRASE.friendly
          : thing.hunger > 60 ? gameRobot_PHRASE.hungry
            : gameRobot_PHRASE.greeting;
    gameState_event(state, gameEvents_KIND.say, thing.id, phrase);
  }

  // Births: well fed, below the population limit.
  if (thing.hunger < lifeBrain_TUNING.birthHunger && gameRandom_below(100, seed, tick, thing.id, gameRandom_PURPOSE.spawn) < lifeBrain_TUNING.birthChance) {
    if (lifeBrain_room(state, species, counts)) lifeBrain_birth(state, thing, species, near, counts);
  }
}

/** Something to eat in its cell or next to it: plants (or fixed food) for plant eaters, other animals for meat eaters. */
function lifeBrain_food(state: GameState, thing: GameStateThing, species: LifeSpeciesDef, cells: number[]): GameStateThing | undefined {
  for (const cell of [thing.cell, ...cells]) {
    for (const id of gameState_at(state, thing.layer, cell)) {
      const other = state.things.get(id);
      if (!other || other.id === thing.id || other.health <= 0) continue;
      const type = thingTypes_get(other.type);
      const plantFood = type.feeding > 0 && (type.intelligence <= 1);
      const meat = type.intelligence === 2 && other.type !== thing.type;
      if ((species.diet === 'plants' || species.diet === 'all') && plantFood) return other;
      if ((species.diet === 'meat' || species.diet === 'all') && meat && thing.hunger > 50) return other;
    }
  }
  return undefined;
}

function lifeBrain_eat(state: GameState, thing: GameStateThing, food: GameStateThing): void {
  thing.target = food.id;
  thing.facing = lifeBrain_faceToward(state, thing, food.cell);
  const type = thingTypes_get(food.type);
  if (type.intelligence === 0) {
    // loose food (fruit, berries): eaten whole; if the crew dropped it, that is sharing
    if (food.prevOwner) lifeRelations_shared(state, thing, food.prevOwner);
    gameState_event(state, gameEvents_KIND.eat, thing.id, food.type);
    gameRules_removeThing(state, food.id);
    thing.hunger = Math.max(0, thing.hunger - 40);
    return;
  }
  gameRules_damage(state, food, 1, thing.id);
  thing.hunger = Math.max(0, thing.hunger - 20);
}

/** One hop toward (sign 1) or away from (sign −1) a cell, where the species can live (no species: a walker on land or sea bottom). */
export function lifeBrain_step(state: GameState, thing: GameStateThing, species: LifeSpeciesDef | undefined, toward: number, sign: 1 | -1): void {
  const grid = state.grid;
  const count = grid.neighborCount[thing.cell];
  const here = hexGrid_distance2(grid, thing.cell, toward);
  let bestSlot = -1;
  let bestGain = 0;
  for (let k = 0; k < count; k++) {
    const next = grid.neighbors[thing.cell * 6 + k];
    if (next < 0 || (species && !lifePlace_fits(state, species, next)) || gameState_blocked(state, thing.layer, next, thing.id)) continue;
    const ground = gameState_groundAt(state, thing.layer, next, thing.id);
    if ((!species || species.habitat === 'land') && ground - thing.z > config_STEP_UP) continue;
    const gain = sign * (here - hexGrid_distance2(grid, next, toward));
    if (next === toward && sign > 0 && toward !== thing.cell) {
      bestSlot = k;
      break;
    }
    if (gain > bestGain) {
      bestGain = gain;
      bestSlot = k;
    }
  }
  if (bestSlot < 0) return;
  const next = grid.neighbors[thing.cell * 6 + bestSlot];
  thing.facing = hexGrid_wrap(hexGrid_neighborAngle(grid, thing.cell, bestSlot)) & ~1;
  gameState_moveTo(state, thing, next);
  const ground = gameState_groundAt(state, thing.layer, next, thing.id);
  if (species?.habitat === 'air') thing.z = ground + lifePlace_FLY_HEIGHT;
  else if (species?.habitat === 'sea') thing.z = Math.max(ground, Math.min(thing.z, state.planet.seaLevel - 20));
  else if (thing.z < ground) thing.z = ground;
}

function lifeBrain_spread(state: GameState, plant: GameStateThing, species: LifeSpeciesDef, counts: Map<number, number>): void {
  const seed = state.header.seed;
  const tick = state.header.tick;
  if (gameRandom_below(100, seed, tick, plant.id, gameRandom_PURPOSE.spawn) >= lifeBrain_TUNING.spreadChance) return;
  if (!lifeBrain_room(state, species, counts)) return;
  lifeBrain_birth(state, plant, species, hexGrid_ring(state.grid, plant.cell, 2), counts);
}

function lifeBrain_birth(state: GameState, parent: GameStateThing, species: LifeSpeciesDef, cells: number[], counts: Map<number, number>): void {
  const cell = cells[gameRandom_below(cells.length, state.header.seed, state.header.tick, parent.id + 3, gameRandom_PURPOSE.spawn)];
  if (!lifePlace_fits(state, species, cell) || gameState_blocked(state, parent.layer, cell, 0)) return;
  const child = lifePlace_spawn(state, species, cell, parent.id);
  if (!child) return;
  child.species = parent.species;
  if (species.intelligence >= 2) {
    child.relation = parent.relation; // children start where the parent stands
    parent.hunger = Math.min(100, parent.hunger + 40);
  }
  counts.set(parent.type, (counts.get(parent.type) ?? 0) + 1);
  gameState_event(state, gameEvents_KIND.born, child.id, parent.id);
}

/** Below the population limit for this planet. */
function lifeBrain_room(state: GameState, species: LifeSpeciesDef, counts: Map<number, number>): boolean {
  const start = Math.max(2, Math.floor((species.population * state.grid.cellCount) / 4002));
  return (counts.get(thingTypes_id(species.typeKey)) ?? 0) * 100 < start * lifeBrain_TUNING.spreadLimit;
}

function lifeBrain_counts(state: GameState): Map<number, number> {
  const counts = new Map<number, number>();
  for (const thing of state.things.values()) if (thing.health > 0 && thing.body === state.here) counts.set(thing.type, (counts.get(thing.type) ?? 0) + 1);
  return counts;
}

/** The nearest living crew astronaut within sense range. */
export function lifeBrain_nearestCrew(state: GameState, thing: GameStateThing): GameStateThing | undefined {
  let best: GameStateThing | undefined;
  let bestDist = Infinity;
  for (const player of state.players.values()) {
    const astro = state.things.get(player.thingId);
    if (!astro || astro.health <= 0 || astro.holder !== 0 || astro.body !== thing.body || astro.layer !== thing.layer) continue;
    if (!lifeRelations_isCrew(state, astro.id)) continue;
    const d = lifeBrain_hops(state, thing.cell, astro.cell);
    if (d <= lifeBrain_TUNING.senseRings && d < bestDist) {
      best = astro;
      bestDist = d;
    }
  }
  return best;
}

/** Approximate hop count between two cells (adjacent ≈ 1). */
export function lifeBrain_hops(state: GameState, a: number, b: number): number {
  return Math.round(Math.sqrt(hexGrid_distance2(state.grid, a, b) / 256));
}

export function lifeBrain_faceToward(state: GameState, thing: GameStateThing, cell: number): number {
  const grid = state.grid;
  for (let k = 0; k < grid.neighborCount[thing.cell]; k++) {
    if (grid.neighbors[thing.cell * 6 + k] === cell) return hexGrid_wrap(hexGrid_neighborAngle(grid, thing.cell, k)) & ~1;
  }
  return thing.facing;
}
