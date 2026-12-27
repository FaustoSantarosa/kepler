// @file How badly an astronaut is doing, decided in one place for the HUD, the 3D view and the flare: health good, warning or hurt; short of oxygen or not.
//
// Shares in percent, `astronauts.alarm` in lifeNpc.config.json (NPC lab): health at or under `warn` and `hurt`, the tank
// under `air` (the flare is ready again over `airAgain`, gameFlare). Only astronauts: a robot loses parts, not health.
import { gameOxygen_tank } from './gameOxygen';
import type { GameState, GameStateThing } from './gameState';
import { gameWorld_FULL } from './gameWorld';
import config from './lifeNpc.config.json';
import { thingTypes_get } from './thingTypes';

/** '' = fine, air = short of oxygen, hurt = low on health (whatever its oxygen). */
export type GameAlarmKind = '' | 'air' | 'hurt';
export type GameAlarmHealth = 'good' | 'warn' | 'hurt';

const T = config.astronauts.alarm;

export function gameAlarm_health(thing: GameStateThing): GameAlarmHealth {
  const share = thing.health * 100;
  const { maxHealth } = thingTypes_get(thing.type);
  return share <= maxHealth * T.hurt ? 'hurt' : share <= maxHealth * T.warn ? 'warn' : 'good';
}

export function gameAlarm_of(state: GameState, thing: GameStateThing): GameAlarmKind {
  if (thingTypes_get(thing.type).key !== 'astronaut') return '';
  if (gameAlarm_health(thing) === 'hurt') return 'hurt';
  return gameAlarm_air(state, thing) ? 'air' : '';
}

/** Short of oxygen, hurt or not: the tank it breathes from is nearly empty. */
export function gameAlarm_air(state: GameState, thing: GameStateThing): boolean {
  const tank = gameOxygen_tank(state, thing);
  return !!tank && tank.value * 100 < gameWorld_FULL.oxygen * T.air;
}
