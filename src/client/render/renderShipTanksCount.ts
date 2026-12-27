// @file How many oxygen lights a whole ship has, rules only (user 2026-12-27): what it has too many of goes (lights first, then whole rings, then tanks), what it lacks is added where the lights stay biggest. No 3D.
//
// The bounds are `tanks.totalLights` in renderShip.config.json. All places of a ring are alike, so a light more or less
// on a tank is one on each of them. `tanks.least` keeps every tank big enough for the lights this asks for.
import type { RenderShipPlanLink, RenderShipPlanTanks } from './renderShipPlan';
import type { RenderShipTanksLights } from './renderShipTanks';
import { renderShipTanks_FEWEST, renderShipTanks_SMALLEST, renderShipTanks_lights } from './renderShipTanks';

/** The lights of a ring, on all its places. */
function renderShipTanksCount_ring({ angles, tanks }: RenderShipPlanTanks): number {
  return angles.length * tanks.reduce((sum, tank) => sum + tank.lights, 0);
}

/** All the oxygen lights of a planned ship. */
export function renderShipTanksCount_of(links: readonly RenderShipPlanLink[]): number {
  return links.reduce((sum, { tanks }) => sum + (tanks ? renderShipTanksCount_ring(tanks) : 0), 0);
}

/** Sets how many lights every tank has, so the ship's are within `bounds`; returns how many tanks it took off. */
export function renderShipTanksCount_fit(links: RenderShipPlanLink[], lights: RenderShipTanksLights, [least, most]: readonly number[]): number {
  const renderShipTanksCount_each = () => links.flatMap(({ tanks: ring }) => (ring ? ring.tanks.map((tank) => ({ tank, places: ring.angles.length })) : []));
  for (const { tank } of renderShipTanksCount_each()) while (tank.lights > renderShipTanks_FEWEST && renderShipTanks_lights(tank, lights).radius < renderShipTanks_SMALLEST) tank.lights--;
  let gone = 0;
  let total = renderShipTanksCount_of(links);
  for (; total > most; total = renderShipTanksCount_of(links)) {
    const [fullest] = renderShipTanksCount_each().filter(({ tank }) => tank.lights > renderShipTanks_FEWEST).sort((a, b) => b.tank.lights - a.tank.lights || b.places - a.places);
    if (fullest) {
      fullest.tank.lights--;
      continue;
    }
    const ringed = links.filter((link) => link.tanks).sort((a, b) => renderShipTanksCount_ring(a.tanks!) - renderShipTanksCount_ring(b.tanks!));
    const ring = ringed[0]?.tanks;
    if (!ring || (ringed.length === 1 && ring.tanks.length === 1)) break;
    gone += ring.angles.length * (ringed.length > 1 ? ring.tanks.length : 1);
    if (ringed.length > 1) ringed[0].tanks = null;
    else ring.tanks.pop();
  }
  while (total < least) {
    const [roomiest] = renderShipTanksCount_each().map(({ tank, places }) => ({ tank, places, radius: renderShipTanks_lights({ ...tank, lights: tank.lights + 1 }, lights).radius }))
      .filter(({ places }) => total + places <= most).sort((a, b) => b.radius - a.radius);
    if (!roomiest) break;
    roomiest.tank.lights++;
    total += roomiest.places;
  }
  return gone;
}
