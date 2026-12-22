// @file The ships in the game: the crew's generated ship (renderShip) rolled from the game's seed, and other missions' ships as variations of it (renderVariation, decision 0026).
//
// Every number is a parameter of renderShipValues, rolled inside its range in renderShip.config.json the way the
// parametric lab's Randomize does. The seed and the variations come from the game (renderShipGame_set, from
// renderWorld_setScene), so every browser of a crew draws the same ships and they stay the same across planets.
// Drawing only: the game's rules still see a ship on one cell. Its height is kept between MIN_HEIGHT and MAX_HEIGHT
// world units (the fixed ship it replaces was 3.95 tall).
import * as THREE from 'three';
import shipConfig from './renderShip.config.json';
import { renderShip_build } from './renderShip';
import { renderShipPlan_make } from './renderShipPlan';
import { renderShipValues_look, renderShipValues_numbers, renderShipValues_params, renderShipValues_used } from './renderShipValues';
import type { RenderVariationAsk, RenderVariationOwn, RenderVariationValues } from './renderVariation';
import { renderVariation_family } from './renderVariation';

const MIN_HEIGHT = 3;
const MAX_HEIGHT = 6;
/** Widest a ship's plate or hull may be drawn (world units from its axis). */
const MAX_RADIUS = 1.5;
/** Mixed into the game's seed, so the ship's numbers are not the planet's. */
const SALT = 0x5a1f3c;
const PARAMS = renderShipValues_params(shipConfig);

/** Each mission's ship values by its group: 0 = the crew's (the reference). */
let family = renderVariation_family(PARAMS, (values) => renderShipValues_used(shipConfig, values), 1 ^ SALT, []);

/** The crew ship's seed (story `crewShipSeed`), the variations the run needs (other missions' ships, in timeline order) and alien species' own ships, decided by the story at the start. */
export function renderShipGame_set(crewSeed: number, asks: readonly RenderVariationAsk[], own: readonly RenderVariationOwn[] = []): void {
  family = renderVariation_family(PARAMS, (values) => renderShipValues_used(shipConfig, values), crewSeed ^ SALT, asks, own);
}

/** The values of a ship: group 0 is the crew's; another mission's group gives its variation (the crew's when none was asked). */
export function renderShipGame_values(group = 0): RenderVariationValues {
  return family.get(group) ?? family.get(0)!;
}

/** A new ship (+y up, standing on y = 0), its thruster discs off: the crew's, or another mission's by its group. */
export function renderShipGame_build(group = 0): THREE.Object3D {
  const values = renderShipGame_values(group);
  const plan = renderShipPlan_make(renderShipValues_numbers(shipConfig, values));
  const ship = renderShip_build(plan, renderShipValues_look(shipConfig, values));
  const top = plan.tip.y + plan.tip.height * (1 - plan.tip.cut);
  const widest = Math.max(plan.plate.radius, ...plan.links.map((l) => l.radius));
  const scale = Math.min(MAX_RADIUS / widest, Math.max(MIN_HEIGHT, Math.min(MAX_HEIGHT, top)) / top);
  const holder = new THREE.Group(); // scaled inside, so the things' code may set the outer object's scale (dying)
  holder.name = group === 0 ? 'crew ship' : group >= 100 ? 'alien ship' : 'mission ship';
  ship.scale.setScalar(scale);
  holder.add(ship);
  holder.userData.thrusters = true; // fired by renderThingsThrust
  return holder;
}
