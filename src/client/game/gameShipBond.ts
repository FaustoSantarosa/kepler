// @file An alien truly bonded with the crew goes along in the crew ship: it floats in right after the player it follows, and out again when that player gets out (decision 0116).
//
// Bonded: it feels `bondAbove` or more for the crew (lifeOpinion_felt), above what makes it follow them around. One for each
// player: one brought to this CB, else the one following them, else the nearest within `bondRings` of the hull. Only animals and people that get about on
// land or in the air. Like a robot (gameRobotShip): alien.called below 0 = the ticks left of its way through the door (first it
// waits for its player to be through), aboard it is held by the ship (gameState_SLOT.aboard) and does nothing. alien.target =
// its player's astronaut. On another CB it lives as any animal brought there: it gets hungry, and may die.
import { config_SHIP_DOOR } from '../../shared/config';
import { gameConversation_holds } from './gameConversation';
import { gameEvents_KIND } from './gameEvents';
import { gameRobotShip_put } from './gameRobotShip';
import { gameShipFollow_near } from './gameShipFollow';
import type { GameState, GameStateThing } from './gameState';
import { gameState_SLOT, gameState_event, gameState_setHolder } from './gameState';
import { hexGrid_distance2 } from './hexGrid';
import { lifeMind_ACTION } from './lifeMind';
import config from './lifeNpc.config.json';
import { lifeOpinion_felt } from './lifeOpinion';
import { lifeRelations_species } from './lifeRelations';
import { thingTypes_get, thingTypes_isGenerated } from './thingTypes';

const TUNING = config.ship;

/** An animal or alien person, alive. */
function gameShipBond_isAlien(thing: GameStateThing): boolean {
  return thing.health > 0 && thingTypes_isGenerated(thing.type) && !thingTypes_get(thing.type).tied;
}

/** The aliens inside a ship, those still in its door too. */
export function gameShipBond_aboard(state: GameState, ship: GameStateThing): GameStateThing[] {
  return [...state.things.values()].filter((t) => t.holder === ship.id && t.slot === gameState_SLOT.aboard && gameShipBond_isAlien(t));
}

/** Whether it would go along with a player now. */
function gameShipBond_would(state: GameState, alien: GameStateThing, ship: GameStateThing): boolean {
  if (!gameShipBond_isAlien(alien) || alien.asleep || alien.flight > 0 || alien.called !== 0 || !gameShipFollow_near(state, alien, ship, TUNING.bondRings)) return false;
  if (alien.action === lifeMind_ACTION.flee || alien.action === lifeMind_ACTION.attack) return false;
  return lifeOpinion_felt(state, alien, 0) >= TUNING.bondAbove && lifeRelations_species(state, alien)?.habitat !== 'sea' && !gameConversation_holds(state, alien);
}

/** Away from the CB of its species: it came along before, and is not left behind for a native. */
function gameShipBond_abroad(state: GameState, alien: GameStateThing): boolean {
  return lifeRelations_species(state, alien)?.home !== alien.body - 1;
}

/** The one that goes with a player who is getting in: whoever came along to this CB first, then who follows them, then the nearest. */
function gameShipBond_pick(state: GameState, astro: GameStateThing, ship: GameStateThing): GameStateThing | undefined {
  let best: { alien: GameStateThing; far: number } | undefined;
  for (const alien of state.things.values()) {
    if (!gameShipBond_would(state, alien, ship)) continue;
    const follows = alien.action === lifeMind_ACTION.follow && alien.target === astro.id;
    const far = hexGrid_distance2(state.grid, alien.cell, ship.cell) + (gameShipBond_abroad(state, alien) ? 0 : follows ? 1e9 : 2e9);
    if (!best || far < best.far) best = { alien, far };
  }
  return best?.alien;
}

/** Whether an alien is in the ship's door. */
export function gameShipBond_busy(state: GameState, ship: GameStateThing): boolean {
  for (const t of state.things.values()) if (t.called < 0 && t.body === ship.body && gameShipBond_isAlien(t)) return true;
  return false;
}

/** Once per tick, on the crew ship's CB. Returns whether any needs the door open. */
export function gameShipBond_tick(state: GameState, ship: GameStateThing, landed: boolean): boolean {
  let wanted = false;
  for (const alien of state.things.values()) {
    if (alien.called >= 0 || alien.body !== ship.body || !gameShipBond_isAlien(alien)) continue;
    alien.called = landed ? alien.called + 1 : 0;
    wanted ||= alien.called < 0;
  }
  if (!landed) return false;
  const aboard = gameShipBond_aboard(state, ship);
  for (const player of state.players.values()) {
    const astro = state.things.get(player.thingId);
    const suit = state.suits.get(player.thingId);
    // Only while they climb in: whoever comes by later was not following them.
    if (!astro || !suit || astro.holder !== ship.id || suit.passage <= 0 || aboard.some((alien) => alien.target === astro.id)) continue;
    const alien = gameShipBond_pick(state, astro, ship);
    if (!alien) continue;
    gameState_setHolder(state, alien, ship.id, gameState_SLOT.aboard, ship.cell);
    Object.assign(alien, { called: -(Math.max(suit.passage, config_SHIP_DOOR.openTicks - ship.door) + config_SHIP_DOOR.hoverTicks), action: lifeMind_ACTION.follow, target: astro.id, following: 0 });
    gameState_event(state, gameEvents_KIND.board, alien.id, ship.id);
    wanted = true;
  }
  for (const alien of aboard) {
    const astro = state.things.get(alien.target);
    if (alien.called < 0 || (astro && astro.health > 0 && astro.holder === ship.id)) continue;
    wanted = true;
    // Down beside its player, or it would lose them from sight.
    if (ship.door < config_SHIP_DOOR.openTicks || !gameRobotShip_put(state, alien, ship, astro?.body === ship.body ? astro.cell : ship.cell)) continue;
    alien.called = -config_SHIP_DOOR.hoverTicks;
    gameState_event(state, gameEvents_KIND.leave, alien.id, ship.id);
  }
  return wanted;
}
