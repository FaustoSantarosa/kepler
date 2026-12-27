// @file The moving ice of a sea (decision 0088): one still sheet over every cell that ever freezes, sunk under the water by its shader where the season leaves the sea open, so nothing is rebuilt when it freezes or melts. The sea's shader reads the same numbers: calm toward the ice, not drawn under it.
import * as THREE from 'three';
import { renderLiquidSphere_ICE_RISE } from './renderLiquidSphere';
import { renderRelief_apply } from './renderRelief';
import type { RenderTerrainInput } from './renderTerrain';

/** The ice for drawing (the game's gameIce_view). Frozen where cold − lean × season > 0 (degrees). */
export interface RenderIceInput {
  /** Its top (z units) and its color in the palette. */
  top: number;
  material: number;
  /** Per cell: 1 where it comes and goes. */
  moving: Uint8Array;
  cold: Float32Array;
  lean: Float32Array;
  /** The season now (−1 … 1): one object for everything drawn of a body, set each frame by whoever made it. */
  season: { value: number };
}

/** Under the lowest sea its open cells lie this far (z units), out of sight. */
const SUNK = 6;

/** Each cell's two numbers for the shaders. */
export function renderIce_attribute(ice: RenderIceInput): THREE.BufferAttribute {
  const data = new Float32Array(ice.cold.length * 2);
  for (let c = 0; c < ice.cold.length; c++) data.set([ice.cold[c], ice.lean[c]], c * 2);
  return new THREE.BufferAttribute(data, 2);
}

/** Whether a cell is under moving ice now (as the game's rules have it). */
export function renderIce_frozen(ice: RenderIceInput, cell: number): boolean {
  return ice.moving[cell] === 1 && ice.cold[cell] - Math.trunc(ice.lean[cell] * ice.season.value) > 0;
}

/** The sheet of a body: directions of its cells, and what the terrain is built from. */
export function renderIce_sheet(input: RenderTerrainInput, ice: RenderIceInput, directions: Float32Array): THREE.Mesh {
  const count = input.ground.length;
  const position = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const color = new THREE.Color(input.palette[ice.material] ?? input.palette[0]).multiplyScalar(0.85 + ice.top / 400);
  for (let c = 0; c < count; c++) {
    // Toward a shore lower than the ice it slopes down to it.
    const top = renderIce_isShore(input, c) ? Math.min(ice.top, input.ground[c]) : ice.top;
    const r = input.radius + top * input.zUnitSize + LIFT;
    for (let k = 0; k < 3; k++) position[c * 3 + k] = directions[c * 3 + k] * r;
    colors.set([color.r, color.g, color.b], c * 3);
  }
  const index: number[] = [];
  const { triangles } = input;
  for (let t = 0; t < triangles.length; t += 3) if (ice.moving[triangles[t]] || ice.moving[triangles[t + 1]] || ice.moving[triangles[t + 2]]) index.push(triangles[t], triangles[t + 1], triangles[t + 2]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(directions.slice(), 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aIce', renderIce_attribute(ice));
  geometry.setIndex(index);
  const mesh = new THREE.Mesh(geometry, renderIce_material(ice, renderIce_drop(input, ice)));
  mesh.name = 'ice';
  mesh.receiveShadow = true;
  if (!input.far) renderRelief_apply(mesh);
  return mesh;
}

/** A hair over the ice that never melts, where both meet. */
const LIFT = 0.004;

/** Land at the sea's edge (not its floor). */
function renderIce_isShore(input: RenderTerrainInput, cell: number): boolean {
  return input.seaLevel !== null && input.ground[cell] >= input.seaLevel;
}

/** How far down the sheet goes where the sea is open (world units): from its top, over the highest tide, to under the lowest (half as far below the mean). */
function renderIce_drop(input: RenderTerrainInput, ice: RenderIceInput): number {
  const over = ice.top - (input.seaLevel ?? ice.top);
  return (over + Math.ceil(over / 2) + SUNK) * input.zUnitSize;
}

function renderIce_material(ice: RenderIceInput, drop: number): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uIceSeason = ice.season;
    shader.uniforms.uIceDrop = { value: drop };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec2 aIce;\nuniform float uIceSeason;\nuniform float uIceDrop;\nvarying float vIceRise;\n${renderLiquidSphere_ICE_RISE}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvIceRise = ice_rise(aIce.x - aIce.y * uIceSeason);\ntransformed -= normalize(position) * uIceDrop * (1.0 - vIceRise);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vIceRise;')
      .replace('#include <color_fragment>', `#include <color_fragment>
if (vIceRise < 0.01) discard; // open sea all around
float iceBank = 1.0 - smoothstep(0.9, 1.0, vIceRise);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), 0.55 * step(0.5, iceBank)); // its bank is paler`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
normal = normalize(mix(normal, normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), iceBank));`);
  };
  material.customProgramCacheKey = () => 'renderIce';
  return material;
}

/** The sea under it: its material and geometry get the ice's numbers (renderLiquidSphere and renderLiquidShader, ICE). */
export function renderIce_onSea(sea: THREE.Mesh, ice: RenderIceInput): void {
  const material = sea.material as THREE.ShaderMaterial;
  material.uniforms.uIceSeason = ice.season;
  material.defines = { ...material.defines, ICE: 1 };
  sea.geometry.setAttribute('aIce', renderIce_attribute(ice));
}
