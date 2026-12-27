// @file The planet stood on: its ground, sea, caves and grass as one group, built when it is entered or ahead while the ship comes near.
import type * as THREE from 'three';
import { renderBodies_addCaves } from './renderBodies';
import { renderCaveMask_use } from './renderCaveMask';
import { renderGrass_field, renderGrass_groundTint } from './renderGrass';
import { renderStock_holder } from './renderStock';
import { renderTerrain_build, renderTerrain_caves } from './renderTerrain';
import { renderWarm_pass } from './renderWarm';
import type { RenderWorldScene } from './renderWorld';

/** The planet the ship is coming near to, built but not entered. */
let ahead: { key: string; group: THREE.Group } | null = null;

const renderPlanet_build = (world: RenderWorldScene): THREE.Group =>
  renderTerrain_build({ ...world, tint: world.grass ? renderGrass_groundTint(world.grass, world.ground.length) : undefined });

/**
 * The ship comes near a body: one piece of work per call, so no frame waits for all of it. Step 0: the far body gets its
 * holes and caves; step 1: its ground, sea and caves as stood on. Both are drawn once out of sight, so the graphics card has them.
 */
export function renderPlanet_approach(index: number, world: RenderWorldScene, step: number): void {
  if (step === 0) {
    const body = renderBodies_addCaves(index);
    if (body) renderWarm_pass(body, 0);
    return;
  }
  if (!world.key || ahead?.key === world.key) return;
  if (ahead) renderPlanet_free(ahead.group);
  ahead = { key: world.key, group: renderPlanet_build(world) };
  renderStock_holder().add(ahead.group);
  renderWarm_pass(ahead.group, 0);
}

/** A CB's caves kept hidden for the run: caves are built on approach, but their programs must be compiled at the start. */
export function renderPlanet_caves(world: RenderWorldScene): void {
  if (!world.cave) return;
  // As stood on (with relief) and as on a body coming near (without): two programs.
  for (const far of [false, true]) renderStock_holder().add(renderTerrain_caves({ ...world, far }, world.cave));
}

/** The entered planet's group and its grass (null: none), the one built ahead when it is this planet's. */
export function renderPlanet_enter(world: RenderWorldScene): { group: THREE.Group; grass: THREE.Group | null } {
  const ready = ahead && ahead.key === world.key ? ahead.group : null;
  if (ready) ahead = null;
  const group = ready ?? renderPlanet_build(world);
  renderCaveMask_use(group);
  const grass = renderGrass_field(world, world.grass, world.key);
  if (grass) group.add(grass);
  return { group, grass };
}

/** Frees a planet left behind (its grass, kept for the run, taken out first). Materials stay: their programs are shared. */
export function renderPlanet_free(group: THREE.Group, grass: THREE.Object3D | null = null): void {
  group.removeFromParent();
  if (grass) group.remove(grass);
  group.traverse((object) => (object as THREE.Mesh).geometry?.dispose());
}
