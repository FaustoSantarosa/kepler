// @file Starts a flight's state: the world base from the seed (ground, generated types) and, for a new flight, its things and crew.
import type { PeerProtocolHeader } from '../../shared/peerProtocol';
import type { GameState } from './gameState';
import { gameState_create } from './gameState';
import { gameCrash_arrive, gameCrash_scarcity } from './gameCrash';
import { gameWorld_addAstronaut, gameWorld_populate } from './gameWorld';
import { gameShip_TUNING, gameShip_board, gameShip_find } from './gameShip';
import { gameShipFlight_TUNING } from './gameShipFlight';
import { gameRobot_place } from './gameRobot';
import { lifePlace_populate } from './lifePlace';
import { gameColony_populate } from './gameColony';
import { lifeSpecies_generate, lifeSpecies_register } from './lifeSpecies';
import { gamePlanets_enter } from './gamePlanets';
import { worldSystem_generate } from './worldSystem';

export interface GameSetupPlayer {
  id: string;
  name: string;
}

/** Everything that follows from the seed alone (never sent): the solar system, species (types), the landing planet's grid and ground. No things. */
export function gameSetup_base(header: Pick<PeerProtocolHeader, 'seed' | 'difficulty'> & Partial<Pick<PeerProtocolHeader, 'planetBody'>>): GameState {
  const system = worldSystem_generate(header.seed);
  const body = system.bodies[header.planetBody ? header.planetBody - 1 : system.landing] ?? system.bodies[system.landing];
  const state = gameState_create(header.seed, header.difficulty, body.size);
  state.header.planetBody = body.index + 1;
  state.system = system;
  state.species = lifeSpecies_generate(header.seed, system);
  lifeSpecies_register(state.species);
  gamePlanets_enter(state, body.index + 1);
  return state;
}

/** A brand-new flight: base + things + one astronaut per player (in seat order). */
export function gameSetup_new(seed: number, difficulty: number, players: GameSetupPlayer[], crewName: string): GameState {
  const state = gameSetup_base({ seed, difficulty });
  state.crewName = crewName;
  state.header.visited = 1 << state.system.landing;
  state.header.shipFuel = gameShip_TUNING.fuel;
  state.header.shipBattery = gameShipFlight_TUNING.battery;
  gameWorld_populate(state, gameCrash_scarcity(difficulty));
  gameRobot_place(state);
  lifePlace_populate(state);
  gameColony_populate(state);
  for (const player of players) gameWorld_addAstronaut(state, player.id, player.name);
  gameCrash_arrive(state);
  return state;
}

/** Test flag &aboard: every crew astronaut starts in the ship (L takes off). */
export function gameSetup_aboard(state: GameState): void {
  const ship = gameShip_find(state);
  if (!ship) return;
  for (const player of state.players.values()) {
    const astro = state.things.get(player.thingId);
    if (astro) gameShip_board(state, astro, ship);
  }
}
