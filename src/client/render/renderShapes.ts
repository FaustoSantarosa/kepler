// @file Meshes for each thing type: fixed models come from data (renderModel), generated species from their look numbers. Built per call.
import * as THREE from 'three';
import { renderDome_build } from './renderDome';
import { renderDwelling_build } from './renderDwelling';
import { renderGrass_build } from './renderGrass';
import { renderModel_build, renderModel_data } from './renderModel';
import { renderRobot_build } from './renderRobot';
import { renderShipGame_build } from './renderShipGame';
import type { RenderSpeciesLook } from './renderSpecies';
import { renderSpecies_build } from './renderSpecies';

export type RenderShapesLook = RenderSpeciesLook;

/** The fixed (not generated) type keys with a model of their own (renderModels.config.json), for the model lab. */
export const renderShapes_FIXED_KEYS = Object.keys(renderModel_data()).filter((key) => key !== 'astronaut');

/** Type keys drawn as generated models (decisions 0024, 0025, 0026): not instanced, one object each. */
export const renderShapes_GENERATED = ['ship', 'otherShip', 'base', 'robot', 'otherRobot', 'dwelling'];

/** A new object for a type key. Its local +Y is up, +Z is facing; origin at its feet. `group`: whose model (another mission's, an alien species'; renderAssets). */
export function renderShapes_build(typeKey: string, look?: RenderShapesLook, group = 0): THREE.Object3D {
  if (typeKey === 'ship') return renderShipGame_build(); // the crew ship is generated (decision 0024)
  if (typeKey === 'otherShip') return renderShipGame_build(group); // a variation of the crew's (decision 0026), or an alien design
  if (typeKey === 'base') return renderDome_build(group); // placeholder dome: the crew's, a variation (decision 0026), or an alien design
  if (typeKey === 'robot' || typeKey === 'otherRobot') return renderRobot_build(group); // placeholder robot (decision 0025)
  if (typeKey === 'dwelling') return renderDwelling_build(group); // placeholder alien dwelling (decision 0025)
  const fixed = renderModel_build(typeKey);
  if (fixed) return fixed;
  if (typeKey === 'grass') {
    const g = new THREE.Group();
    const grass = renderGrass_build();
    grass.name ||= 'grass';
    g.add(grass);
    return g;
  }
  if (typeKey === 'egg') return renderSpecies_build({ shape: 2, hue: 45, size: 0.35, kind: 'swimmer' });
  return renderSpecies_build(look ?? { shape: 0, hue: 300, size: 0.4 });
}
