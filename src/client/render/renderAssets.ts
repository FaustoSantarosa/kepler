// @file The run's generated models, set once per scene from the story (decision 0025): ships (renderShipGame), domes (renderDome), robots (renderRobot) and dwellings (renderDwelling).
//
// Groups name whose model it is: 0 the player crew, other missions their group (variations of the crew's design,
// decision 0026), alien species renderAssets_ALIEN + their index (designs of their own, from their seeds).
import { renderDome_set } from './renderDome';
import { renderDwelling_set } from './renderDwelling';
import { renderRobot_set } from './renderRobot';
import { renderShipGame_set } from './renderShipGame';
import type { RenderVariationAsk } from './renderVariation';

/** Group of an alien species' models: this + the species' index. */
export const renderAssets_ALIEN = 100;

/** An alien species' models (seeds from the story, 0 = none). */
export interface RenderAssetsSpecies {
  group: number;
  hue: number;
  sea: boolean;
  ship: number;
  dome: number;
  robot: number;
  dwelling: number;
}

/** Everything the renderer needs to build the run's models. */
export interface RenderAssetsCast {
  /** The player crew's designs (story `crewShipSeed`, `crewDomeSeed`, `crewRobotSeed`). */
  crew: { ship: number; dome: number; robot: number };
  /** Other missions' variations, by model, each list in the missions' timeline order. */
  ships: RenderVariationAsk[];
  domes: RenderVariationAsk[];
  robots: RenderVariationAsk[];
  species: RenderAssetsSpecies[];
}

/** Builds the run's designs (cheap: numbers only; meshes are made when things are drawn). */
export function renderAssets_set(cast: RenderAssetsCast | undefined): void {
  const c = cast ?? { crew: { ship: 1, dome: 1, robot: 1 }, ships: [], domes: [], robots: [], species: [] };
  const renderAssets_own = (key: 'ship' | 'dome' | 'robot' | 'dwelling') => c.species.filter((s) => s[key] > 0).map((s) => ({ group: s.group, seed: s[key], hue: s.hue, sea: s.sea }));
  renderShipGame_set(c.crew.ship, c.ships, renderAssets_own('ship'));
  renderDome_set(c.crew.dome, c.domes, renderAssets_own('dome'));
  renderRobot_set(c.crew.robot, c.robots, renderAssets_own('robot'));
  renderDwelling_set(renderAssets_own('dwelling'));
}
