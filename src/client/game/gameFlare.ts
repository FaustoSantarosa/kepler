// @file The emergency flare: whoever breathes from a tank and is nearly out fires one from its backpack, once, and it glows over that place until it goes out.
//
// The rule looks at the tank, not at who carries it: players, mates, other missions' people (and, one day, species that
// brought their own air). Never where the tank fills by itself (gameOxygen_refills). Two numbers on the thing say it all:
// flareTick = the tick it was fired (0 = ready), flareCell = where (cell x 2 + layer): it stays there, and everyone,
// saves and a new host included, works out the same flare from its age. Ready again once it is out and the tank is over
// `airAgain` %. Numbers: lifeNpc.config.json `astronauts` (alarm, flare).
import { config_Z_UNIT_SIZE } from '../../shared/config';
import { gameCave_ceilingAt, gameCave_terrainAt } from './gameCave';
import { gameCrew_list } from './gameCrew';
import { gameEvents_KIND } from './gameEvents';
import { gameOxygen_refills, gameOxygen_tank } from './gameOxygen';
import type { GameState, GameStateThing } from './gameState';
import { gameState_event } from './gameState';
import { gameWorld_FULL } from './gameWorld';
import { hexGrid_distance2 } from './hexGrid';
import config from './lifeNpc.config.json';
import { thingTypes_get } from './thingTypes';

const { alarm, flare } = config.astronauts;
/** Room left between a flare and a cave's roof (z units). */
const ROOF = 32;

/** A flare in the air, for drawing and hearing. */
export interface GameFlare {
  /** Who fired it. */
  id: number;
  cell: number;
  layer: number;
  /** The ground's height there, and how far over it the flare climbs (z units). */
  ground: number;
  up: number;
  /** Ticks since it was fired, and until it goes out. */
  age: number;
  life: number;
}

/** Whether its tank holds less than this share (%) of a full one. */
const gameFlare_below = (tank: GameStateThing, percent: number): boolean => tank.value * 100 < gameWorld_FULL.oxygen * percent;

/** Every tick, on the entered planet. */
export function gameFlare_tick(state: GameState): void {
  const { tick } = state.header;
  for (const thing of state.things.values()) {
    if (thing.body !== state.here || thing.health <= 0 || thingTypes_get(thing.type).key !== 'astronaut') continue;
    const tank = gameOxygen_tank(state, thing);
    if (!tank) continue;
    if (thing.flareTick !== 0) {
      if (tick - thing.flareTick > flare.glowTicks && !gameFlare_below(tank, alarm.airAgain)) thing.flareTick = thing.flareCell = 0;
      continue;
    }
    if (thing.holder !== 0 || state.suits.get(thing.id)?.passage || !gameFlare_below(tank, alarm.air) || gameOxygen_refills(state, thing)) continue;
    thing.flareTick = tick;
    thing.flareCell = thing.cell * 2 + thing.layer;
    gameState_event(state, gameEvents_KIND.flare, thing.id);
  }
}

/** Whether this one's flare is still glowing. */
export function gameFlare_glows(state: GameState, thing: GameStateThing): boolean {
  return thing.flareTick !== 0 && state.header.tick - thing.flareTick <= flare.glowTicks;
}

/** Who of the crew (but `who`) fired a flare, stands outside and is still short of oxygen (help goes on after the flare is out): the nearest to `who`. */
export function gameFlare_caller(state: GameState, who: GameStateThing): GameStateThing | undefined {
  let best: { thing: GameStateThing; far: number } | undefined;
  for (const thing of gameCrew_list(state)) {
    if (thing.id === who.id || thing.body !== who.body || thing.holder !== 0 || thing.health <= 0 || thing.flareTick === 0) continue;
    const tank = gameOxygen_tank(state, thing);
    if (!tank || !gameFlare_below(tank, alarm.airAgain)) continue;
    const far = hexGrid_distance2(state.grid, who.cell, thing.cell);
    if (!best || far < best.far) best = { thing, far };
  }
  return best?.thing;
}

/** The flares glowing over the entered planet. */
export function gameFlare_list(state: GameState): GameFlare[] {
  const list: GameFlare[] = [];
  for (const thing of state.things.values()) {
    if (thing.body !== state.here || !gameFlare_glows(state, thing)) continue;
    const [cell, layer] = [thing.flareCell >> 1, thing.flareCell & 1];
    const ground = gameCave_terrainAt(state, layer, cell);
    const up = Math.max(ROOF, Math.min(Math.round(flare.up / config_Z_UNIT_SIZE), gameCave_ceilingAt(state, layer, cell) - ground - ROOF));
    list.push({ id: thing.id, cell, layer, ground, up, age: state.header.tick - thing.flareTick, life: flare.glowTicks });
  }
  return list;
}
