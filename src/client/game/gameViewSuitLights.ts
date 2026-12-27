// @file What the lights on an astronaut's back tell, besides the tank's and the jetpack's own level: the suit's battery (on the pack) and whether its wearer is short of oxygen (on the tank). Drawn by renderSuitLights.
import { gameAlarm_air } from './gameAlarm';
import { gameOxygen_tank } from './gameOxygen';
import type { GameState, GameStateThing } from './gameState';
import { gameState_SLOT } from './gameState';
import { gameWorld_FULL } from './gameWorld';
import { thingTypes_get } from './thingTypes';

export interface GameViewSuitLights {
  /** Tanks: whoever breathes from it is short of oxygen. */
  low: boolean;
  /** Worn jetpacks and backpacks: battery left in the suit, 0..100 (full for people whose suit is not counted); 0 when nobody wears them. */
  battery: number;
}

export function gameViewSuitLights_of(state: GameState, thing: GameStateThing): GameViewSuitLights {
  const { key } = thingTypes_get(thing.type);
  if (key === 'tank') return { low: gameViewSuitLights_low(state, thing), battery: 0 };
  return { low: false, battery: key === 'jetpack' || key === 'backpack' ? gameViewSuitLights_battery(state, thing) : 0 };
}

function gameViewSuitLights_low(state: GameState, tank: GameStateThing): boolean {
  const who = state.things.get(tank.holder);
  return !!who && thingTypes_get(who.type).key === 'astronaut' && gameOxygen_tank(state, who) === tank && gameAlarm_air(state, who);
}

function gameViewSuitLights_battery(state: GameState, pack: GameStateThing): number {
  if (pack.slot !== gameState_SLOT.jetpack && pack.slot !== gameState_SLOT.backpack) return 0;
  const suit = state.suits.get(pack.holder);
  return suit ? Math.ceil((suit.battery * 100) / gameWorld_FULL.battery) : 100;
}
