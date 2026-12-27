// @file The crew's NPC mates (?npc=<n>): stay with the players, help them, look after themselves at the ship, and fly with them.
//
// They think like every other being (lifeMind) with their own needs on top. Their suits run the same survival rules as
// the players' (gameSurvival), and their death ends the game too. At the crew ship (aboard, or right beside it while its life support works)
// they eat from its stores (their batteries and tanks fill like the players', gameSurvival). They get in when a player is in the landed ship and
// they are near, never without one, and jump down a while after a landing (gameShipFollow, decision 0104); they never fly it. They cannot turn on the crew (their own group has no opinion of itself).
import type { GameState, GameStateThing } from './gameState';
import { gameState_at, gameState_event } from './gameState';
import { gameConversation_holds } from './gameConversation';
import { gameCrew_isPlayer, gameCrew_list } from './gameCrew';
import { gameEvents_KIND } from './gameEvents';
import { gameFlare_caller } from './gameFlare';
import { gameLiquid_zone } from './gameLiquid';
import { gameRandom_PURPOSE, gameRandom_below } from './gameRandom';
import { gameRules_removeThing } from './gameRules';
import { gameShip_find } from './gameShip';
import { gameShipFollow_in, gameShipFollow_near, gameShipFollow_out } from './gameShipFollow';
import { gameShipDoor_ask, gameShipDoor_board } from './gameShipDoor';
import { gameShipDevices_works } from './gameShipDevices';
import { gameOxygen_tank } from './gameOxygen';
import { gameSuit_FEEDING_PER_POINT } from './gameSuit';
import { gameWorld_FULL } from './gameWorld';
import { hexGrid_ring } from './hexGrid';
import { lifeHumans_TUNING, lifeHumans_helpOptions, lifeHumans_phrase, lifeHumans_share } from './lifeHumans';
import { lifeMind_ACTION, lifeMind_acts, lifeMind_beings, lifeMind_best, lifeMind_hops, lifeMind_nearest, lifeMind_of, lifeMind_perform, lifeMind_social, lifeMind_walk } from './lifeMind';
import config from './lifeNpc.config.json';
import { lifeOpinion_group } from './lifeOpinion';
import type { LifePartsLoose } from './lifeParts';
import { lifeParts_do, lifeParts_loose, lifeParts_options } from './lifeParts';
import { gameSuitBroken_held } from './gameSuitBroken';
import { lifeSleep_wake } from './lifeSleep';
import { thingTypes_get } from './thingTypes';

/**
 * Numbers in lifeNpc.config.json, `mates` (NPC lab). refill = food per act at the ship. Below `hungry`
 * food it goes to eat (loose food within foodRings, else the ship's stores). It walks to a player farther than followHops.
 * With a player in the landed ship, mates near come first of all and step in from stepIn; near and out again: `ship` (gameShipFollow). Following scores followBase + 2 per hop, at most followMost.
 */
const TUNING = config.mates;

export function lifeCrew_tick(state: GameState): void {
  let beings: GameStateThing[] | null = null;
  let parts: LifePartsLoose | null = null;
  for (const mate of gameCrew_list(state)) {
    if (mate.body !== state.here || mate.health <= 0 || gameCrew_isPlayer(state, mate.id)) continue;
    const mind = lifeMind_of(state, mate);
    if (!mind || !lifeMind_acts(state, mate, mind)) continue;
    lifeCrew_refill(state, mate);
    const suit = state.suits.get(mate.id);
    const caller = gameFlare_caller(state, mate);
    const ship = mate.holder !== 0 ? state.things.get(mate.holder) : undefined;
    const out = !!ship && gameShipFollow_out(state, ship);
    if (caller || out) lifeSleep_wake(mate); // a flare: everyone comes; the ship has landed: everyone out
    if (mate.asleep || mate.exchange !== 0 || suit?.immobile || suit?.passage || gameConversation_holds(state, mate) || gameSuitBroken_held(state, mate)) continue; // asleep, helpless, in the ship's door, talked to, or having its suit mended
    if (mate.holder !== 0) lifeCrew_aboard(state, mate, caller, out);
    else lifeCrew_act(state, mate, caller, (beings ??= lifeMind_beings(state)), (parts ??= lifeParts_loose(state)));
  }
}

/** The landed crew ship on this planet. */
function lifeCrew_ship(state: GameState, mate: GameStateThing): GameStateThing | undefined {
  const ship = gameShip_find(state);
  return ship && ship.body === mate.body && state.header.shipMode === 0 ? ship : undefined;
}

/** Eats from the crew ship's stores (its tank and battery fill like a player's, gameSurvival). */
function lifeCrew_refill(state: GameState, mate: GameStateThing): void {
  const suit = state.suits.get(mate.id);
  const ship = gameShip_find(state);
  if (!suit || !ship) return;
  const atShip = gameShipDevices_works(ship, 'lifeSupport')
    && (mate.holder === ship.id || (mate.layer === 1 && hexGrid_ring(state.grid, mate.cell, 1).some((c) => gameState_at(state, 1, c).includes(ship.id))));
  if (!atShip) return;
  suit.feeding = Math.min(gameWorld_FULL.feeding, suit.feeding + TUNING.refill);
}

/** Inside the ship: out when it is time, or to help whoever fired a flare. */
function lifeCrew_aboard(state: GameState, mate: GameStateThing, caller: GameStateThing | undefined, out: boolean): void {
  if (out || (caller && lifeCrew_canShare(state, mate, caller))) gameShipDoor_ask(state, mate);
}

/** Whether both would have enough after sharing (lifeHumans_helpOptions). */
function lifeCrew_canShare(state: GameState, mate: GameStateThing, other: GameStateThing): boolean {
  const lifeCrew_air = (who: GameStateThing) => gameOxygen_tank(state, who)?.value ?? 0;
  return lifeHumans_helpOptions(lifeCrew_air(mate), lifeCrew_air(other), { thing: other, hops: 1 }).length > 0;
}

function lifeCrew_act(state: GameState, mate: GameStateThing, caller: GameStateThing | undefined, beings: readonly GameStateThing[], parts: LifePartsLoose): void {
  const A = lifeMind_ACTION;
  const S = TUNING.scores;
  const mind = lifeMind_of(state, mate);
  const suit = state.suits.get(mate.id);
  if (!mind || !suit) return;
  const options = lifeMind_social(state, mate, mind, beings);
  const mine = gameOxygen_tank(state, mate)?.value ?? 0;
  const ship = lifeCrew_ship(state, mate);
  const answers = !!caller && lifeCrew_canShare(state, mate, caller);
  if (ship && mate.layer === 1) {
    if (mine < lifeHumans_TUNING.lowOxygen && !gameLiquid_zone(state, mate).breathable) options.push({ action: A.home, score: S.homeForAir, to: ship });
    if (suit.feeding < TUNING.hungry) options.push({ action: A.home, score: S.homeForFood, to: ship });
    if (mate.health * 2 < thingTypes_get(mate.type).maxHealth) options.push({ action: A.home, score: S.homeHurt, to: ship }); // badly hurt: stays by the ship
    // Not while it answers a flare: it would climb in and leap out again in turns.
    if (!answers && gameShipFollow_in(state, ship) && gameShipFollow_near(state, mate, ship)) options.push({ action: A.board, score: S.boardWithPlayer, to: ship });
  }
  const food = suit.feeding < TUNING.hungry ? lifeCrew_food(state, mate) : undefined;
  if (food) options.push({ action: A.forage, score: S.forage, to: food });
  // A flare calls from anywhere on the CB (on foot: not across a cave's hole), before all but its own lack of air.
  if (answers && caller.layer === mate.layer) {
    options.push({ action: lifeMind_hops(state, mate.cell, caller.cell) <= 1 ? A.help : A.approach, score: S.flare, to: caller });
  }
  const low = lifeMind_nearest(state, mate, beings, 8, (other) => lifeOpinion_group(other) === 0 && (gameOxygen_tank(state, other)?.value ?? 0) < lifeHumans_TUNING.lowOxygen);
  if (low) options.push(...lifeHumans_helpOptions(mine, gameOxygen_tank(state, low.thing)?.value ?? 0, low));
  const player = lifeMind_nearest(state, mate, beings, Infinity, (other) => gameCrew_isPlayer(state, other.id));
  if (player && player.hops > TUNING.followHops) options.push({ action: A.follow, score: Math.min(S.followMost, S.followBase + player.hops * 2), to: player.thing });

  options.push(...lifeParts_options(state, mate, parts));
  const best = lifeMind_best(options);
  if (!lifeMind_perform(state, mate, mind, best) && !lifeParts_do(state, mate, mind, best) && best.to) {
    if (best.action === A.help) lifeHumans_share(state, mate, best.to);
    else if (best.action === A.board && lifeMind_hops(state, mate.cell, best.to.cell) <= TUNING.stepIn) gameShipDoor_board(state, mate, best.to);
    else if (best.action === A.forage && lifeMind_hops(state, mate.cell, best.to.cell) <= 1) lifeCrew_eat(state, mate, best.to);
    else lifeMind_walk(state, mate, mind, best.to.cell);
  }
  // Over the comm, never in a bubble: unasked, only when it matters (short of oxygen, or helping).
  const matters = best.action === A.help || best.action === A.attack || mine < lifeHumans_TUNING.lowOxygen;
  if (matters && player && gameRandom_below(12, state.header.seed, state.header.tick, mate.id + 11, gameRandom_PURPOSE.behavior) === 0) {
    gameState_event(state, gameEvents_KIND.comm, mate.id, lifeHumans_phrase(state, mate, best.action, mine));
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
