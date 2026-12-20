// @file Kinds of one-time events (sent reliably to guests) and how to say them in a short line for the HUD log.
import type { PeerProtocolEvent } from '../../shared/peerProtocol';

/** Event kinds. a/b/c meanings in the comments. Append only (saves and old guests). */
export const gameEvents_KIND = {
  removed: 1, // a = thing id
  damage: 2, // a = thing id, b = amount, c = by thing id
  death: 3, // a = thing id, b = type
  fusion: 4, // a = result type, b = cell
  craft: 5, // a = result type, b = by thing id
  grab: 6, // a = thing id, b = by
  drop: 7, // a = thing id, b = by
  throw: 8, // a = thing id, b = by, c = distance
  eat: 9, // a = by, b = type
  suitBroken: 10, // a = astronaut
  suitRepaired: 11, // a = astronaut, b = by
  helmetOff: 12, // a = astronaut
  helmetOn: 13, // a = astronaut
  pause: 14,
  resume: 15,
  gameOver: 16, // a = dead astronaut
  give: 17, // a = thing, b = from, c = to
  store: 18, // a = thing, b = by
  pack: 19, // a = thing, b = by
  unpack: 20, // a = thing, b = by
  oxygenGiven: 21, // a = from, b = to, c = amount
  jump: 22, // a = thing
  punch: 23, // a = by, b = target
  land: 24, // a = thing, b = impact
  recharge: 25, // a = tank, b = by
  noOxygen: 26, // a = astronaut
  jetpack: 27, // a = astronaut
  say: 28, // a = speaker thing, b = phrase id
  born: 29, // a = new thing, b = parent
  board: 30, // a = astronaut, b = ship
  leave: 31, // a = astronaut, b = ship
  eruption: 32, // a = cell
  storm: 33, // a = 1 start / 0 end
  explosion: 34, // a = body index
  arrival: 35, // a = the new crew's ship, b = 1 crash-landed
  radio: 36, // a = what was heard (gameColony_RADIO), b = body index
  doom: 37, // a = body index whose core will explode, b = minutes left
  bump: 38, // a = thing that walked into something, b = blocked direction offset + 12 (24 steps, + = left of facing)
  pushed: 39, // a = thing pushed one cell (gamePush)
} as const;

const NAMES = Object.fromEntries(Object.entries(gameEvents_KIND).map(([name, kind]) => [kind, name]));

/** A short English line for the debug/HUD log (the UI translates the important ones). */
export function gameEvents_describe(event: PeerProtocolEvent): string {
  return `${NAMES[event.kind] ?? `event ${event.kind}`} ${event.a}${event.b ? ` ${event.b}` : ''}${event.c ? ` ${event.c}` : ''}`;
}
