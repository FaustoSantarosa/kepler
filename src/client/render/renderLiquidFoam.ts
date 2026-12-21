// @file The liquid's foam as GLSL: cartoon primary band and secondary line, and their halo (the same halo as lights, renderHalo_GLSL).
//
// Shared by the liquid surface (foam and halo over the liquid) and the halo sheet over the shore (halo only, spilling
// onto the ground). Needs liquid_fbm, liquid_noise, liquid_step and renderHalo_glow defined before it.

export const renderLiquidFoam_GLSL = /* glsl */ `
uniform vec3 uPrimaryFoamColor;
uniform float uPrimaryFoamWidth;
uniform float uPrimaryFoamGlow;
uniform vec3 uSecondaryFoamColor;
uniform float uSecondaryFoamWidth;
uniform float uSecondaryFoamGap;
uniform float uSecondaryFoamSeparation;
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
// wave crests. Secondary foam: a thin line that starts uSecondaryFoamGap farther out, washes in until it is
// uSecondaryFoamSeparation from the primary band (0 = touching), then thins away there. Glowing foam adds a halo as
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
  float halfWidth = uSecondaryFoamWidth * 0.5;
  float lineAt = band + max(uSecondaryFoamSeparation, 0.0) + halfWidth + uSecondaryFoamGap * (1.0 - travel);
  // The line thins out as it fades (stays crisp, never see-through).
  float lineDist = abs(wobbled - lineAt) - halfWidth * lineFade;
  f.secondary = halfWidth > 0.0 ? 1.0 - liquid_step(0.0, lineDist) : 0.0;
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
