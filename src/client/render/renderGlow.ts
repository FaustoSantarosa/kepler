// @file Halos as one mesh: many soft glows (renderHalo's look) drawn in one call, also inside instanced things (glowing rocks), where sprites cannot be. Each is a square that faces the camera round its middle.
import * as THREE from 'three';
import { renderHalo_GLSL, renderHalo_uniforms } from './renderHalo';
import { renderSeeThrough_add } from './renderSeeThrough';

/** One glow, in the space of the thing it is on: its middle, the radius of what glows, its color. */
export interface RenderGlowSpot {
  at: THREE.Vector3;
  radius: number;
  color: THREE.ColorRepresentation;
}

const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];
/** Corners of a glow in its mesh, for whoever shows only the first ones (geometry.setDrawRange). */
export const renderGlow_CORNERS = CORNERS.length;

let material: THREE.ShaderMaterial | null = null;

/** A mesh of these glows, to add to the glowing thing. It casts no shadow, is never picked and adds nothing to its thing's size. */
export function renderGlow_build(spots: readonly RenderGlowSpot[]): THREE.Mesh {
  const [middles, corners, colors]: number[][] = [[], [], []];
  for (const { at, radius, color } of spots) {
    const { r, g, b } = new THREE.Color(color);
    for (const [x, y] of CORNERS) {
      middles.push(at.x, at.y, at.z);
      corners.push(x, y, radius);
      colors.push(r, g, b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(middles, 3));
  geometry.setAttribute('corner', new THREE.Float32BufferAttribute(corners, 3));
  geometry.setAttribute('glow', new THREE.Float32BufferAttribute(colors, 3));
  const mesh = new THREE.Mesh(geometry, renderGlow_material());
  mesh.name = 'glow';
  mesh.raycast = () => {};
  mesh.frustumCulled = false; // its corners are only spread out in the shader
  Object.assign(mesh.userData, { noShadowCast: true, noBounds: true, overlay: true });
  return mesh;
}

/** The one material of all that lie still in their thing. */
function renderGlow_material(): THREE.ShaderMaterial {
  return (material ??= renderGlow_make());
}

/** A material of its own (`defines` COUNTED: only the glows whose `nth` is under their instance's color's red are lit, renderShipTankShape), for glows moved by a shader (renderBiotaSkin takes three.js's marks `common` and `begin_vertex`). */
export function renderGlow_make(defines: Record<string, number> = {}): THREE.ShaderMaterial {
  return renderSeeThrough_add(new THREE.ShaderMaterial({
    defines,
    uniforms: { ...renderHalo_uniforms },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
#include <common>
attribute vec3 corner;
attribute vec3 glow;
#ifdef COUNTED
attribute float nth;
#endif
uniform float uHaloSpread;
varying vec2 vAt;
varying vec3 vGlow;
void main() {
  #include <begin_vertex>
  mat4 place = modelViewMatrix;
  #ifdef USE_INSTANCING
  place = modelViewMatrix * instanceMatrix;
  #endif
  vec4 seen = place * vec4(transformed, 1.0);
  vAt = corner.xy * uHaloSpread;
  vGlow = glow;
  seen.xy += vAt * corner.z * length(place[0].xyz);
  #if defined(COUNTED) && defined(USE_INSTANCING_COLOR)
  if (nth >= instanceColor.r) seen.xy = vec2(0.0); // out: no size
  #endif
  gl_Position = projectionMatrix * seen;
}
`,
    fragmentShader: /* glsl */ `
${renderHalo_GLSL}
varying vec2 vAt;
varying vec3 vGlow;
void main() {
  float fade = renderHalo_glow(length(vAt));
  if (fade <= 0.0) discard;
  gl_FragColor = vec4(vGlow, min(1.0, fade));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`,
  }), { vertexHead: 'varying vec2 vAt;', vertexEnd: 'gl_Position = projectionMatrix * seen;', place: 'seen.xyz', fragmentHead: 'varying vec2 vAt;', fragmentStart: 'float fade = renderHalo_glow(length(vAt));' });
}

