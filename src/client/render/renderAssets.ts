// @file The run's generated models, set once per scene from the story (decision 0025): ships (renderShipGame), domes (renderDome), robots (renderRobotGame) and dwellings (renderDwelling).
//
// Groups name whose model it is: 0 the player crew, other missions their group (variations of the crew's design,
// decision 0026), alien species renderAssets_ALIEN + their index (designs of their own, from their seeds).
import { renderBook_set } from './renderBook';
import { renderDome_set } from './renderDome';
import { renderDwelling_set } from './renderDwelling';
import type { RenderRobotFirstLeast } from './renderRobotFirst';
import { renderRobotFirst_NONE } from './renderRobotFirst';
import { renderRobotGame_set } from './renderRobotGame';
import { renderShipGame_set } from './renderShipGame';
import type { RenderVariationAsk } from './renderVariation';

/** Group of an alien species' models: this + the species' index. */
export const renderAssets_ALIEN = 100;
/** From this group on: whoever left records and has no robots in the run (gameCast_GONE); their design is rolled when first drawn. */
export const renderAssets_GONE = 10000;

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
  crew: { ship: number; dome: number; robot: number; robotLeast: RenderRobotFirstLeast };
  /** Other missions' variations, by model, each list in the missions' timeline order. */
  ships: RenderVariationAsk[];
  domes: RenderVariationAsk[];
  robots: RenderVariationAsk[];
  species: RenderAssetsSpecies[];
}

/** The cast last set, as text: the same one again (every landing) keeps the robots' parts already worked out. */
let lastCast = '';

/** Builds the run's designs (numbers only; meshes are made when things are drawn). */
export function renderAssets_set(cast: RenderAssetsCast | undefined): void {
  const text = JSON.stringify(cast ?? null);
  if (text === lastCast) return;
  lastCast = text;
  const c = cast ?? { crew: { ship: 1, dome: 1, robot: 1, robotLeast: renderRobotFirst_NONE }, ships: [], domes: [], robots: [], species: [] };
  const renderAssets_own = (key: 'ship' | 'dome' | 'robot' | 'dwelling') => c.species.filter((s) => s[key] > 0).map((s) => ({ group: s.group, seed: s[key], hue: s.hue, sea: s.sea }));
  renderShipGame_set(c.crew.ship, c.ships, renderAssets_own('ship'));
  renderDome_set(c.crew.dome, c.domes, renderAssets_own('dome'));
  renderRobotGame_set(c.crew.robot, c.crew.robotLeast, c.robots, renderAssets_own('robot'));
  renderBook_set(c.crew.robot);
  renderDwelling_set(renderAssets_own('dwelling'));
}
