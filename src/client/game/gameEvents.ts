// @file Kinds of one-time events (sent reliably to guests) and how to say them in a short line for the HUD log.
import type { PeerProtocolEvent } from '../../shared/peerProtocol';

/** Event kinds. a/b/c meanings in the comments. Append only (saves and old guests). */
export const gameEvents_KIND = {
  removed: 1, // a = thing id
  damage: 2, // a = thing id, b = amount, c = by thing id
  death: 3, // a = thing id, b = type, c = height of the ground there (z units)
  fusion: 4, // a = result type, b = cell
  craft: 5, // a = result type, b = by thing id
  grab: 6, // a = thing id, b = by
  drop: 7, // a = thing id, b = by
  throw: 8, // a = thing id, b = by, c = distance
  eat: 9, // a = by, b = type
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
  eruption: 32, // a = cell, b = its planet (as a thing's `body`)
  storm: 33, // a = 1 start / 0 end
  explosion: 34, // a = body index
  arrival: 35, // a = the new crew's ship, b = 1 crash-landed
  radio: 36, // a = what was heard (gameColony_RADIO), b = body index
  doom: 37, // a = body index whose core will explode, b = minutes left
  bump: 38, // a = thing that walked into something, b = blocked direction offset + 12 (24 steps, + = left of facing)
  pushed: 39, // a = thing pushed one cell (gamePush)
  lightning: 40, // a = cell a lightning strike ended on, b = highest thing standing there (0 none); no damage yet (gameWeather)
  load: 41, // a = thing thrown into a robot's storage, b = by, c = robot (gameRobotLoad)
  assemble: 42, // a = robot part, b = by, c = robot it was fitted to
  swing: 43, // a = by, b = 1 left hand / 2 right, c = the thing swung
  exchange: 44, // a = by, b = with (someone, or a loose tank): oxygen starts to flow (gameOxygen)
  tell: 46, // a = speaker thing, b = teller of the history (gameTales), c = which line (0 = its greeting)
  deed: 47, // a = thing of an ecosystem, b = what came of its step (ecoDeed_DONE bits)
  body: 48, // a = thing of an ecosystem that died and was not eaten, b = of what (ecoState_CAUSES), c = height of the ground its body falls to (z units)
  hit: 49, // a = thing hit (by a hand, what it holds or throws, or a creature's bite), b = by, c = a random number (0–999): which note it sounds, the same for everyone (lifeSound_hit)
  flare: 50, // a = astronaut whose emergency flare just left its backpack (gameFlare)
  comm: 51, // a = speaker, b = phrase id: only written in its comm bar, no bubble (an NPC mate unasked)
  meet: 52, // a = speaker, b = 1 asks who you are / 2 says who it is / 3 greets again (gameMeet), c = the set and way of its words × 16 + the player's seat
  shot: 53, // a = by, b = at whom: a blaster's beam (gameWeapons)
  magic: 54, // a = by, b = whom a staff touches, or an immortal's power reaches (gameWeapons, gameImmortal)
  dome: 55, // a = the crew's dome, just finished (gameDomeSite)
  stock: 45, // a = by, b = dome, c = material (its place in gameMaterials_LIST) stored
} as const;

const NAMES = Object.fromEntries(Object.entries(gameEvents_KIND).map(([name, kind]) => [kind, name]));

/** A short English line for the debug/HUD log (the UI translates the important ones). */
export function gameEvents_describe(event: PeerProtocolEvent): string {
  return `${NAMES[event.kind] ?? `event ${event.kind}`} ${event.a}${event.b ? ` ${event.b}` : ''}${event.c ? ` ${event.c}` : ''}`;
}
