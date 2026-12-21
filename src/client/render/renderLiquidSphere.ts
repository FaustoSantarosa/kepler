// @file The liquid vertex shader's main for a whole planet's sea (renderLiquidShader with SPHERE): tide, waves over
// the sphere, the planet-frame varyings the fragment's chart blend needs. Spliced into renderLiquidShader_VERTEX.

/** GLSL: the SPHERE vertex main (uses the vertex shader's uniforms, `aDepth` and varyings). */
export const renderLiquidSphere_VERTEX_MAIN = /* glsl */ `
// Depth × this for color, foam and calm (the shore stays where the water meets the ground): planets' seas are a few
// z units deep, the presets are tuned for the lab's basin.
uniform float uDepthScale;
// One wave running over the sphere: a plane wave through the planet along a 3D heading; height and slope only.
void liquid_sphereWave(vec3 dir, float len, float amp, vec3 p, inout float height, inout vec3 slope) {
  float k = 6.2831853 / max(len, 0.05);
  float f = k * (dot(dir, p) - sqrt(9.8 / k) * uWaveSpeed * uTime);
  height += amp * sin(f);
  slope += amp * k * cos(f) * dir;
}

void main() {
  vec3 up = normalize(position);
  // Tide as worldTide_offset: height × (3cos²θ − 1) / 2, θ from the tide-locked moon.
  float tc = dot(up, normalize(uTideDir));
  float tide = uTideHeight * (1.5 * tc * tc - 0.5);
  float depth = (aDepth + tide) * uDepthScale;
  float h = uWaveHeight * (uShoreCalm > 0.0 ? smoothstep(0.0, uShoreCalm, depth) : 1.0);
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
