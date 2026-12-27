// @file One game tick (host only): players' keys -> controls and walking, gravity, survival, then remember the keys.
//
// Fixed order, so every browser that replays the same keys gets the same state: planets in body order (only those
// with a crew member on them, gamePlanets), and on each one players in seat order, then things in id order.
import type { GameState, GameStateThing } from './gameState';
import { gameCaveExit_push, gameCaveExit_top } from './gameCaveExit';
import { gameControls_apply } from './gameControls';
import { gameEvents_KIND } from './gameEvents';
import { gameMove_fall, gameMove_hop, gameMove_walk } from './gameMove';
import { gamePush_collide, gamePush_tick } from './gamePush';
import { gameDome_control, gameDome_is } from './gameDome';
import { gameOxygen_tick } from './gameOxygen';
import { gameFlare_tick } from './gameFlare';
import { gameFruit_tick } from './gameFruit';
import { gameHands_hit } from './gameHands';
import { hexGrid_closestSlot } from './hexGrid';
import { thingTypes_get } from './thingTypes';
import { gameRules_damage, gameRules_tryFusion } from './gameRules';
import { gameState_SLOT, gameState_at, gameState_blocked, gameState_event, gameState_groundAt } from './gameState';
import { gameShip_control, gameShip_tick } from './gameShip';
import { gameShipDoor_started, gameShipDoor_tick } from './gameShipDoor';
import { gameRobot_tick } from './gameRobot';
import { lifeBrain_hovers, lifeBrain_tick } from './lifeBrain';
import { lifeCrew_tick } from './lifeCrew';
import { lifeHumans_tick } from './lifeHumans';
import { lifePack_tick } from './lifePack';
import { lifeRobots_tick } from './lifeRobots';
import { lifeSleep_tick } from './lifeSleep';
import { gameNature_tick } from './gameNature';
import { gameImmortal_tick } from './gameImmortal';
import { gameArrival_tick } from './gameArrival';
import { gameStory_tick } from './gameStory';
import { gameWeather_tick } from './gameWeather';
import { gameTalk_control } from './gameTalk';
import { gameSuitBroken_held } from './gameSuitBroken';
import { gameSurvival_tick } from './gameSurvival';
import { gameLiquid_burn } from './gameLiquid';
import { gameMusic_count, gameMusic_tick } from './gameMusic';
import { gameInfinite_tick } from './gameInfinite';
import { gameIntro_tick } from './gameIntro';
import { gamePause_tick } from './gamePause';
import { gamePlanets_enter, gamePlanets_simulated } from './gamePlanets';

/** Landing faster than this (z units per tick) hurts. */
const FALL_HURT_SPEED = 22;

export function gameStep_tick(state: GameState): void {
  const from = state.events.length;
  gameStep_run(state);
  gameMusic_tick(state, from); // also while paused or over: the radio plays on
}

function gameStep_run(state: GameState): void {
  state.header.tick++;
  if (state.header.gameOver) return; // frozen: the end stays on screen
  if (gamePause_tick(state) || gameIntro_tick(state)) return;
  state.header.activeTicks++;
  gameMusic_count(state);

  const planets = gamePlanets_simulated(state);
  for (const body of planets) {
    gamePlanets_enter(state, body);
    gamePush_tick(state); // pushes from last tick's collisions, before anyone walks
    gameStep_players(state);
  }
  for (const player of state.players.values()) player.prevKeys = player.keys;
  gameShipDoor_tick(state);
  gameShip_tick(state); // may land the ship on another planet: that one is simulated from now on
  for (const body of gamePlanets_simulated(state)) {
    gamePlanets_enter(state, body);
    gameStep_planet(state);
  }
  gameNature_tick(state);
  gameArrival_tick(state);
  gameImmortal_tick(state);
  gameStory_tick(state);
  gameInfinite_tick(state); // test flag ?infinite
}

/** Keys of the players on the entered planet. */
function gameStep_players(state: GameState): void {
  for (const player of state.players.values()) {
    const thing = state.things.get(player.thingId);
    if (!thing || thing.body !== state.here) continue;
    const ship = thing && thing.holder !== 0 ? state.things.get(thing.holder) : undefined;
    if (thing && ship && thing.health > 0 && thing.slot === gameState_SLOT.aboard) {
      if (gameDome_is(ship)) gameDome_control(state, player, thing, ship);
      else gameShip_control(state, player, thing, ship);
    } else if (thing && thing.health > 0) {
      const suit = state.suits.get(thing.id);
      const talking = !!suit && gameTalk_control(state, player, thing, suit); // it stands still, its keys are the conversation's
      const canAct = !talking && (!suit || (suit.immobile === 0 && suit.passage === 0)) && !thing.asleep && thing.exchange === 0;
      if (suit && canAct) gameShipDoor_started(suit, player.keys);
      const held = gameSuitBroken_held(state, thing); // a robot mends its suit
      gameControls_apply(state, player, thing, canAct, held);
      const exitTop = suit && canAct ? gameCaveExit_top(state, thing, suit) : null;
      // Turn only (Q/E): held still, ducked, or rising out of a cave and still below the ground round the hole (a hop would land on the rim).
      gameMove_walk(state, thing, player.keys, canAct, suit, !!suit && (held || suit.ducking !== 0 || (exitTop !== null && thing.z < exitTop)));
      if (suit && exitTop !== null) gameCaveExit_push(state, thing, suit, player.keys, exitTop);
    }
  }
}

/** Everything else on the entered planet: life, other humans, the robot, thrown and falling things, survival. */
function gameStep_planet(state: GameState): void {
  const gravity = state.header.tick % state.planet.gravityEvery === 0 ? state.planet.gravity : 0;
  gameOxygen_tick(state);
  lifeBrain_tick(state);
  lifeHumans_tick(state);
  lifeCrew_tick(state);
  lifePack_tick(state);
  lifeSleep_tick(state);
  gameRobot_tick(state);
  lifeRobots_tick(state);

  for (const thing of [...state.things.values()]) {
    if (thing.holder !== 0 || thing.body !== state.here || !state.things.has(thing.id)) continue;
    if (state.header.shipMode === 1 && thingTypes_get(thing.type).key === 'ship') continue; // flying: gameShip moves it
    if (thing.flight > 0) gameStep_fly(state, thing);
    if (!state.things.has(thing.id) || lifeBrain_hovers(state, thing)) continue;
    const impact = gameMove_fall(state, thing, gravity);
    if (impact > 0) {
      gameState_event(state, gameEvents_KIND.land, thing.id, impact);
      if (impact > FALL_HURT_SPEED) gameRules_damage(state, thing, Math.floor((impact - FALL_HURT_SPEED) / 4) + 1, 0);
      if (state.things.has(thing.id)) gameRules_tryFusion(state, thing);
    }
  }

  gameLiquid_burn(state);
  gameWeather_tick(state);
  gameSurvival_tick(state);
  gameFlare_tick(state);
  gameFruit_tick(state);
}

/** A thrown thing moves one cell a tick along its facing; hitting something stops it and hurts what it hit. */
function gameStep_fly(state: GameState, thing: GameStateThing): void {
  const grid = state.grid;
  const slot = hexGrid_closestSlot(grid, thing.cell, thing.facing, thing.parity);
  const next = grid.neighbors[thing.cell * 6 + slot];
  const wall = gameState_groundAt(state, thing.layer, next, thing.id) > thing.z;
  if (wall || gameState_blocked(state, thing.layer, next, thing.id)) {
    const victim = gameState_at(state, thing.layer, next)
      .map((id) => state.things.get(id))
      .find((t) => t && !thingTypes_get(t.type).standable);
    const thrower = state.things.get(thing.thrower);
    if (victim) {
      if (thrower) gameHands_hit(state, thrower, victim, thingTypes_get(thing.type).hitDamage);
      else gameRules_damage(state, victim, thingTypes_get(thing.type).hitDamage, 0);
    }
    // And pushes what it hit when at least as heavy (to confirm after testing: damage + push both).
    if (state.things.has(thing.id)) gamePush_collide(state, thing, slot, thing.facing);
    thing.flight = 0;
    return;
  }
  gameMove_hop(state, thing, thing.facing);
  thing.flight--;
}
