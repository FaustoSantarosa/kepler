// @file Starts a flight's state: the world base from the seed (ground, generated types) and, for a new flight, its things and crew.
import type { PeerProtocolHeader } from '../../shared/peerProtocol';
import type { GameState } from './gameState';
import { gameState_create, gameState_groundAt, gameState_moveTo } from './gameState';
import { hexGrid_ring } from './hexGrid';
import { worldBodyGame_of } from './worldBodyGame';
import { gameCrash_arrive, gameCrash_scarcity } from './gameCrash';
import { gameCrew_MAX_NPC, gameCrew_list } from './gameCrew';
import { gameWorld_addAstronaut, gameWorld_addMate, gameWorld_populate } from './gameWorld';
import { gameShip_TUNING, gameShip_board, gameShip_find } from './gameShip';
import { gameShipFlight_TUNING } from './gameShipFlight';
import { gameRobot_place } from './gameRobot';
import { lifePlace_populate } from './lifePlace';
import { gameColony_populate } from './gameColony';
import { gameAliens_populate } from './gameAliens';
import { lifeSpecies_generate, lifeSpecies_register } from './lifeSpecies';
import { gamePlanets_enter } from './gamePlanets';
import { gameStoryPlan_of } from './gameStoryPlan';
import { worldSystemRoll_generate } from './worldSystemRoll';

export interface GameSetupPlayer {
  id: string;
  name: string;
}

/** Everything that follows from the seed alone (never sent): the solar system, species (types), the landing planet's grid and ground. No things. */
export function gameSetup_base(header: Pick<PeerProtocolHeader, 'seed' | 'difficulty'> & Partial<Pick<PeerProtocolHeader, 'planetBody'>>): GameState {
  const system = worldSystemRoll_generate(header.seed);
  const asked = header.planetBody ? system.bodies[header.planetBody - 1] : undefined;
  // A sun is no place to stand: the landing planet instead.
  const body = asked && asked.kind !== 'star' ? asked : system.bodies[system.landing];
  const state = gameState_create(header.seed, header.difficulty, body.size);
  state.header.planetBody = body.index + 1;
  state.system = system;
  state.species = lifeSpecies_generate(gameStoryPlan_of(state), system); // after the world: the story's biota
  lifeSpecies_register(state.species);
  gamePlanets_enter(state, body.index + 1);
  return state;
}

/**
 * A brand-new flight: base + things + one astronaut per player (in seat order). `body` (test flag &body): start on that
 * planet or moon (system index) instead of the landing planet; -1 = the landing planet. `mates` (test flag &npc): NPC
 * astronauts in the crew besides the players.
 */
export function gameSetup_new(seed: number, difficulty: number, players: GameSetupPlayer[], crewName: string, body = -1, mates = 0): GameState {
  const state = gameSetup_base({ seed, difficulty, planetBody: body >= 0 ? body + 1 : 0 });
  state.crewName = crewName;
  state.header.visited = 1 << (state.header.planetBody - 1);
  state.header.shipFuel = gameShip_TUNING.fuel;
  state.header.shipBattery = gameShipFlight_TUNING.battery;
  gameWorld_populate(state, gameCrash_scarcity(difficulty));
  gameRobot_place(state);
  lifePlace_populate(state);
  gameColony_populate(state);
  gameAliens_populate(state);
  for (const player of players) gameWorld_addAstronaut(state, player.id, player.name);
  for (let i = 0; i < Math.min(gameCrew_MAX_NPC, mates); i++) gameWorld_addMate(state, i);
  gameCrash_arrive(state);
  return state;
}

/**
 * Test flag &cave: every crew astronaut starts on the rim of a hole of the planet's first cave system (walk in to
 * fall into the cave). Nothing happens on a planet without caves.
 */
export function gameSetup_atCave(state: GameState): void {
  const cave = state.cave;
  const system = worldBodyGame_of(state.system, state.planet.bodyIndex)?.map.caves[0];
  if (!cave || !system) return;
  const hole = system.holes[0];
  const rims = hexGrid_ring(state.grid, hole, 4).filter((c) => cave.rim[c]);
  let i = 0;
  for (const astro of gameCrew_list(state)) {
    if (astro.holder !== 0 || rims.length === 0) continue;
    const cell = rims[i++ % rims.length];
    gameState_moveTo(state, astro, cell, 1);
    astro.z = gameState_groundAt(state, 1, cell, astro.id);
    astro.vz = 0;
  }
}

/** Test flag &aboard: every crew astronaut starts in the ship (L takes off). */
export function gameSetup_aboard(state: GameState): void {
  const ship = gameShip_find(state);
  if (!ship) return;
  for (const astro of gameCrew_list(state)) gameShip_board(state, astro, ship);
}
