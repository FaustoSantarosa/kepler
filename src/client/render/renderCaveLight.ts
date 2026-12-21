// @file Light in caves: daylight comes in through the holes and dies out along the cave, lava lights the rock near it,
// and where the viewer stands in the dark the sky fill drops and the chest lamps come on.
//
// Openness: 1 under a hole … 0 deep inside, per cell (renderCaveLight_openness), a vertex attribute of the cave meshes
// (`aOpen`). Their materials scale the sun and the sky fill by it; the lamps' spot lights stay as they are.
import * as THREE from 'three';

/** How far daylight reaches in from a hole (cells, ~0.55 units each). */
const DAYLIGHT_CELLS = 12;
/** Sky fill left in the deepest dark (share of the outside's). */
export const renderCaveLight_DARK = 0.12;
/** Height over the lava at which its glow on the rock has faded to ~1/3 (world units), and its strength. */
const GLOW_HEIGHT = 0.9;
const GLOW = 0.9;
/** How fast the viewer's eyes and lamp follow the light (per s). */
const FOLLOW_RATE = 3;

let openness: Float32Array | null = null;
/** The viewer's own openness, smoothed. */
let viewer = 1;
/** Undoes the viewer's dimmed sky fill on the cave meshes, which carry their own. */
const uCaveFill = { value: 1 };

/** Openness per cell: hops from the nearest hole through cave cells (`kind` 0 = rock, 2 = hole), eased to 0. */
export function renderCaveLight_openness(triangles: Uint32Array, kind: Uint8Array): Float32Array {
  const n = kind.length;
  const near: number[][] = Array.from({ length: n }, () => []);
  for (let t = 0; t < triangles.length; t++) {
    const next = t % 3 === 2 ? t - 2 : t + 1; // every edge is seen once each way round
    if (kind[triangles[t]] !== 0 && kind[triangles[next]] !== 0) near[triangles[t]].push(triangles[next]);
  }
  const hops = new Int32Array(n).fill(-1);
  const queue: number[] = [];
  for (let c = 0; c < n; c++) if (kind[c] === 2) (hops[c] = 0, queue.push(c));
  for (let i = 0; i < queue.length; i++) {
    for (const m of near[queue[i]]) if (hops[m] < 0) (hops[m] = hops[queue[i]] + 1, queue.push(m));
  }
  const open = new Float32Array(n);
  for (let c = 0; c < n; c++) if (hops[c] >= 0) open[c] = Math.max(0, 1 - Math.max(0, hops[c] - 1) / DAYLIGHT_CELLS) ** 2;
  return open;
}

/** The planet's openness for the viewer (null: no caves). */
export function renderCaveLight_setWorld(open: Float32Array | null): void {
  openness = open;
  viewer = 1;
  uCaveFill.value = 1;
}

/** Each frame: how much daylight reaches the viewer (0..1) from the cell and layer they are on, smoothed. */
export function renderCaveLight_viewer(layer: number, cell: number, dt: number): number {
  const target = layer === 0 && openness && cell >= 0 ? openness[cell] : 1;
  viewer += (target - viewer) * (1 - Math.exp(-FOLLOW_RATE * dt));
  uCaveFill.value = 1 / renderCaveLight_fill(viewer);
  return viewer;
}

/** The share of the sky fill left at an openness. */
export function renderCaveLight_fill(open: number): number {
  return renderCaveLight_DARK + (1 - renderCaveLight_DARK) * open;
}

/** Glow per cell from a glowing liquid at `level` on rock at `radii` (distances from the center). */
export function renderCaveLight_glow(height: number): number {
  return GLOW * Math.exp(-Math.max(0, height) / GLOW_HEIGHT);
}

/** Makes a cave mesh's material read `aOpen` (daylight) and `aGlow` (rgb light from lava). */
export function renderCaveLight_material(material: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uCaveFill = uCaveFill;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aOpen;\nattribute vec3 aGlow;\nvarying float vOpen;\nvarying vec3 vGlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOpen = aOpen;\nvGlow = aGlow;');
    // The sun reaches a little farther in than the sky fill (slanted beams); near the viewer its shadow map does the rest.
    const lights = THREE.ShaderChunk.lights_fragment_begin.replace(
      'getDirectionalLightInfo( directionalLight, directLight );',
      'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= min( 1.0, vOpen * 2.0 );',
    );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uCaveFill;\nvarying float vOpen;\nvarying vec3 vGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow;')
      .replace('#include <lights_fragment_begin>', lights)
      .replace('#include <lights_fragment_end>', `irradiance *= mix( ${renderCaveLight_DARK.toFixed(3)}, 1.0, vOpen ) * uCaveFill;\n#include <lights_fragment_end>`);
  };
  material.customProgramCacheKey = () => 'renderCaveLight';
  return material;
}
