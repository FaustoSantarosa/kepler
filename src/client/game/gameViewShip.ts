// @file How a ship is, for drawing it: its battery and which of its four systems work (its lights, smoke and door light: renderShipState).
import type { GameShipDevicesKey } from './gameShipDevices';
import { gameShipDevices_KEYS, gameShipDevices_isShip, gameShipDevices_works } from './gameShipDevices';
import { gameShipLights_air, gameShipLights_full } from './gameShipLights';
import type { GameState, GameStateThing } from './gameState';
import { thingTypes_get } from './thingTypes';

/** `battery`, `oxygen` (0 without life support): 0 empty … 1 full; each system: whether it works (life support: gives air). */
export type GameViewShip = { battery: number; oxygen: number } & Record<GameShipDevicesKey, boolean>;

/** null for anything but a ship. Only the crew's battery is counted by the game: another ship's is full while its reactor works. */
export function gameViewShip_of(state: GameState, thing: GameStateThing): GameViewShip | null {
  if (!gameShipDevices_isShip(thing)) return null;
  const works = Object.fromEntries(gameShipDevices_KEYS.map((key) => [key, gameShipDevices_works(thing, key)])) as Record<GameShipDevicesKey, boolean>;
  const crews = thingTypes_get(thing.type).key === 'ship';
  const oxygen = !works.lifeSupport ? 0 : crews ? Math.min(1, state.header.shipOxygen / gameShipLights_full('oxygen')) : 1;
  return { oxygen, battery: crews ? Math.max(0, Math.min(1, state.header.shipBattery / gameShipLights_full('battery'))) : works.reactor ? 1 : 0, ...works, lifeSupport: gameShipLights_air(state, thing) };
}
