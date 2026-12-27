// @file The keys the HUD shows: those that do something now (gameViewKeys), the walking keys while the player goes in or out of the ship, and the blink of an action that just became available.
//
// The rule (user 2026-12-27), for every action on every key: when a key starts offering an action, its label blinks
// once, like "Throw" once loaded. Not while it is dim (still loading), nor if the key offered it a moment ago.
import { gameShip_find } from '../game/gameShip';
import { gameShipDevices_works } from '../game/gameShipDevices';
import { gameShipPilot_of } from '../game/gameShipPilot';
import type { GameState, GameStatePlayer } from '../game/gameState';
import { gameViewKeys_blinks, gameViewKeys_of } from '../game/gameViewKeys';
import type { HudView, HudViewLabel } from '../ui/hudView';
import { appNames_of, appNames_pure } from './appNames';

/** How long an action must have been gone to be new again (ticks). */
const GONE_TICKS = 20;
/** Not asked for this long (ticks): another flight, or a pause of the drawing; what is offered then is not new. */
const STALE_TICKS = 100;

const LABELS = ['leftHand', 'rightHand', 'jump', 'both'] as const;
/** Per key: when each action was last offered, and since when the one offered now blinks. */
type Memory = Record<(typeof LABELS)[number], { offered: Map<string, number>; id: string; since: number }>;
let memory: Memory | null = null;
let last = { tick: -Infinity, thing: 0 };

export function appHudKeys_of(state: GameState, me: GameStatePlayer): HudView['keys'] {
  const keys = appHudKeys_shown(state, me);
  const { tick } = state.header;
  const fresh = !memory || tick < last.tick || tick - last.tick > STALE_TICKS || me.thingId !== last.thing;
  last = { tick, thing: me.thingId };
  const labels: Partial<Record<(typeof LABELS)[number], HudViewLabel & { about?: number }>> = { ...keys.labels };
  if (fresh || !memory) memory = Object.fromEntries(LABELS.map((key) => [key, { offered: new Map(), id: '', since: -Infinity }])) as unknown as Memory;
  for (const key of LABELS) {
    const label = labels[key];
    const known = memory[key];
    if (!label || label.dim) {
      known.id = '';
      continue;
    }
    if (known.id !== label.id) known.since = !fresh && tick - (known.offered.get(label.id) ?? -Infinity) > GONE_TICKS ? tick : -Infinity;
    known.id = label.id;
    known.offered.set(label.id, tick);
    if (gameViewKeys_blinks(tick - known.since)) labels[key] = { ...label, off: true };
  }
  for (const key of LABELS) {
    const label = labels[key];
    if (label?.about) labels[key] = { ...label, what: label.id === 'punch' ? appNames_pure(state, label.about) : appNames_of(state, label.about) };
  }
  return { ...keys, labels };
}

/** The keys that do something; and going in or out of the crew's ship, and in it for its pilot, the walking keys too, so they are seen going to their other places. */
function appHudKeys_shown(state: GameState, me: GameStatePlayer): HudView['keys'] {
  const keys = gameViewKeys_of(state, me);
  const ship = gameShip_find(state);
  const suit = state.suits.get(me.thingId);
  const astro = state.things.get(me.thingId);
  if (!ship || !suit || !astro || astro.health <= 0 || state.header.shipMode === 1) return keys;
  const moving = suit.passage !== 0 && suit.doorShip === ship.id;
  const pilot = gameShipPilot_of(state, ship) === me && gameShipDevices_works(ship, 'thrusters');
  return (moving && astro.holder === 0) || (astro.holder === ship.id && pilot) ? { ...keys, walk: true, turn: true } : keys;
}
