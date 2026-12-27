// @file The squirt's vertex GLSL: any liquid's material (renderLiquid) on something small and round (a jet, a drop) or on a thin film (a puddle), as if the sea were shrunk to its size.
//
// The liquid's numbers are tuned for a basin of units. Here depth, place and waves are measured in `uMini` units, so every
// setting (bands, waves, caps, ripples, foam, crust, glow, halo) means the same, in miniature. A round thing is as deep as
// it is thick where you look through it: deep color in the middle, shore foam along its outline.
import { renderLiquidShader_VERTEX } from './renderLiquidShader';

/** The sea's own uniforms, varyings and wave function, with another `main`. */
export const renderLiquidSquirtShader_VERTEX = /* glsl */ `
uniform float uHaloSurfaceSize;
uniform float uMini;
attribute vec2 aLocal;
attribute vec3 aAxis;
attribute float aRound;
${renderLiquidShader_VERTEX.slice(0, renderLiquidShader_VERTEX.indexOf('#ifdef SPHERE'))}
void main() {
  float deep = aDepth / uMini;
  vec2 p = aLocal / uMini;
  vec3 up = normal;
  vec3 side = cross(up, aAxis);
  side = dot(side, side) > 0.001 ? normalize(side) : vec3(1.0, 0.0, 0.0);
  float h = uWaveHeight * (uShoreCalm > 0.0 ? smoothstep(0.0, uShoreCalm, deep) : 1.0);
  h = min(h, max(deep, 0.0) * 0.3);
#ifdef HALO_ONLY
  h = 0.0;
#endif
  vec3 offset = vec3(0.0);
  vec3 n = vec3(0.0, 1.0, 0.0);
  liquid_wave(uWaveDirection, uWaveLength, h, p, offset, n);
  liquid_wave(uWaveDirection + 0.6, uWaveLength * 0.62, h * 0.55, p, offset, n);
  liquid_wave(uWaveDirection - 0.9, uWaveLength * 0.41, h * 0.35, p, offset, n);
  liquid_wave(uWaveDirection + 1.7, uWaveLength * 0.27, h * 0.2, p, offset, n);
  vec3 moved = position + (side * offset.x + up * offset.y + aAxis * offset.z) * uMini;
#ifdef HALO_ONLY
  // A shell round the jet, as wide as its glow reaches.
  float glow = uHaloSurfaceSize * 3.0 * uMini;
  moved += up * glow * aRound;
#endif
  vec4 world = modelMatrix * vec4(moved, 1.0);
  vec3 look = normalize(cameraPosition - world.xyz);
  float face = max(dot(normalize(mat3(modelMatrix) * up), look), 0.0);
  vDepth = deep + offset.y;
  if (aRound > 0.5) {
#ifdef HALO_ONLY
    float away = (aDepth + glow) * sqrt(max(1.0 - face * face, 0.0));
    vDepth = away < aDepth ? 2.0 * sqrt(aDepth * aDepth - away * away) / uMini : (aDepth - away) / uMini;
#else
    vDepth = 2.0 * deep * face + 0.001;
#endif
  }
  vCrest = h > 0.0 ? clamp(offset.y / (h * 2.1), 0.0, 1.0) : 0.0;
  vLocal = p;
  vWorld = world.xyz;
  vNormal = normalize(mat3(modelMatrix) * normalize(side * n.x + up * n.y + aAxis * n.z));
  vPlanet = position;
  vUp = vec3(0.0, 1.0, 0.0);
  vAxisX = normalize(mat3(modelMatrix) * side);
  vAxisY = vNormal;
  vAxisZ = normalize(mat3(modelMatrix) * aAxis);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;
