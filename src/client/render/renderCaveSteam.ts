// @file Steam over cave holes whose cave holds another air or liquid than the outside (the game says which): big, slow, very see-through bubbles in the color of the cave's ambient. Drawing only.
//
// Motion, size and opacity: `caveSteam` in renderParticles.config.json (its rate is per hole cell; tuned in the
// parametric lab, model `particles`). One particle system per ambient, since a system has one color.
import * as THREE from 'three';
import { renderClouds_gasMaterial } from './renderClouds';
import { renderLiquid_PRESETS } from './renderLiquid';
import { renderParticles_create, renderParticles_dispose, renderParticles_emit, renderParticles_KINDS, renderParticles_update } from './renderParticles';
import type { RenderParticles } from './renderParticles';
import { renderSky_color } from './renderSky';
import { type RenderTerrainInput, renderTerrain_cellDirection } from './renderTerrain';

/** One steaming hole: the cave's ambient (an air, or a liquid preset's name), its cells and where the steam starts over each (z units). */
export interface RenderCaveSteamVent {
  ambient: string;
  cells: readonly number[];
  levels: readonly number[];
}

/** How far the ambient's own color is lightened toward white (0..1). */
const PALE = 0.1;
/** Drawn after the seas (order 2), so steam over a liquid is not painted over. */
const ORDER = 4;
/** A new planet's steam is already in the air: this many seconds are played at once, in steps of STEP. */
const WARM_UP_SECONDS = 20;
const STEP = 0.1;

interface RenderCaveSteamSource {
  system: RenderParticles;
  /** Per hole cell: where its bubbles start and which way is up. */
  spots: { at: THREE.Vector3; up: THREE.Vector3 }[];
}

let systems = new Map<string, RenderParticles>();
let sources: RenderCaveSteamSource[] = [];

/** A new planet's steaming holes; `parent` is the frame that turns with the planet (its origin the planet's center). */
export function renderCaveSteam_setWorld(world: RenderTerrainInput, vents: readonly RenderCaveSteamVent[], parent: THREE.Object3D): void {
  for (const system of systems.values()) {
    (system.mesh.material as THREE.Material).dispose();
    renderParticles_dispose(system);
  }
  systems = new Map();
  sources = vents.map((vent) => ({
    system: renderCaveSteam_system(vent.ambient, parent),
    spots: vent.cells.map((cell, i) => {
      const up = renderTerrain_cellDirection(world, cell);
      return { at: up.clone().multiplyScalar(world.radius + vent.levels[i] * world.zUnitSize), up };
    }),
  }));
  if (sources.length > 0) for (let t = 0; t < WARM_UP_SECONDS; t += STEP) renderCaveSteam_update(STEP);
}

/** Each frame: new bubbles from every steaming hole, then all of them drift, swell and fade. */
export function renderCaveSteam_update(dt: number): void {
  if (dt <= 0) return;
  for (const source of sources) {
    // One try per cell, each at a random cell: bubbles spread over the hole and still belong to one plume.
    for (let i = 0; i < source.spots.length; i++) {
      const { at, up } = source.spots[Math.floor(Math.random() * source.spots.length)];
      renderParticles_emit(source.system, source, at, up, 1, dt);
    }
  }
  for (const system of systems.values()) renderParticles_update(system, dt);
}

function renderCaveSteam_system(ambient: string, parent: THREE.Object3D): RenderParticles {
  const known = systems.get(ambient);
  if (known) return known;
  const color = renderCaveSteam_color(ambient);
  const system = renderParticles_create(parent, { ...renderParticles_KINDS.caveSteam, colorStart: color, colorEnd: color }, renderClouds_gasMaterial());
  system.mesh.name = 'caveSteam';
  system.mesh.renderOrder = ORDER;
  systems.set(ambient, system);
  return system;
}

/** The ambient's color as steam (0..255 each): a liquid's shallow color or an air's sky color, paler. */
function renderCaveSteam_color(ambient: string): [number, number, number] {
  const liquid = renderLiquid_PRESETS[ambient];
  const hex = new THREE.Color(liquid ? liquid.shallowColor : renderSky_color(ambient)).lerp(new THREE.Color(0xffffff), PALE).getHex();
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}
