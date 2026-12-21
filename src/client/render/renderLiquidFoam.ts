// @file The liquid's cartoon GLSL: crisp steps and flat bands (depth, reflection), wave caps, the foam's primary band and secondary line, and their halo (the same halo as lights, renderHalo_GLSL).
//
// Shared by the liquid surface (foam and halo over the liquid) and the halo sheet over the shore (halo only, spilling
// onto the ground). Needs liquid_fbm, liquid_noise and renderHalo_glow defined before it.

export const renderLiquidFoam_GLSL = /* glsl */ `
// A step with an edge one pixel soft: crisp at any distance, no jagged stairs.
float liquid_step(float edge, float x) {
  float w = fwidth(x) * 0.75;
  return smoothstep(edge - w, edge + w, x);
}

// Cartoon bands: x (0…1) in n flat levels from 0 to 1 (n < 2 = unchanged), edges one pixel soft.
float liquid_bands(float x, float n) {
  if (n < 2.0) return x;
  float f = clamp(x, 0.0, 1.0) * n;
  float i = floor(f);
  float w = fwidth(f) * 0.75;
  return min(i + smoothstep(1.0 - w, 1.0, f - i), n - 1.0) / (n - 1.0);
}

uniform float uWaveCaps;
uniform float uWaveCapLight;

// Wave cap: 1 on the top uWaveCaps of each crest (crest 0…1 from the waves' height), crisp edged; 0 when off.
float liquid_cap(float crest) {
  return uWaveCaps > 0.0 ? liquid_step(1.0 - uWaveCaps, crest) : 0.0;
}

uniform vec3 uPrimaryFoamColor;
uniform float uPrimaryFoamWidth;
uniform float uPrimaryFoamGlow;
uniform vec3 uSecondaryFoamColor;
uniform float uSecondaryFoamWidth;
uniform float uSecondaryFoamGap;
uniform float uSecondaryFoamGlow;
uniform float uFoamScale;
uniform float uFoamCrest;

struct LiquidFoam {
  float primary;
  float secondary;
  vec3 halo;
};

// Foam at a point: local x/z, depth of liquid there (below 0 = dry ground past the shore), wave crest 0…1.
// Primary foam: a solid band from the shore out to uPrimaryFoamWidth of depth, its edge wobbling slowly, and blobs on
// wave crests. Secondary foam: a thin line that starts uSecondaryFoamGap farther out and washes in until its inner
// edge lies on the primary band's edge (same wobble, stitched: no gap), then thins away from its outer edge. Glowing foam adds a halo as
// lights do (renderHalo_GLSL): uHaloSurfaceSize (depth units) stands for the light's radius, so it reaches
// uHaloSurfaceSize × spread from the foam, onto the ground too.
LiquidFoam liquid_foam(vec2 local, float depth, float crest, float time) {
  LiquidFoam f;
  vec2 fp = local * uFoamScale;
  float band = max(uPrimaryFoamWidth, 0.0);
  float wobbled = depth + (liquid_fbm(fp * 0.5 + vec2(time * 0.05, -time * 0.04)) - 0.5) * (band * 0.8 + 0.05);
  float phase = fract(time * 0.15);
  float travel = min(phase / 0.75, 1.0);
  float lineFade = smoothstep(0.0, 0.15, phase) * (1.0 - smoothstep(0.75, 1.0, phase));
  float width = max(uSecondaryFoamWidth, 0.0);
  float halfWidth = width * 0.5;
  // Inner edge: from the gap out to the primary edge; outer edge: one line width beyond, shrinking as it fades.
  float inner = band + max(uSecondaryFoamGap, 0.0) * (1.0 - travel);
  float outer = inner + width * lineFade;
  float lineDist = max(inner - wobbled, wobbled - outer);
  // Once landed, the line reaches under the primary band, so their edges are one edge (no seam of liquid between).
  float innerCover = inner <= band + 0.0001 ? 1.0 : liquid_step(inner, wobbled);
  f.secondary = width > 0.0 ? innerCover * (1.0 - liquid_step(outer, wobbled)) : 0.0;
  f.primary = band > 0.0 ? 1.0 - liquid_step(band, wobbled) : 0.0;
  float blobs = liquid_noise(fp * 0.8 + vec2(time * 0.25, -time * 0.1));
  f.primary = max(f.primary, uFoamCrest > 0.0 ? liquid_step(1.0 - crest * uFoamCrest, blobs) : 0.0);

  // Halo: r = 1 at the foam's edge, growing by one per uHaloSurfaceSize away from it (out to sea or up the shore).
  f.halo = vec3(0.0);
  float size = max(uHaloSurfaceSize, 0.001);
  if (uSecondaryFoamGlow > 0.0 && halfWidth > 0.0) {
    f.halo += uSecondaryFoamColor * uSecondaryFoamGlow * renderHalo_glow(1.0 + max(lineDist, 0.0) / size) * lineFade;
  }
  if (uPrimaryFoamGlow > 0.0 && band > 0.0) {
    float away = wobbled > band ? wobbled - band : max(-wobbled, 0.0);
    f.halo += uPrimaryFoamColor * uPrimaryFoamGlow * renderHalo_glow(1.0 + away / size);
  }
  return f;
}
`;
