// @file Builds the solar system map's view (ui/hudView) from the game state: its bodies and who is on them, and where everything really is (moved every frame while the map is seen from above).
import { gameCrew_color, gameCrew_mates } from '../game/gameCrew';
import { gameShip_find } from '../game/gameShip';
import { gameShipDevices_isShip } from '../game/gameShipDevices';
import { gameShipFlight_turn } from '../game/gameShipFlight';
import { gameQuat_nose } from '../game/gameQuat';
import { gameTravel_bodyPoint } from '../game/gameTravel';
import { gameTrig_ONE } from '../game/gameTrig';
import type { GameState, GameStateThing } from '../game/gameState';
import { gameState_skyTick } from '../game/gameState';
import { worldSystem_Z_PER_UNIT, worldSystem_position } from '../game/worldSystem';
import type { HudViewBody, HudViewSpot, HudViewSystem } from '../ui/hudView';

/** The system's bodies; the crew shown where they are unless the GPS cannot tell. */
export function appHudSystem_build(state: GameState, astro: GameStateThing, gpsOff: boolean): HudViewSystem | null {
  const bodies = state.system.bodies;
  const hereIndex = state.planet.bodyIndex;
  const here = bodies[hereIndex];
  if (!here) return null;
  const ship = gameShip_find(state);
  const flying = state.header.shipMode === 1;
  /** In the crew's ship, up there: on no body. */
  const away = flying && !!ship && astro.holder === ship.id;
  const onBody = new Map<number, string[]>();
  const inSpace: string[] = [];
  if (!gpsOff) {
    for (const mate of gameCrew_mates(state)) {
      if (mate.id === astro.id) continue;
      const color = gameCrew_color(state, mate.id);
      if (ship && mate.holder === ship.id && flying) inSpace.push(color);
      else if (away || mate.body - 1 !== hereIndex) onBody.set(mate.body - 1, [...(onBody.get(mate.body - 1) ?? []), color]);
    }
  }
  const appHudSystem_body = (index: number): HudViewBody => ({
    index, size: bodies[index].size, orbit: bodies[index].orbitRadius, angle: 0, current: !away && index === hereIndex, crew: onBody.get(index) ?? [],
  });
  const view: HudViewSystem = {
    radius: here.size / 2,
    suns: bodies.filter((b) => b.kind === 'star').map((b) => b.size),
    sunSpots: [],
    me: { body: hereIndex },
    ship: null,
    nose: null,
    planets: bodies.filter((b) => b.kind === 'planet').map((p) => ({
      ...appHudSystem_body(p.index), moons: bodies.filter((m) => m.kind === 'moon' && m.parent === p.index).map((m) => appHudSystem_body(m.index)),
    })),
    inSpace,
  };
  appHudSystem_move(state, astro, gpsOff, view);
  return view;
}

/** Puts the view's angles, the player and the ship where they are now. */
export function appHudSystem_move(state: GameState, astro: GameStateThing, gpsOff: boolean, view: HudViewSystem): void {
  const tick = gameState_skyTick(state);
  const appHudSystem_at = (index: number) => worldSystem_position(state.system, index, tick);
  const Z = worldSystem_Z_PER_UNIT;
  view.sunSpots = state.system.bodies.filter((b) => b.kind === 'star').map((b) => {
    const [x, , z] = appHudSystem_at(b.index);
    return { x: x / Z, z: z / Z };
  });
  for (const planet of view.planets) {
    const [px, , pz] = appHudSystem_at(planet.index);
    planet.angle = Math.atan2(pz, px);
    for (const moon of planet.moons) {
      const [mx, , mz] = appHudSystem_at(moon.index);
      moon.angle = Math.atan2(mz - pz, mx - px);
    }
  }
  const h = state.header;
  const ship = gameShip_find(state);
  const shipSpot: HudViewSpot | null = !ship ? null : h.shipMode === 1 ? { x: h.shipX / Z, z: h.shipZ / Z } : { body: ship.body - 1 };
  const aboard = !!ship && astro.holder === ship.id;
  view.me = aboard && shipSpot ? shipSpot : { body: state.planet.bodyIndex };
  const beside = shipSpot && 'body' in shipSpot && shipSpot.body === state.planet.bodyIndex;
  // On the ground a ship stands nose up, as it takes off.
  const inside = state.things.get(astro.holder);
  const flying = aboard && h.shipMode === 1;
  const nose = !inside || !gameShipDevices_isShip(inside) ? null : flying ? gameQuat_nose(gameShipFlight_turn(h)) : gameTravel_bodyPoint(state, inside.body - 1, inside.cell, tick);
  view.nose = nose && { x: nose[0] / gameTrig_ONE, z: nose[2] / gameTrig_ONE };
  view.ship = aboard || beside || gpsOff ? null : shipSpot;
}
