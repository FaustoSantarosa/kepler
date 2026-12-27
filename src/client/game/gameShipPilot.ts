// @file Who drives a ship: of the players in it, the one who got in first (user 2026-12-26). When they get out or die, the next one who did.
import type { GameState, GameStatePlayer, GameStateThing } from './gameState';
import { gameState_SLOT } from './gameState';

/** The player in that ship since longest (suit.boarded; those who began the flight in it together: in seat order); none: no player is in it. */
export function gameShipPilot_of(state: GameState, ship: GameStateThing): GameStatePlayer | undefined {
  let first: GameStatePlayer | undefined;
  let since = Infinity;
  for (const player of state.players.values()) {
    const astro = state.things.get(player.thingId);
    if (!astro || astro.holder !== ship.id || astro.slot !== gameState_SLOT.aboard || astro.health <= 0) continue;
    const boarded = state.suits.get(astro.id)?.boarded ?? 0;
    if (boarded < since) [first, since] = [player, boarded];
  }
  return first;
}
