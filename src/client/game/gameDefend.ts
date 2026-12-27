// @file Who a player defends from: the creature that hurt them last, for a few seconds, while it is beside them. Defending goes before any other action (gameActions, "defend").
import { config_DEFEND_TICKS } from '../../shared/config';
import type { GameState, GameStateThing } from './gameState';
import { gameState_at } from './gameState';
import { hexGrid_ring } from './hexGrid';
import { thingTypes_isGenerated } from './thingTypes';

/** `thing` lost health because of `byId`: a player remembers the creature that did it. */
export function gameDefend_hurt(state: GameState, thing: GameStateThing, byId: number): void {
  const suit = state.suits.get(thing.id);
  const by = state.things.get(byId);
  if (!suit || !by || !thingTypes_isGenerated(by.type) || ![...state.players.values()].some((p) => p.thingId === thing.id)) return;
  suit.foe = byId;
  suit.foeTick = state.header.tick;
}

/** The creature to defend from now, alive and beside the astronaut. */
export function gameDefend_foe(state: GameState, astro: GameStateThing): GameStateThing | undefined {
  const suit = state.suits.get(astro.id);
  if (!suit?.foe || state.header.tick - suit.foeTick > config_DEFEND_TICKS) return undefined;
  const foe = state.things.get(suit.foe);
  if (!foe || foe.health <= 0 || foe.holder !== 0 || foe.body !== astro.body || foe.layer !== astro.layer) return undefined;
  return hexGrid_ring(state.grid, astro.cell, 1).some((cell) => gameState_at(state, astro.layer, cell).includes(foe.id)) ? foe : undefined;
}
