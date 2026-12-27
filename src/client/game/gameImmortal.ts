// @file What the immortal of the history does to whoever comes near (user 2026-12-27, decision 0126): one that helps heals and gives air; one that kills strikes, until somebody has listened to it. It never takes the last of anybody's life: it plays.
//
// It is a record that speaks (gameTales) and cannot be hurt nor taken. thing.species, unused here, stays 0.
import { gameCrew_list } from './gameCrew';
import { gameEvents_KIND } from './gameEvents';
import { gamePast_chronicle } from './gamePast';
import { gameRules_damage } from './gameRules';
import type { GameState, GameStateThing } from './gameState';
import { gameState_event } from './gameState';
import { gameTales_told } from './gameTales';
import { gameWorld_FULL } from './gameWorld';
import { lifeMind_hops } from './lifeMind';
import { thingTypes_get, thingTypes_id } from './thingTypes';

const TUNING = {
  /** Ticks between two of its acts, helping and hurting, and how far each reaches (cells). */
  helpTicks: 40,
  helpRings: 3,
  strikeTicks: 100,
  strikeRings: 5,
  /** What it gives each time: health, and one part in this many of a full tank. */
  heals: 1,
  air: 10,
  /** What a strike takes, and the health under which it leaves one alone. */
  hurts: 2,
  spares: 5,
} as const;

export function gameImmortal_is(state: GameState, thing: GameStateThing): boolean {
  return thingTypes_get(thing.type).key === 'record' && gamePast_chronicle(state.system, state.past).tellers[thing.value]?.kind === 'immortal';
}

export function gameImmortal_tick(state: GameState): void {
  const { tick } = state.header;
  if (tick % TUNING.helpTicks !== 0 && tick % TUNING.strikeTicks !== 0) return;
  const type = thingTypes_id('record');
  for (const thing of [...state.things.values()]) {
    if (thing.type !== type || thing.body !== state.here || thing.holder !== 0 || !gameImmortal_is(state, thing)) continue;
    const kills = gamePast_chronicle(state.system, state.past).tellers[thing.value].who.facts.temper === 'kill';
    if (kills && tick % TUNING.strikeTicks === 0 && gameTales_told(state, thing.value) === 0) gameImmortal_strike(state, thing);
    if (!kills && tick % TUNING.helpTicks === 0) gameImmortal_help(state, thing);
  }
}

function gameImmortal_near(state: GameState, thing: GameStateThing, rings: number): GameStateThing[] {
  return gameCrew_list(state).filter((astro) => astro.health > 0 && astro.holder === 0 && astro.body === thing.body && astro.layer === thing.layer && lifeMind_hops(state, thing.cell, astro.cell) <= rings);
}

function gameImmortal_help(state: GameState, thing: GameStateThing): void {
  for (const astro of gameImmortal_near(state, thing, TUNING.helpRings)) {
    const suit = state.suits.get(astro.id);
    const { maxHealth } = thingTypes_get(astro.type);
    if (astro.health >= maxHealth && (!suit || suit.oxygen >= gameWorld_FULL.oxygen)) continue;
    astro.health = Math.min(maxHealth, astro.health + TUNING.heals);
    if (suit) suit.oxygen = Math.min(gameWorld_FULL.oxygen, suit.oxygen + Math.floor(gameWorld_FULL.oxygen / TUNING.air));
    gameState_event(state, gameEvents_KIND.magic, thing.id, astro.id);
  }
}

function gameImmortal_strike(state: GameState, thing: GameStateThing): void {
  const astro = gameImmortal_near(state, thing, TUNING.strikeRings).filter((a) => a.health > TUNING.spares).sort((a, b) => lifeMind_hops(state, thing.cell, a.cell) - lifeMind_hops(state, thing.cell, b.cell) || a.id - b.id)[0];
  if (!astro) return;
  gameState_event(state, gameEvents_KIND.magic, thing.id, astro.id);
  gameRules_damage(state, astro, TUNING.hurts, 0);
}
