// @file What a people asks for (user 2026-12-27, decision 0125): a material its own CB lacks, brought from another; whoever puts it in one of their hands gets their gift and all of them for friends.
//
// The request is the only line of an `errand` teller (gameClue); its thanks are a line after the last, never offered: once told
// (nature.told), the errand is done. Until then whoever is asked with nothing more to tell asks for it again (gameTalk).
import type { ChronicleTypesTeller } from '../story/chronicleTypes';
import { gameComposition_raw } from './gameComposition';
import { gameEvents_KIND } from './gameEvents';
import { gamePast_chronicle } from './gamePast';
import { gameRules_removeThing } from './gameRules';
import type { GameState, GameStateThing } from './gameState';
import { gameState_event, gameState_spawn } from './gameState';
import { gameTales_mine, gameTales_told } from './gameTales';
import { lifeOpinion_changeGroup, lifeOpinion_group } from './lifeOpinion';
import { thingTypes_get, thingTypes_id } from './thingTypes';

/** The line of the thanks. */
export const gameErrand_THANKS = 1;
/** How much better they all think of the crew. */
const BOND = 4;

/** What this one's people still waits for: its teller; -1 = nothing. */
export function gameErrand_open(state: GameState, thing: GameStateThing): number {
  if (thingTypes_get(thing.type).intelligence < 3) return -1;
  const { tellers } = gamePast_chronicle(state.system, state.past);
  return gameTales_mine(state, thing).find((i) => tellers[i].errand && gameTales_told(state, i) <= gameErrand_THANKS) ?? -1;
}

function gameErrand_teller(state: GameState, index: number): ChronicleTypesTeller | undefined {
  return gamePast_chronicle(state.system, state.past).tellers[index];
}

/** Whether this is what they asked for. */
export function gameErrand_takes(state: GameState, thing: GameStateThing, held: GameStateThing): boolean {
  const raw = gameComposition_raw(held);
  return !!raw && thing.health > 0 && !thing.asleep && gameErrand_teller(state, gameErrand_open(state, thing))?.errand?.ore === raw[0];
}

/** They take it, and give what they promised, into the same hand. */
export function gameErrand_receive(state: GameState, giver: GameStateThing, thing: GameStateThing, held: GameStateThing): void {
  const index = gameErrand_open(state, thing);
  const errand = gameErrand_teller(state, index)?.errand;
  if (!errand) return;
  const { slot } = held;
  gameState_event(state, gameEvents_KIND.give, held.id, giver.id, thing.id);
  gameRules_removeThing(state, held.id);
  gameState_spawn(state, thingTypes_id(errand.gift), giver.cell, { holder: giver.id, slot, layer: giver.layer, body: giver.body, prevOwner: thing.id });
  state.nature?.told.set(index, gameErrand_THANKS + 1);
  gameState_event(state, gameEvents_KIND.tell, thing.id, index, gameErrand_THANKS);
  lifeOpinion_changeGroup(state, lifeOpinion_group(thing), lifeOpinion_group(giver), BOND);
}
