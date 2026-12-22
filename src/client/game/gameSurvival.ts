// @file Survival meters every tick for every astronaut: oxygen, feeding, battery, temperature, radiation; out of air.
//
// Breathing: helmet on -> from the tank (a broken suit leaks fast). Helmet off -> from the place: breathable air or a
// dome at half health or more, or a ship while its life support works; anywhere else health drops fast. Aboard the
// crew ship with life support working, it is also warm and shielded (no cold, heat or radiation). Out of oxygen -> immobilized and health drops fast,
// until a teammate gives oxygen. Tiredness and sleep: lifeSleep. Any astronaut dying ends the game (gameRules_kill).
import type { GameState, GameStateSuit, GameStateThing } from './gameState';
import { gameState_SLOT, gameState_event, gameState_inSlot } from './gameState';
import { gameEvents_KIND } from './gameEvents';
import { gameRules_damage } from './gameRules';
import { gameShipDevices_works } from './gameShipDevices';
import { gameSuit_nearBreathableShip } from './gameSuit';
import { thingTypes_get } from './thingTypes';
import { gameCave_radiation } from './gameCave';
import { gameLiquid_zone } from './gameLiquid';

/** Tunables (ticks are 1/20 s). */
const SURVIVAL = {
  /** Breathe 1 oxygen from the tank every this many ticks (a full tank lasts FULL.oxygen x this). */
  breathEvery: 3,
  leakPerTick: 6,
  /** Without air, lose 1 health every this many ticks (15 health -> ~11 s). */
  suffocateEvery: 15,
  /** Without food, lose 1 health every this many ticks. */
  starveEvery: 200,
  feedingPerTick: 1,
  /** Battery used by the suit's instruments and comm device. */
  batteryEvery: 8,
  /** Too cold / too hot outside this range (°C) hurts without a working battery (the suit heats/cools). */
  safeTemperature: [-30, 50] as const,
  exposureEvery: 60,
  /** Radiation at or above this hurts. */
  radiationHurts: 5,
};

/** A kind place: breathable air, a temperature that never hurts, radiation well under harmful (assumption #68). */
export function gameSurvival_benign(state: GameState, astro: GameStateThing): boolean {
  const p = gameLiquid_zone(state, astro);
  const [low, high] = SURVIVAL.safeTemperature;
  return p.breathable && p.temperature > low + 15 && p.temperature < high - 10 && gameCave_radiation(state, astro) < SURVIVAL.radiationHurts - 1;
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
    const sheltered = gameSurvival_sheltered(state, astro);
    const outside = sheltered ? 20 : gameLiquid_zone(state, astro).temperature; // a cave's own, else the cell's
    suit.temperature = suit.battery > 0 ? 20 : outside;
    const [low, high] = SURVIVAL.safeTemperature;
    if ((suit.temperature < low || suit.temperature > high) && tick % SURVIVAL.exposureEvery === 0) gameRules_damage(state, astro, 1, 0);
    suit.radiation = sheltered ? 0 : gameCave_radiation(state, astro);
    if (suit.radiation >= SURVIVAL.radiationHurts && tick % Math.max(20, 200 - suit.radiation * 20) === 0) gameRules_damage(state, astro, 1, 0);
  }
}

/** Aboard the crew ship with its life support working. */
function gameSurvival_sheltered(state: GameState, astro: GameStateThing): boolean {
  if (astro.slot !== gameState_SLOT.aboard || astro.holder === 0) return false;
  const ship = state.things.get(astro.holder);
  return !!ship && thingTypes_get(ship.type).key === 'ship' && gameShipDevices_works(ship, 'lifeSupport');
}

function gameSurvival_breathe(state: GameState, astro: GameStateThing, suit: GameStateSuit, tick: number): void {
  // A tank unpacked into a hand still feeds the suit (it is on a hose).
  const tank = [gameState_SLOT.tank, gameState_SLOT.left, gameState_SLOT.right]
    .map((slot) => gameState_inSlot(state, astro.id, slot))
    .find((t) => t && thingTypes_get(t.type).key === 'tank');
  let breathing: boolean;
  if (suit.helmetOn) {
    const use = (tick % SURVIVAL.breathEvery === 0 ? 1 : 0) + (suit.suitBroken ? SURVIVAL.leakPerTick : 0);
    breathing = !!tank && tank.value > 0 && tank.health > 0;
    if (tank) tank.value = Math.max(0, tank.value - use);
  } else {
    breathing = gameLiquid_zone(state, astro).breathable || gameSuit_nearBreathableShip(state, astro);
  }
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
