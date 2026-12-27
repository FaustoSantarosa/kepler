// @file The liquid shader's parts for a whole planet's sea (renderLiquidShader with SPHERE): the vertex main (tide, waves
// over the sphere, planet-frame varyings) and the fragment's chart blend. Spliced into renderLiquidShader.

/**
 * GLSL: how far up the ice's sheet (renderIce) stands at a point `degrees` under freezing: 1 = frozen, at the height it is walked on; 0 = open sea,
 * the sheet out of sight under the water. Between a frozen cell and an open one the ice slopes into the sea; freezing, it rises.
 */
export const renderLiquidSphere_ICE_RISE = /* glsl */ `float ice_rise(float degrees) { return smoothstep(-1.0, 0.2, degrees); }`;

/** GLSL: the fragment's part of the ice (nothing without ICE): no sea under it, from a little in from its bank. */
export const renderLiquidSphere_ICE_GLSL = /* glsl */ `#ifdef ICE
varying float vIceRise;
#endif

`;
export const renderLiquidSphere_ICE_MAIN = /* glsl */ `#ifdef ICE
  if (vIceRise > 0.98) discard;
#endif
`;

/** GLSL: the SPHERE vertex main (uses the vertex shader's uniforms, `aDepth` and varyings). */
export const renderLiquidSphere_VERTEX_MAIN = /* glsl */ `
// Depth × this for color, foam and calm (the shore stays where the water meets the ground): planets' seas are a few
// z units deep, the presets are tuned for the lab's basin.
uniform float uDepthScale;
#ifdef ICE
// Degrees under freezing (renderIce): the sea lies calm toward its ice.
attribute vec2 aIce;
uniform float uIceSeason;
varying float vIceRise;
${renderLiquidSphere_ICE_RISE}
#endif
// One wave running over the sphere: a plane wave through the planet along a 3D heading; height and slope only.
void liquid_sphereWave(vec3 dir, float len, float amp, vec3 p, inout float height, inout vec3 slope) {
  float k = 6.2831853 / max(len, 0.05);
  float f = k * (dot(dir, p) - sqrt(9.8 / k) * uWaveSpeed * uTime);
  height += amp * sin(f);
  slope += amp * k * cos(f) * dir;
}

void main() {
#ifdef CAVE
  vOpen = aOpen;
#endif
  vec3 up = normalize(position);
  // Tide as worldTide_offset: each puller adds height × (3cos²θ − 1) / 2 (θ from it), × this liquid's response.
  float tide = 0.0;
  for (int i = 0; i < 4; i++) {
    float tc = dot(up, uTideDirs[i]);
    tide += uTideHeights[i] * (1.5 * tc * tc - 0.5);
  }
  tide *= uTideResponse;
  float depth = (aDepth + tide) * uDepthScale;
  float h = uWaveHeight * (uShoreCalm > 0.0 ? smoothstep(0.0, uShoreCalm, depth) : 1.0);
#ifdef ICE
  float ice = aIce.x - aIce.y * uIceSeason;
  vIceRise = ice_rise(ice);
  h *= 1.0 - smoothstep(-6.0, 0.0, ice);
#endif
  float a = uWaveDirection;
  float height = 0.0;
  vec3 slope = vec3(0.0);
  liquid_sphereWave(normalize(vec3(cos(a), 0.35, sin(a))), uWaveLength, h, position, height, slope);
  liquid_sphereWave(normalize(vec3(cos(a + 0.6), -0.5, sin(a + 0.6))), uWaveLength * 0.62, h * 0.55, position, height, slope);
  liquid_sphereWave(normalize(vec3(cos(a - 0.9), 0.8, sin(a - 0.9))), uWaveLength * 0.41, h * 0.35, position, height, slope);
  liquid_sphereWave(normalize(vec3(cos(a + 1.7), -0.2, sin(a + 1.7))), uWaveLength * 0.27, h * 0.2, position, height, slope);
  vec3 normal = normalize(up - (slope - up * dot(slope, up)));
  vDepth = depth + height;
  vCrest = h > 0.0 ? clamp(height / (h * 2.1), 0.0, 1.0) : 0.0;
  vLocal = position.xz;
  vPlanet = position;
  mat3 turn = mat3(modelMatrix);
  vUp = normalize(turn * up);
  vAxisX = normalize(turn * vec3(1.0, 0.0, 0.0));
  vAxisY = normalize(turn * vec3(0.0, 1.0, 0.0));
  vAxisZ = normalize(turn * vec3(0.0, 0.0, 1.0));
  vec4 world = modelMatrix * vec4(position + up * (tide + height), 1.0);
  vWorld = world.xyz;
  vNormal = normalize(turn * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

/** GLSL: the SPHERE part of the fragment main: `shade`, the color from two planet-frame charts (no seam). */
export const renderLiquidSphere_FRAGMENT_SHADE = /* glsl */ `
  // The two planet-frame charts the normal leans on most, blended (the third's share is negligible but at 8 corners).
  vec3 w = pow(abs(normalize(vPlanet)), vec3(8.0));
  bool xMost = w.x >= w.y && w.x >= w.z;
  bool yMost = !xMost && w.y >= w.z;
  bool xNext = !xMost && (yMost ? w.x >= w.z : w.x >= w.y);
  bool yNext = !yMost && !xNext && (xMost ? w.y >= w.z : true);
  float w1 = xMost ? w.x : yMost ? w.y : w.z;
  float w2 = xNext ? w.x : yNext ? w.y : w.z;
  vec2 c1 = xMost ? vPlanet.yz : yMost ? vPlanet.zx : vPlanet.xy;
  vec2 c2 = xNext ? vPlanet.yz : yNext ? vPlanet.zx : vPlanet.xy;
  vec3 u1 = xMost ? vAxisY : yMost ? vAxisZ : vAxisX;
  vec3 v1 = xMost ? vAxisZ : yMost ? vAxisX : vAxisY;
  vec3 u2 = xNext ? vAxisY : yNext ? vAxisZ : vAxisX;
  vec3 v2 = xNext ? vAxisZ : yNext ? vAxisX : vAxisY;
  vec4 shade = (liquid_shade(c1, u1, v1) * w1 + liquid_shade(c2, u2, v2) * w2) / max(w1 + w2, 1e-6);`;
