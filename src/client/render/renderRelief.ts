// @file The relief of the ground and caves stood on (decision 0079): seven little hexagons per cell with flat tops at slightly different heights,
// worked out in the pixel shader (rims tilt the light, a higher tile darkens and shades its neighbour). Looks only: the game's heights stay.
//
// No texture and no new triangles; vertices are repeated per triangle, because each corner must know which corner it is.
import * as THREE from 'three';
import { renderQuality_on } from './renderQuality';
import data from './renderRelief.config.json';
import type { RenderReliefTiles } from './renderReliefTiles';
import { renderReliefTiles_build } from './renderReliefTiles';

/** The look (tuned in the ground lab). */
export interface RenderReliefLook {
  /** From the lowest to the highest tile (world units; a cell is ~0.55 wide). */
  depth: number;
  /** Width of the sloped rim (share of a tile's half width, 0..1). */
  bevel: number;
  /** Darkening at the foot of a higher tile, and lightness by height (0..1). */
  crease: number;
  tint: number;
  /** All corner tiles at one height, only the cells' middle tiles differ. */
  evenCorners: boolean;
}

export const renderRelief_CONFIG: RenderReliefLook = data;

const uniforms = { uTileOn: { value: 1 }, uTileDepth: { value: 0 }, uTileBevel: { value: 0.1 }, uTileCrease: { value: 0 }, uTileTint: { value: 0 } };

/** Gives a mesh of the game (ground, cave floor or ceiling) the relief, in place. */
export function renderRelief_apply(mesh: THREE.Mesh): void {
  const flat = mesh.geometry;
  renderRelief_look();
  mesh.geometry = renderRelief_geometry(flat, renderReliefTiles_build(flat, renderRelief_CONFIG.evenCorners));
  mesh.material = renderRelief_material(mesh.material as THREE.MeshStandardMaterial);
  flat.dispose();
  renderRelief_watch(mesh);
}

/** Low quality draws it flat: a uniform decides, so switching needs no new shader (no hitch). */
export function renderRelief_watch(mesh: THREE.Mesh): void {
  mesh.onBeforeRender = () => (uniforms.uTileOn.value = renderQuality_on('relief') ? 1 : 0);
}

/** The config's numbers into every relief at once (heights of the tiles apart: those are built in). */
export function renderRelief_look(): void {
  const look = renderRelief_CONFIG;
  uniforms.uTileDepth.value = look.depth;
  uniforms.uTileBevel.value = Math.max(0.005, look.bevel / 3); // a tile's half width is 1/3 in barycentric numbers
  uniforms.uTileCrease.value = look.crease;
  uniforms.uTileTint.value = look.tint;
}

/** The mesh's geometry with every triangle on its own, knowing its corners and the heights of the 7 tiles it touches. */
export function renderRelief_geometry(source: THREE.BufferGeometry, tiles: RenderReliefTiles): THREE.BufferGeometry {
  const geometry = source.toNonIndexed(); // position, color, smooth normals and the caves' light come along
  const count = tiles.corner.length;
  const corner = new Uint8Array(count * 12);
  const heights = new Int8Array(count * 12);
  const beyond = new Int8Array(count * 12);
  for (let t = 0; t < count; t++) {
    for (let k = 0; k < 3; k++) {
      const at = (t * 3 + k) * 4;
      corner[at + k] = 255;
      for (let i = 0; i < 3; i++) {
        heights[at + i] = Math.round(tiles.cell[tiles.triangles[t * 3 + i]] * 127);
        beyond[at + i] = Math.round(tiles.beyond[t * 3 + i] * 127);
      }
      heights[at + 3] = Math.round(tiles.corner[t] * 127);
    }
  }
  geometry.setAttribute('aTileCorner', new THREE.BufferAttribute(corner, 4, true));
  geometry.setAttribute('aTileHeights', new THREE.BufferAttribute(heights, 4, true));
  geometry.setAttribute('aTileBeyond', new THREE.BufferAttribute(beyond, 4, true));
  return geometry;
}

const VERTEX = `
attribute vec4 aTileCorner;
attribute vec4 aTileHeights;
attribute vec4 aTileBeyond;
varying vec3 vTile;
varying vec4 vTileHeights;
varying vec3 vTileBeyond;`;

const FRAGMENT = `
varying vec3 vTile;
varying vec4 vTileHeights;
varying vec3 vTileBeyond;
uniform float uTileOn, uTileDepth, uTileBevel, uTileCrease, uTileTint;
float tileOwn, tileNear, tileNearHeight, tileShade, tilePixel;
float tileRim = 0.0;
vec3 tileUp;
vec3 tileNearOut, tileSun;
// One border of the pixel's tile: how far (barycentric), the tile past it, the way out (view space; its length: barycentric per world unit).
void tileBorder( float far, float height, vec3 out_ ) {
  if ( far < tileNear ) { tileNear = far; tileNearHeight = height; tileNearOut = out_; }
  // A higher tile toward the sun throws its shadow this far in (tileSun: along the ground per unit of height).
  float reach = max( height - tileOwn, 0.0 ) * 0.5 * uTileDepth * dot( tileSun, out_ );
  tileShade = max( tileShade, smoothstep( 0.0, 2.0 * tilePixel, reach - far ) );
}`;

const RELIEF = `
tileShade = 0.0;
tileUp = normal;
if ( uTileOn > 0.0 ) {
  vec3 spread = fwidth( vTile );
  tilePixel = max( spread.x, max( spread.y, spread.z ) );
  vec3 px = dFdx( - vViewPosition ), py = dFdy( - vViewPosition );
  vec3 bx = dFdx( vTile ), by = dFdy( vTile );
  float seen = 1.0 - smoothstep( 0.10, 0.30, tilePixel ); // under ~4 pixels a tile it fades out: no shimmer far away
  if ( seen > 0.0 ) {
    vec3 face = normalize( cross( px, py ) );
    vec3 r1 = cross( py, face ), r2 = cross( face, px );
    float det = dot( px, r1 );
    vec3 ga = ( bx.x * r1 + by.x * r2 ) / det;
    vec3 gb = ( bx.y * r1 + by.y * r2 ) / det;
    vec3 gc = - ga - gb;
    tileNear = 1.0;
    tileSun = vec3( 0.0 );
    #if NUM_DIR_LIGHTS > 0
      vec3 sun = directionalLights[ 0 ].direction;
      float sunUp = dot( sun, normal );
      if ( sunUp > 0.0 ) tileSun = sun / max( sunUp, 0.12 );
    #endif
    const float B = 2.0 / 3.0;
    if ( vTile.x > B ) { tileOwn = vTileHeights.x; tileBorder( vTile.x - B, vTileHeights.w, - ga ); }
    else if ( vTile.y > B ) { tileOwn = vTileHeights.y; tileBorder( vTile.y - B, vTileHeights.w, - gb ); }
    else if ( vTile.z > B ) { tileOwn = vTileHeights.z; tileBorder( vTile.z - B, vTileHeights.w, - gc ); }
    else {
      tileOwn = vTileHeights.w;
      tileBorder( B - vTile.x, vTileHeights.x, ga );
      tileBorder( B - vTile.y, vTileHeights.y, gb );
      tileBorder( B - vTile.z, vTileHeights.z, gc );
      tileBorder( vTile.x, vTileBeyond.x, - ga );
      tileBorder( vTile.y, vTileBeyond.y, - gb );
      tileBorder( vTile.z, vTileBeyond.z, - gc );
    }
    float drop = ( tileOwn - tileNearHeight ) * 0.5;
    float rim = 1.0 - smoothstep( uTileBevel - tilePixel, uTileBevel + tilePixel, tileNear );
    tileRim = drop > 0.0 ? rim * seen : 0.0;
    normal = normalize( normal + tileNearOut * ( max( drop, 0.0 ) * uTileDepth / uTileBevel * rim * seen ) );
    float foot = max( - drop, 0.0 ) * ( 1.0 - min( 1.0, tileNear / uTileBevel ) );
    diffuseColor.rgb *= ( 1.0 + uTileTint * tileOwn * seen ) * ( 1.0 - uTileCrease * foot * seen );
    tileShade *= seen;
  }
}`;

const SUN = 'getDirectionalLightInfo( directionalLight, directLight );';
const LAMP = 'getSpotLightInfo( spotLight, geometryPosition, directLight );';
/** A rim tilted to a light that only grazes the real ground (or is behind it) stays dark: the shadow map draws stripes there. */
const GRAZE = 'mix( 1.0, smoothstep( 0.02, 0.25, dot( tileUp, directLight.direction ) ), tileRim )';

/** A copy of the mesh's material with the tiles added; whatever it already changed in the shader (cave light) stays. */
export function renderRelief_material(source: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const material = source.clone();
  material.onBeforeCompile = (shader, renderer) => {
    source.onBeforeCompile(shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>${VERTEX}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTile = aTileCorner.xyz;\nvTileHeights = aTileHeights;\nvTileBeyond = aTileBeyond.xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin) // the caves have put theirs in already
      .replace(SUN, `${SUN}\n\t\tdirectLight.color *= ( 1.0 - tileShade ) * ${GRAZE};`)
      .replace(LAMP, `${LAMP}\n\t\tdirectLight.color *= ${GRAZE};`)
      .replace('#include <common>', `#include <common>${FRAGMENT}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${RELIEF}`);
  };
  const key = source.customProgramCacheKey();
  material.customProgramCacheKey = () => `${key}+renderRelief`;
  return material;
}
