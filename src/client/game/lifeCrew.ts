// @file The crew's NPC mates (?npc=<n>): stay with the players, help them, look after themselves at the ship, and fly with them.
//
// They think like every other being (lifeMind) with their own needs on top. Their suits run the same survival rules as
// the players' (gameSurvival), and their death ends the game too. At the crew ship (aboard, or right beside it while its life support works)
// they refill tank, suit battery and food from its stores. They board when a player is aboard the landed ship and they are near, or to rest; they
// never fly it. They cannot turn on the crew (their own group has no opinion of itself).
import type { GameState, GameStateThing } from './gameState';
import { gameState_SLOT, gameState_at, gameState_event, gameState_inSlot } from './gameState';
import { gameCrew_isPlayer, gameCrew_list } from './gameCrew';
import { gameEvents_KIND } from './gameEvents';
import { gameLiquid_zone } from './gameLiquid';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import { gameRules_removeThing } from './gameRules';
import { gameShip_board, gameShip_find, gameShip_leave } from './gameShip';
import { gameShipDevices_works } from './gameShipDevices';
import { gameSuit_FEEDING_PER_POINT } from './gameSuit';
import { gameWorld_FULL } from './gameWorld';
import { hexGrid_ring } from './hexGrid';
import { lifeHumans_TUNING, lifeHumans_helpOptions, lifeHumans_phrase, lifeHumans_share } from './lifeHumans';
import { lifeMind_ACTION, lifeMind_acts, lifeMind_beings, lifeMind_best, lifeMind_hops, lifeMind_nearest, lifeMind_of, lifeMind_perform, lifeMind_social, lifeMind_walk } from './lifeMind';
import { lifeOpinion_group } from './lifeOpinion';
import { lifeSleep_TUNING } from './lifeSleep';
import { thingTypes_get } from './thingTypes';

const TUNING = {
  /** Refilled per act at the ship: tank, suit battery, food. */
  refill: 120,
  /** Food below which it goes to eat (loose food within foodRings, else the ship's stores). */
  hungry: 2500,
  foodRings: 6,
  /** They walk to a player farther than this. */
  followHops: 3,
  /** A player aboard the landed ship: mates within these rings come too; they step in from this close. */
  boardRings: 16,
  stepIn: 3,
  /** Aboard with no player: out again once this rested. */
  rested: 300,
} as const;

export function lifeCrew_tick(state: GameState): void {
  let beings: GameStateThing[] | null = null;
  for (const mate of gameCrew_list(state)) {
    if (mate.body !== state.here || mate.health <= 0 || gameCrew_isPlayer(state, mate.id)) continue;
    const mind = lifeMind_of(state, mate);
    if (!mind || !lifeMind_acts(state, mate, mind)) continue;
    lifeCrew_refill(state, mate);
    if (mate.asleep || state.suits.get(mate.id)?.immobile) continue;
    if (mate.holder !== 0) lifeCrew_aboard(state, mate);
    else lifeCrew_act(state, mate, (beings ??= lifeMind_beings(state)));
  }
}

/** The landed crew ship on this planet. */
function lifeCrew_ship(state: GameState, mate: GameStateThing): GameStateThing | undefined {
  const ship = gameShip_find(state);
  return ship && ship.body === mate.body && state.header.shipMode === 0 ? ship : undefined;
}

/** Fills up from the crew ship's stores; the tank also from breathable air. */
function lifeCrew_refill(state: GameState, mate: GameStateThing): void {
  const suit = state.suits.get(mate.id);
  const ship = gameShip_find(state);
  if (!suit || !ship) return;
  const atShip = gameShipDevices_works(ship, 'lifeSupport')
    && (mate.holder === ship.id || (mate.layer === 1 && hexGrid_ring(state.grid, mate.cell, 1).some((c) => gameState_at(state, 1, c).includes(ship.id))));
  const tank = gameState_inSlot(state, mate.id, gameState_SLOT.tank);
  if (tank && (atShip || (mate.holder === 0 && gameLiquid_zone(state, mate).breathable))) tank.value = Math.min(gameWorld_FULL.oxygen, tank.value + TUNING.refill);
  if (!atShip) return;
  suit.feeding = Math.min(gameWorld_FULL.feeding, suit.feeding + TUNING.refill);
  suit.battery = Math.min(gameWorld_FULL.battery, suit.battery + TUNING.refill);
}

/** Inside the ship: stays while a player is, while badly hurt, or until rested. */
function lifeCrew_aboard(state: GameState, mate: GameStateThing): void {
  const ship = state.things.get(mate.holder);
  if (!ship || state.header.shipMode !== 0 || lifeCrew_playerAboard(state, ship)) return;
  if (mate.tired <= TUNING.rested && mate.health * 2 >= thingTypes_get(mate.type).maxHealth) gameShip_leave(state, mate, ship);
}

function lifeCrew_playerAboard(state: GameState, ship: GameStateThing): boolean {
  for (const player of state.players.values()) {
    const astro = state.things.get(player.thingId);
    if (astro && astro.health > 0 && astro.holder === ship.id && astro.slot === gameState_SLOT.aboard) return true;
  }
  return false;
}

function lifeCrew_act(state: GameState, mate: GameStateThing, beings: readonly GameStateThing[]): void {
  const A = lifeMind_ACTION;
  const mind = lifeMind_of(state, mate);
  const suit = state.suits.get(mate.id);
  if (!mind || !suit) return;
  const options = lifeMind_social(state, mate, mind, beings);
  const mine = gameState_inSlot(state, mate.id, gameState_SLOT.tank)?.value ?? 0;
  const ship = lifeCrew_ship(state, mate);
  if (ship && mate.layer === 1) {
    if (mine < lifeHumans_TUNING.lowOxygen && !gameLiquid_zone(state, mate).breathable) options.push({ action: A.home, score: 80, to: ship });
    if (suit.feeding < TUNING.hungry) options.push({ action: A.home, score: 50, to: ship });
    if (mate.health * 2 < thingTypes_get(mate.type).maxHealth) options.push({ action: A.board, score: 70, to: ship }); // badly hurt: out of harm's way
    if (mate.tired >= lifeSleep_TUNING.slow) options.push({ action: A.board, score: 48, to: ship });
    if (lifeCrew_playerAboard(state, ship) && lifeMind_hops(state, mate.cell, ship.cell) <= TUNING.boardRings) options.push({ action: A.board, score: 65, to: ship });
  }
  const food = suit.feeding < TUNING.hungry ? lifeCrew_food(state, mate) : undefined;
  if (food) options.push({ action: A.forage, score: 55, to: food });
  const low = lifeMind_nearest(state, mate, beings, 8, (other) => lifeOpinion_group(other) === 0 && (gameState_inSlot(state, other.id, gameState_SLOT.tank)?.value ?? 0) < lifeHumans_TUNING.lowOxygen);
  if (low) options.push(...lifeHumans_helpOptions(mine, gameState_inSlot(state, low.thing.id, gameState_SLOT.tank)?.value ?? 0, low));
  const player = lifeMind_nearest(state, mate, beings, Infinity, (other) => gameCrew_isPlayer(state, other.id));
  if (player && player.hops > TUNING.followHops) options.push({ action: A.follow, score: Math.min(45, 20 + player.hops * 2), to: player.thing });

  const best = lifeMind_best(options);
  if (!lifeMind_perform(state, mate, mind, best) && best.to) {
    if (best.action === A.help) lifeHumans_share(state, mate, best.to);
    else if (best.action === A.board && lifeMind_hops(state, mate.cell, best.to.cell) <= TUNING.stepIn) gameShip_board(state, mate, best.to);
    else if (best.action === A.forage && lifeMind_hops(state, mate.cell, best.to.cell) <= 1) lifeCrew_eat(state, mate, best.to);
    else lifeMind_walk(state, mate, mind, best.to.cell);
  }
  // Among friends they speak only when it matters: short of oxygen, or helping.
  const matters = best.action === A.help || best.action === A.attack || mine < lifeHumans_TUNING.lowOxygen;
  if (matters && player && player.hops <= lifeHumans_TUNING.talkRings && gameRandom_below(12, state.header.seed, state.header.tick, mate.id + 11, gameRandom_PURPOSE.behavior) === 0) {
    gameState_event(state, gameEvents_KIND.say, mate.id, lifeHumans_phrase(state, mate, best.action, mine));
  }
}

/** The nearest wholesome loose food lying around (not eggs: their parents mind). */
function lifeCrew_food(state: GameState, mate: GameStateThing): GameStateThing | undefined {
  for (const cell of hexGrid_ring(state.grid, mate.cell, TUNING.foodRings)) {
    for (const id of gameState_at(state, mate.layer, cell)) {
      const thing = state.things.get(id);
      const type = thingTypes_get(thing?.type ?? 0);
      if (thing && type.feeding > 0 && type.healing >= 0 && type.intelligence === 0 && type.key !== 'egg') return thing;
    }
  }
  return undefined;
}

function lifeCrew_eat(state: GameState, mate: GameStateThing, food: GameStateThing): void {
  lifeCrew_feed(state, mate, food.type);
  gameRules_removeThing(state, food.id);
}

/** Eats one of a food type, found or given (its helmet's hatch: it does not take it off). */
export function lifeCrew_feed(state: GameState, mate: GameStateThing, type: number): void {
  const suit = state.suits.get(mate.id);
  if (!suit) return;
  suit.feeding = Math.min(gameWorld_FULL.feeding, suit.feeding + thingTypes_get(type).feeding * gameSuit_FEEDING_PER_POINT);
  gameState_event(state, gameEvents_KIND.eat, mate.id, type);
}
