// @file Meshes for each thing type: fixed models come from data (renderModel), generated species from their look numbers. Built per call.
import * as THREE from 'three';
import { renderBook_build } from './renderBook';
import { renderDome_build } from './renderDome';
import { renderDwelling_build } from './renderDwelling';
import { renderGrass_build } from './renderGrass';
import { renderModel_build, renderModel_data } from './renderModel';
import { renderRobotGame_build, renderRobotGame_memory, renderRobotGame_piece } from './renderRobotGame';
import { renderImmortal_build } from './renderImmortal';
import { renderKinds_build, renderKinds_is, renderKinds_key } from './renderKinds';
import { renderShipGame_build } from './renderShipGame';
import { renderSuitLights_add } from './renderSuitLights';
import type { RenderSpeciesLook } from './renderSpecies';
import { renderSpecies_build } from './renderSpecies';

export type RenderShapesLook = RenderSpeciesLook;

/** The fixed (not generated) type keys with a model of their own (renderModels.config.json), for the model lab. */
export const renderShapes_FIXED_KEYS = Object.keys(renderModel_data()).filter((key) => key !== 'astronaut');

/** Type keys drawn as generated models (decisions 0024, 0025, 0026), and what glows with a halo: not instanced, one object each. */
export const renderShapes_GENERATED = ['ship', 'otherShip', 'base', 'robot', 'otherRobot', 'dwelling', 'robotPart', 'blackBox', 'deadRobot', 'book', 'immortal'];

/** A new object for a type key. Its local +Y is up, +Z is facing; origin at its feet. `group`: whose model (another mission's, an alien species'; renderAssets); `part`: which loose part of that robot; `fitted`: a robot's fitted parts (renderRobotGame_build). */
export function renderShapes_build(typeKey: string, look?: RenderShapesLook, group = 0, part = 0, fitted: readonly number[] = []): THREE.Object3D {
  if (typeKey === 'ship') return renderShipGame_build(); // the crew ship is generated (decision 0024)
  if (typeKey === 'otherShip') return renderShipGame_build(group); // a variation of the crew's (decision 0026), or an alien design
  if (typeKey === 'base') return renderDome_build(group); // placeholder dome: the crew's, a variation (decision 0026), or an alien design
  if (typeKey === 'robot' || typeKey === 'otherRobot') return renderRobotGame_build(group, fitted); // generated robot (decision 0032): the crew's, a variation (decision 0026), or an alien design
  if (typeKey === 'robotPart') return renderRobotGame_piece(group, part); // a loose part of that robot (gameRobotKit_part)
  if (typeKey === 'blackBox' || typeKey === 'deadRobot') return renderRobotGame_memory(group, typeKey === 'deadRobot'); // records (gameTales_drawn)
  if (typeKey === 'immortal') return renderImmortal_build(group);
  if (typeKey === 'book') return renderBook_build(group);
  if (typeKey === 'dwelling') return renderDwelling_build(group); // placeholder alien dwelling (decision 0025)
  if (renderKinds_is(typeKey)) return renderKinds_build(typeKey); // one of the entered CB's kinds: rocks, trees, fruit… (renderKinds_key)
  const fixed = renderModel_build(typeKey);
  const pack = fixed && (typeKey === 'jetpack' || typeKey === 'backpack') && fixed.children.find(({ name }) => name === 'packBack' || name === 'back');
  if (pack) renderSuitLights_add(pack, typeKey === 'jetpack');
  if (fixed) return fixed;
  if (typeKey === 'grass') {
    const g = new THREE.Group();
    const grass = renderGrass_build();
    grass.name ||= 'grass';
    g.add(grass);
    return g;
  }
  const kind = renderKinds_key(typeKey, 0);
  if (kind !== typeKey) return renderKinds_build(kind); // any of them
  if (typeKey === 'record') return renderSpecies_build({ shape: 1, hue: 190, size: 1, kind: 'tied' }); // placeholder: whatever keeps a record and is not a book, a black box or a dead robot (gameTales_drawn)
  return renderSpecies_build(look ?? { shape: 0, hue: 300, size: 0.4 });
}
