// @file What to draw at the ships' doors: who is on the way in or out, who is out of sight inside, and whose door shines (gameShipDoor's state as plain data).
import { config_SHIP_DOOR } from '../../shared/config';
import { gameColony_isNpc } from './gameColony';
import { gameShip_find } from './gameShip';
import type { GameState, GameStateThing } from './gameState';
import { gameState_SLOT } from './gameState';
import { hexGrid_distance2 } from './hexGrid';
import { thingTypes_id, thingTypes_isGenerated } from './thingTypes';

/** Someone in a ship's door: the ship's thing id, the ticks left (> 0 climbing in, < 0 leaping out), and how many ticks its leap, the stillness after it and its climb take. */
export interface GameViewDoorPassage {
  ship: number;
  left: number;
  leap: number;
  lock: number;
  climb: number;
  /** A robot or an alien: it floats through the door (renderThingsHover), in `climb` or `leap` ticks. */
  hover?: boolean;
}

export interface GameViewDoor {
  /** Astronauts, robots and aliens inside a ship: not drawn, nor what they wear. */
  hidden: Set<number>;
  passages: Map<number, GameViewDoorPassage>;
}

/** How long the crew's ways in and out take (another kind of boarder would bring its own). */
const CREW = { leap: config_SHIP_DOOR.leapTicks, lock: config_SHIP_DOOR.lockTicks, climb: config_SHIP_DOOR.climbTicks };

const FLOATS = { leap: config_SHIP_DOOR.hoverTicks, lock: 0, climb: config_SHIP_DOOR.hoverTicks, hover: true };

/** `inside`: list who is aboard as if they stood outside (their models are made ready while loading). */
export function gameViewDoor_of(state: GameState, inside = false): GameViewDoor {
  const view: GameViewDoor = { hidden: new Set(), passages: new Map() };
  for (const t of state.things.values()) if (t.holder !== 0 && t.slot === gameState_SLOT.aboard) view.hidden.add(t.id);
  if (inside) {
    for (const id of view.hidden) view.passages.set(id, { ship: state.things.get(id)?.holder ?? 0, left: 0, ...CREW });
    view.hidden.clear();
    return view;
  }
  for (const [id, suit] of state.suits) {
    const astro = state.things.get(id);
    if (!astro || suit.passage === 0) continue;
    const aboard = view.hidden.has(id);
    if (aboard && suit.passage < 0) continue; // waits inside for the door
    if (!aboard && suit.passage > 0) continue;
    view.hidden.delete(id);
    view.passages.set(id, { ship: suit.doorShip, left: suit.passage, ...CREW });
  }
  const robot = thingTypes_id('robot');
  const crewShip = gameShip_find(state)?.id ?? 0;
  const ships = [...state.things.values()].filter((t) => t.type === thingTypes_id('otherShip') && t.body === state.here);
  for (const t of state.things.values()) {
    if (t.called < 0 && t.body === state.here && (gameColony_isNpc(t) || t.type === thingTypes_id('otherRobot'))) { // out of the ship they landed in (gameArrival)
      const ship = ships.find((s) => s.species === t.species)?.id;
      if (ship) view.passages.set(t.id, { ship, left: t.called, ...(gameColony_isNpc(t) ? CREW : FLOATS) });
      continue;
    }
    if (t.called >= 0 || (t.type !== robot && !thingTypes_isGenerated(t.type))) continue;
    view.hidden.delete(t.id);
    view.passages.set(t.id, { ship: crewShip, left: t.holder === 0 ? t.called : -t.called, ...FLOATS }); // held by the ship: going in
  }
  return view;
}

/** Whether a player's astronaut is on its way into the ship (aboard already, but still seen). */
export function gameViewDoor_isEntering(state: GameState, astronaut: number): boolean {
  return (state.suits.get(astronaut)?.passage ?? 0) > 0;
}

/** The ship whose door light shines for an astronaut (there is one light): the one they are in or at the door of, else the nearest open one, else the crew's. */
export function gameViewDoor_lit(state: GameState, astro: GameStateThing | undefined): number {
  const crew = gameShip_find(state)?.id ?? 0;
  if (!astro) return crew;
  if (astro.holder !== 0) return astro.slot === gameState_SLOT.aboard ? astro.holder : crew;
  const suit = state.suits.get(astro.id);
  if (suit?.passage) return suit.doorShip;
  let best = { id: crew, d: Infinity };
  for (const ship of state.things.values()) {
    if (ship.door === 0 || ship.body !== astro.body || ship.body !== state.here) continue;
    const d = hexGrid_distance2(state.grid, astro.cell, ship.cell);
    if (d < best.d) best = { id: ship.id, d };
  }
  return best.id;
}
