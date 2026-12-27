// @file Survival meters every tick for every astronaut: oxygen, feeding, battery, temperature, radiation; out of air.
//
// Breathing: helmet on -> from the tank (a broken suit leaks fast). Helmet off -> from the place: breathable air or a
// dome at half health or more, or a ship while its life support works; anywhere else health drops fast. Aboard the
// crew ship with life support working, it is also warm and shielded (no cold, heat or radiation). Radiation hurts only a bare head: the helmet stops it. Out of oxygen -> immobilized and health drops fast,
// until a teammate gives oxygen. A worn tank fills by itself where there is oxygen (gameOxygen_refills), or from the crew ship's oxygen (gameShipAir). Its battery fills in or beside a ship or dome whose reactor works (gameSuit_nearReactor). Tiredness and sleep: lifeSleep. Any astronaut dying ends the game (gameRules_kill).
import type { GameState, GameStateSuit, GameStateThing } from './gameState';
import { gameState_SLOT, gameState_event } from './gameState';
import { gameEvents_KIND } from './gameEvents';
import { gameRules_damage } from './gameRules';
import { gameOxygen_refills, gameOxygen_tank } from './gameOxygen';
import { gameShipAir_breathe } from './gameShipAir';
import { gameSuit_airtight, gameSuit_nearBreathableShip, gameSuit_nearReactor } from './gameSuit';
import { gameWorld_FULL } from './gameWorld';
import config from './lifeNpc.config.json';
import { gameRadiation_at } from './gameRadiation';
import { gameLiquid_zone } from './gameLiquid';

/** Tunables (ticks are 1/20 s). */
const SURVIVAL = {
  /** Breathe 1 oxygen from the tank every this many ticks (a full tank lasts FULL.oxygen x this). */
  breathEvery: 3,
  /** Without air, lose 1 health every this many ticks (15 health -> ~11 s). */
  suffocateEvery: 15,
  /** Without food, lose 1 health every this many ticks. */
  starveEvery: 200,
  feedingPerTick: 1,
  /** Battery used by the suit's instruments and comm device. */
  batteryEvery: 8,
  /** Battery gained per tick by a working reactor (as fast as a tank fills). */
  batteryRefill: 20,
  /** Too cold / too hot outside this range (°C) hurts without a working battery (the suit heats/cools). */
  safeTemperature: [-30, 50] as const,
  exposureEvery: 60,
  /** Radiation at or above this hurts whoever wears no helmet. */
  radiationHurts: 5,
};

/** A kind place: breathable air, a temperature that never hurts, radiation well under harmful (assumption #68). */
export function gameSurvival_benign(state: GameState, astro: GameStateThing): boolean {
  const p = gameLiquid_zone(state, astro);
  const [low, high] = SURVIVAL.safeTemperature;
  return p.breathable && p.temperature > low + 15 && p.temperature < high - 10 && gameRadiation_at(state, astro) < SURVIVAL.radiationHurts - 1;
}

export function gameSurvival_tick(state: GameState): void {
  const tick = state.header.tick;
  for (const astro of state.things.values()) {
    const suit = state.suits.get(astro.id);
    if (!suit || astro.health <= 0 || astro.body !== state.here) continue;
    gameSurvival_breathe(state, astro, suit, tick);
    if (astro.health <= 0) continue;

    suit.feeding = Math.max(0, suit.feeding - SURVIVAL.feedingPerTick);
    if (suit.feeding === 0 && tick % SURVIVAL.starveEvery === 0) gameRules_damage(state, astro, 1, 0);

    if (tick % SURVIVAL.batteryEvery === 0) suit.battery = Math.max(0, suit.battery - 1);
    if (suit.battery < gameWorld_FULL.battery && gameSuit_nearReactor(state, astro)) suit.battery = Math.min(gameWorld_FULL.battery, suit.battery + SURVIVAL.batteryRefill);
    const sheltered = gameSurvival_sheltered(state, astro);
    const outside = sheltered ? 20 : gameLiquid_zone(state, astro).temperature; // a cave's own, else the cell's
    suit.temperature = suit.battery > 0 ? 20 : outside;
    if (gameSurvival_exposed(suit) && tick % SURVIVAL.exposureEvery === 0) gameRules_damage(state, astro, 1, 0);
    suit.radiation = sheltered ? 0 : gameRadiation_at(state, astro);
    if (gameSurvival_irradiated(suit) && tick % Math.max(20, 200 - suit.radiation * 20) === 0) gameRules_damage(state, astro, 1, 0);
  }
}

/** Inside any ship with its life support working, or a dome in fair shape. */
function gameSurvival_sheltered(state: GameState, astro: GameStateThing): boolean {
  return astro.slot === gameState_SLOT.aboard && astro.holder !== 0 && gameSuit_airtight(state, state.things.get(astro.holder));
}

function gameSurvival_breathe(state: GameState, astro: GameStateThing, suit: GameStateSuit, tick: number): void {
  const tank = gameOxygen_tank(state, astro);
  const breathing = gameSurvival_breathing(state, astro, suit);
  const use = tick % SURVIVAL.breathEvery === 0 ? 1 : 0;
  if (suit.helmetOn) {
    if (tank) tank.value = Math.max(0, tank.value - use);
  } else if (use && !gameLiquid_zone(state, astro).breathable && !gameSuit_nearBreathableShip(state, astro, false) && gameSuit_nearBreathableShip(state, astro)) gameShipAir_breathe(state); // only the crew's ship has air here
  if (tank && tank.health > 0 && gameOxygen_refills(state, astro)) tank.value = Math.min(gameWorld_FULL.oxygen, tank.value + config.astronauts.oxygen.refillPerTick);
  suit.oxygen = tank ? tank.value : 0;

  if (breathing) {
    if (suit.immobile) suit.immobile = 0;
    return;
  }
  if (!suit.immobile && suit.helmetOn && !state.header.immortal) { // ?inmortal: never stuck without oxygen
    suit.immobile = 1;
    gameState_event(state, gameEvents_KIND.noOxygen, astro.id);
  }
  if (tick % SURVIVAL.suffocateEvery === 0) gameRules_damage(state, astro, 1, 0);
}

/** Air from the tank with the helmet on; without it from the place. */
function gameSurvival_breathing(state: GameState, astro: GameStateThing, suit: GameStateSuit): boolean {
  if (!suit.helmetOn) return gameLiquid_zone(state, astro).breathable || gameSuit_nearBreathableShip(state, astro);
  const tank = gameOxygen_tank(state, astro);
  return !!tank && tank.value > 0 && tank.health > 0;
}

function gameSurvival_exposed(suit: GameStateSuit): boolean {
  const [low, high] = SURVIVAL.safeTemperature;
  return suit.temperature < low || suit.temperature > high;
}

function gameSurvival_irradiated(suit: GameStateSuit): boolean {
  return !suit.helmetOn && suit.radiation >= SURVIVAL.radiationHurts;
}

/** What is costing this astronaut health now, for the HUD and its pose. `sleep`: exhausted, it fell asleep where it stood (that costs no health, but leaves it helpless). */
export function gameSurvival_drains(state: GameState, astro: GameStateThing): { food: boolean; sleep: boolean; oxygen: boolean; temperature: boolean; radiation: boolean } {
  const suit = state.suits.get(astro.id);
  if (!suit || astro.health <= 0) return { food: false, sleep: false, oxygen: false, temperature: false, radiation: false };
  return { food: suit.feeding === 0, sleep: astro.asleep === 1, oxygen: !gameSurvival_breathing(state, astro, suit), temperature: gameSurvival_exposed(suit), radiation: gameSurvival_irradiated(suit) };
}
