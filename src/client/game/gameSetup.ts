// @file Starts a flight's state: the world base from the seed (ground, generated types) and, for a new flight, its things and crew.
import type { PeerProtocolHeader } from '../../shared/peerProtocol';
import type { GameState } from './gameState';
import { gameState_create, gameState_groundAt, gameState_moveTo } from './gameState';
import { hexGrid_ring } from './hexGrid';
import { worldBodyGame_of, worldBodyGame_setAirs } from './worldBodyGame';
import type { GameNature } from './gameNature';
import { gameNature_new, gameNature_wake } from './gameNature';
import type { GamePast } from './gamePast';
import { gameTales_populate } from './gameTales';
import { gameCrash_arrive, gameCrash_scarcity } from './gameCrash';
import { gameDifficulty_TEST } from './gameDifficulty';
import { gameCrew_MAX_NPC, gameCrew_isPlayer, gameCrew_list } from './gameCrew';
import { gameWorld_addAstronaut, gameWorld_addMate, gameWorld_populate } from './gameWorld';
import { gameShip_find } from './gameShip';
import { gameShipClear_push } from './gameShipClear';
import { gameShipDoor_put } from './gameShipDoor';
import { gameShipLights_ALL } from './gameShipLights';
import { gameShipPower_TUNING } from './gameShipPower';
import { gameRobot_place } from './gameRobot';
import { lifePlace_populate } from './lifePlace';
import { gameColony_populate } from './gameColony';
import { gameAliens_populate } from './gameAliens';
import { lifeSpecies_all, lifeSpecies_register } from './lifeSpecies';
import { gamePlanets_enter } from './gamePlanets';
import { gameStoryPlan_of } from './gameStoryPlan';
import { gameMendRocks_place } from './gameMendRocks';
import { gameMusic_new } from './gameMusic';
import type { WorldSystem } from './worldSystem';
import { worldSystemRoll_generate } from './worldSystemRoll';

export interface GameSetupPlayer {
  id: string;
  name: string;
}

/** The last system made: a guest builds its copy anew with every keyframe, and all that is known of a system is kept by its object. */
let last: { seed: number; system: WorldSystem } | null = null;

/** What came before the flight (gamePast): the history's log and the ecosystems; null = none, everything at its beginning. */
export interface GameSetupPast {
  past: GamePast | null;
  nature: GameNature | null;
}

/** Everything that follows from the seed and the past alone: the solar system, species (types), the landing planet's grid and ground. No things. */
export function gameSetup_base(header: Pick<PeerProtocolHeader, 'seed' | 'difficulty'> & Partial<Pick<PeerProtocolHeader, 'planetBody'>>, before: GameSetupPast = { past: null, nature: null }): GameState {
  if (last?.seed !== header.seed) last = { seed: header.seed, system: worldSystemRoll_generate(header.seed) };
  const { system } = last;
  const nature = before.nature ?? gameNature_new();
  worldBodyGame_setAirs(system, nature.airs);
  const asked = header.planetBody ? system.bodies[header.planetBody - 1] : undefined;
  // A sun is no place to stand: the landing planet instead.
  const body = asked && asked.kind !== 'star' ? asked : system.bodies[system.landing];
  const state = gameState_create(header.seed, header.difficulty, body.size);
  state.header.planetBody = body.index + 1;
  state.system = system;
  state.past = before.past;
  state.nature = nature;
  state.species = lifeSpecies_all(gameStoryPlan_of(state), system); // after the world: its ecosystems, then the history's peoples
  lifeSpecies_register(state.species);
  gamePlanets_enter(state, body.index + 1);
  state.music = gameMusic_new(header.seed);
  return state;
}

/**
 * A brand-new flight: base + things + one astronaut per player (in seat order). `body` (test flag &body): start on that
 * planet or moon (system index) instead of the landing planet; -1 = the landing planet. `mates` (test flag &npc): NPC
 * astronauts in the crew besides the players. `before`: what the past left (none: tests and labs).
 */
export function gameSetup_new(seed: number, difficulty: number, players: GameSetupPlayer[], crewName: string, body = -1, mates = 0, before?: GameSetupPast): GameState {
  const state = gameSetup_base({ seed, difficulty, planetBody: body >= 0 ? body + 1 : 0 }, before);
  state.crewName = crewName;
  state.header.visited = 1 << (state.header.planetBody - 1);
  if (difficulty === gameDifficulty_TEST) state.header.immortal = state.header.infinite = 1;
  state.header.shipFuel = gameShipPower_TUNING.fuel;
  state.header.shipBattery = state.header.shipOxygen = gameShipLights_ALL;
  gameNature_wake(state);
  gameWorld_populate(state, gameCrash_scarcity(difficulty));
  gameRobot_place(state);
  lifePlace_populate(state);
  gameColony_populate(state);
  gameAliens_populate(state);
  gameTales_populate(state);
  for (const player of players) gameWorld_addAstronaut(state, player.id, player.name);
  for (let i = 0; i < Math.min(gameCrew_MAX_NPC, mates); i++) gameWorld_addMate(state, i);
  gameCrash_arrive(state);
  gameMendRocks_place(state);
  const ship = gameShip_find(state);
  if (ship) gameShipClear_push(state, ship);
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
  for (const astro of gameCrew_list(state)) gameShipDoor_put(state, astro, ship);
}

/** How a new flight begins (test flags &cave, &out and &aboard change it): the crew in the ship, about to jump out, the camera in front of its door. */
export function gameSetup_begin(state: GameState, flags: { cave?: boolean; out?: boolean; aboard?: boolean }): void {
  if (flags.cave) return gameSetup_atCave(state);
  if (flags.out) return;
  gameSetup_aboard(state);
  if (flags.aboard) return;
  for (const [id, suit] of state.suits) if (state.things.get(id)?.holder && gameCrew_isPlayer(state, id)) suit.start = 1;
}
