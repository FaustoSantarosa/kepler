// @file The liquid surface's GLSL (water, methane, lava…): Gerstner waves, ripples, depth color and opacity, sky reflection, sun glint, crisp cartoon foam on top, glowing crust.
//
// One shader for every liquid: what makes lava differ from water is only the numbers (renderLiquid.config.json).
// Needs per vertex `aDepth`, the liquid's depth over the ground there (renderLiquid_geometry); below 0 the surface is cut
// away, so the shore follows the ground exactly. Reflections use the dome's sky (renderSkyDome_GLSL, shared uniforms).
// With SPHERE defined it covers a whole planet (renderLiquid_seaGeometry): up is away from the planet's center, the
// tide (uTideDir, uTideHeight) lifts and lowers it, waves run over the sphere, and ripples, foam and crust are drawn in
// two of three planet-frame charts blended by the normal, so their patterns wrap round with no seam.
import { renderHalo_GLSL } from './renderHalo';
import { renderLiquidFoam_GLSL } from './renderLiquidFoam';
import { renderLiquidSphere_VERTEX_MAIN } from './renderLiquidSphere';
import { renderSkyDome_GLSL } from './renderSkyDome';

const NOISE = /* glsl */ `
float liquid_hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float liquid_noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(liquid_hash(i), liquid_hash(i + vec2(1.0, 0.0)), u.x),
             mix(liquid_hash(i + vec2(0.0, 1.0)), liquid_hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float liquid_fbm(vec2 p) {
  float sum = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    sum += amp * liquid_noise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p;
    amp *= 0.5;
  }
  return sum / 0.9375;
}
// Cell noise: distance to the nearest and second nearest cell point (their difference is 0 on the cell edges).
vec2 liquid_cells(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float d1 = 8.0;
  float d2 = 8.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 r = g + vec2(liquid_hash(i + g), liquid_hash(i + g + 17.3)) - f;
      float d = dot(r, r);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
    }
  }
  return vec2(sqrt(d1), sqrt(d2));
}
`;

export const renderLiquidShader_VERTEX = /* glsl */ `
uniform float uTime;
uniform float uWaveHeight;
uniform float uWaveLength;
uniform float uWaveSpeed;
uniform float uWaveSteepness;
uniform float uWaveDirection;
uniform float uShoreCalm;
uniform vec3 uTideDir;
uniform float uTideHeight;
attribute float aDepth;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec2 vLocal;
varying float vDepth;
varying float vCrest;
varying vec3 vPlanet;
varying vec3 vUp;
varying vec3 vAxisX;
varying vec3 vAxisY;
varying vec3 vAxisZ;

// One Gerstner wave (GPU Gems 1, ch. 1): adds its offset and its share of the normal.
void liquid_wave(float angle, float len, float amp, vec2 p, inout vec3 offset, inout vec3 normal) {
  vec2 dir = vec2(cos(angle), sin(angle));
  float k = 6.2831853 / max(len, 0.05);
  float speed = sqrt(9.8 / k) * uWaveSpeed;
  float f = k * (dot(dir, p) - speed * uTime);
  float q = uWaveSteepness / max(k * amp * 4.0, 0.0001);
  q = min(q, 1.0 / max(k * amp * 4.0, 0.0001));
  float wa = k * amp;
  offset.x += q * amp * dir.x * cos(f);
  offset.z += q * amp * dir.y * cos(f);
  offset.y += amp * sin(f);
  normal.x -= dir.x * wa * cos(f);
  normal.z -= dir.y * wa * cos(f);
  normal.y -= q * wa * sin(f);
}

#ifdef SPHERE
${renderLiquidSphere_VERTEX_MAIN}
#else
void main() {
  // Waves die out in the shallows (over uShoreCalm units of depth).
  float calm = uShoreCalm > 0.0 ? smoothstep(0.0, uShoreCalm, aDepth) : 1.0;
  float h = uWaveHeight * calm;
#ifdef HALO_ONLY
  h = 0.0; // the halo sheet lies still on the shore
#endif
  vec2 p = position.xz;
  vec3 offset = vec3(0.0);
  vec3 normal = vec3(0.0, 1.0, 0.0);
  liquid_wave(uWaveDirection, uWaveLength, h, p, offset, normal);
  liquid_wave(uWaveDirection + 0.6, uWaveLength * 0.62, h * 0.55, p, offset, normal);
  liquid_wave(uWaveDirection - 0.9, uWaveLength * 0.41, h * 0.35, p, offset, normal);
  liquid_wave(uWaveDirection + 1.7, uWaveLength * 0.27, h * 0.2, p, offset, normal);
  vec3 moved = position + offset;
  vDepth = aDepth + offset.y;
  vCrest = h > 0.0 ? clamp(offset.y / (h * 2.1), 0.0, 1.0) : 0.0;
  vLocal = position.xz;
  vec4 world = modelMatrix * vec4(moved, 1.0);
#ifdef HALO_ONLY
  // Pulled toward the eye (as decals do): the ground bulges between grid points, and a sheet lying on it would
  // sink under it in thin strips, leaving unlit strips next to the halo that read as dark borders.
  world.xyz += normalize(cameraPosition - world.xyz) * 0.2;
#endif
  vWorld = world.xyz;
  vNormal = normalize(mat3(modelMatrix) * normalize(normal));
  vPlanet = position;
  vUp = vec3(0.0, 1.0, 0.0);
  vAxisX = vec3(1.0, 0.0, 0.0);
  vAxisY = vec3(0.0, 1.0, 0.0);
  vAxisZ = vec3(0.0, 0.0, 1.0);
  gl_Position = projectionMatrix * viewMatrix * world;
}
#endif
`;

export const renderLiquidShader_FRAGMENT = /* glsl */ `
${renderSkyDome_GLSL}
${renderHalo_GLSL}
${NOISE}
uniform float uTime;
uniform vec3 uShallowColor;
uniform vec3 uDeepColor;
uniform float uAbsorption;
uniform float uOpacityShallow;
uniform float uOpacityDeep;
uniform float uRippleScale;
uniform float uRippleStrength;
uniform float uRippleSpeed;
uniform vec2 uFlow;
uniform float uReflection;
uniform float uFresnelPower;
uniform float uSpecular;
uniform float uShininess;
uniform vec3 uEmissiveColor;
uniform float uEmissive;
uniform float uCrust;
uniform vec3 uCrustColor;
uniform float uCrustScale;
uniform float uPulse;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec2 vLocal;
varying float vDepth;
varying float vCrest;
varying vec3 vPlanet;
varying vec3 vUp;
varying vec3 vAxisX;
varying vec3 vAxisY;
varying vec3 vAxisZ;

// A step with an edge one pixel soft: crisp at any distance, no jagged stairs.
float liquid_step(float edge, float x) {
  float w = fwidth(x) * 0.75;
  return smoothstep(edge - w, edge + w, x);
}

${renderLiquidFoam_GLSL}

// Two layers of noise sliding different ways: small ripples on top of the waves.
float liquid_ripples(vec2 p) {
  float t = uTime * uRippleSpeed;
  return liquid_fbm(p * uRippleScale + vec2(t, t * 0.4)) * 0.6 + liquid_fbm(p * uRippleScale * 1.9 - vec2(t * 0.3, t * 0.9)) * 0.4;
}

// The surface's color at a point of a flat chart: local its coordinates, axisU / axisV the world directions the
// chart's axes run along (for the ripples' slope).
vec4 liquid_shade(vec2 local, vec3 axisU, vec3 axisV) {
  vec2 p = local - uFlow * uTime;
#ifdef SPHERE
  vec3 up = normalize(vUp);
#else
  vec3 up = normalize(uSkyUp);
#endif
  vec3 sun = normalize(uSkySun);
  vec3 v = normalize(cameraPosition - vWorld);
  float d = uSkyDaylight;

  // Ripple normal from the noise's slope.
  float e = 0.06 / max(uRippleScale, 0.05);
  float r0 = liquid_ripples(p);
  float rx = liquid_ripples(p + vec2(e, 0.0)) - r0;
  float rz = liquid_ripples(p + vec2(0.0, e)) - r0;
  vec3 n = normalize(vNormal - (axisU * rx + axisV * rz) / e * uRippleStrength * 0.1);
  // Light as renderLight: sun dimmed by its height, sky fill from overhead.
  vec3 sky = renderSkyDome_color(up);
  vec3 ambient = (0.3 + 0.65 * d) * mix(vec3(0.55), sky, 0.5);
  vec3 sunLight = uSkyGlow * (0.05 + 2.3 * d) * max(dot(n, sun), 0.0) / 3.1416;

  // Depth: the deeper (and the more slanted the look through it), the darker and less see-through.
  float path = vDepth / max(dot(v, up), 0.2);
  float k = 1.0 - exp(-path / max(uAbsorption, 0.01));
  vec3 color = mix(uShallowColor, uDeepColor, k) * (ambient + sunLight);
  float alpha = mix(uOpacityShallow, uOpacityDeep, k);

  // Crust (lava): cooled plates (cells, bent by noise) riding the flow, with glowing cracks between them and open
  // molten pools where the crust is thin. uCrust 0 = none … 1 = closed crust with hairline cracks.
  vec2 cp = p * uCrustScale;
  cp += (vec2(liquid_fbm(cp * 0.7), liquid_fbm(cp * 0.7 + 9.1)) - 0.5) * 1.1;
  vec2 cell = liquid_cells(cp);
  float edge = cell.y - cell.x;
  float crack = mix(0.45, 0.03, uCrust);
  float pools = smoothstep(0.25, 0.4, liquid_fbm(p * uCrustScale * 0.35 + 3.7) + (uCrust - 0.5) * 0.6);
  float crust = uCrust > 0.0 ? smoothstep(crack * 0.6, crack, edge) * pools : 0.0;
  float shine = 1.0 - crust;
  float c = edge;

  // Sky reflection (Fresnel) and the sun's glint.
  vec3 r = reflect(-v, n);
  if (dot(r, up) < 0.0) r -= 2.0 * dot(r, up) * up;
  float fresnel = 0.02 + 0.98 * pow(1.0 - max(dot(n, v), 0.0), uFresnelPower);
  float reflected = clamp(fresnel * uReflection, 0.0, 1.0) * shine;
  color = mix(color, renderSkyDome_color(r), reflected);
  alpha = mix(alpha, 1.0, reflected);
  float glint = pow(max(dot(n, normalize(sun + v)), 0.0), uShininess) * uSpecular * smoothstep(-0.05, 0.1, dot(sun, up)) * shine;
  color += uSkyGlow * glint;
  alpha = min(1.0, alpha + glint);

  color = mix(color, uCrustColor * (ambient + sunLight), crust);
  alpha = mix(alpha, 1.0, crust);

  // Glow (lava): through the cracks, a little at plate edges, flickering slowly.
  float pulse = 1.0 + uPulse * 0.35 * sin(uTime * 1.3 + c * 14.0);
  float rim = crust * (1.0 - smoothstep(crack, crack * 2.5 + 0.05, edge));
  color += uEmissiveColor * uEmissive * pulse * (shine + rim * 0.5);

  // Foam, cartoon style, the top layer (over crust and glow): flat colors. Its halo is the halo sheet's.
  LiquidFoam foam = liquid_foam(local, vDepth, vCrest, uTime);
  color = mix(color, uSecondaryFoamColor * (ambient + sunLight + uSecondaryFoamGlow), foam.secondary);
  alpha = mix(alpha, 1.0, foam.secondary);
  color = mix(color, uPrimaryFoamColor * (ambient + sunLight + uPrimaryFoamGlow), foam.primary);
  alpha = mix(alpha, 1.0, foam.primary);

  return vec4(color, clamp(alpha, 0.0, 1.0));
}

void main() {
#ifdef HALO_ONLY
  // The halo sheet draws the whole halo, over the liquid and up the shore alike, as added light (one sheet, so no
  // seam at the waterline: the grid's depths and the true shore never quite agree).
  vec3 halo = liquid_foam(vLocal, vDepth, 0.0, uTime).halo;
  if (max(halo.r, max(halo.g, halo.b)) < 0.002) discard;
  gl_FragColor = vec4(halo, 1.0);
  #include <colorspace_fragment>
  return;
#endif
  if (vDepth < 0.0) discard;
#ifdef SPHERE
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
  vec4 shade = (liquid_shade(c1, u1, v1) * w1 + liquid_shade(c2, u2, v2) * w2) / max(w1 + w2, 1e-6);
#else
  vec4 shade = liquid_shade(vLocal, vAxisX, vAxisZ);
#endif
  gl_FragColor = shade;
  #include <colorspace_fragment>
}
`;
