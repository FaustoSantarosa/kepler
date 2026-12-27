// @file The simple liquid for low quality (renderQuality 'richSea' off): depth colors, waves, flat sky tint, a plain foam band and even glow; no ripples, no washing foam, no crust plates.
//
// Same uniforms and varyings as renderLiquidShader, whose fragment main starts with renderLiquidPlain_MAIN: a uniform
// decides, so switching needs no new shader (no hitch) and the skipped work costs nothing.

/** Shared by every liquid: 1 = simple. */
export const renderLiquidPlain_uniforms = { uLiquidPlain: { value: 0 } };

/** Each frame: the full look or the simple one. */
export function renderLiquidPlain_set(plain: boolean): void {
  renderLiquidPlain_uniforms.uLiquidPlain.value = plain ? 1 : 0;
}

export const renderLiquidPlain_GLSL = /* glsl */ `
uniform float uLiquidPlain;
vec4 liquid_plain() {
#ifdef SPHERE
  vec3 up = normalize(vUp);
#else
  vec3 up = normalize(uSkyUp);
#endif
#ifdef CAVE
  float open = vOpen;
#else
  float open = 1.0;
#endif
  vec3 n = normalize(vNormal);
  vec3 v = normalize(cameraPosition - vWorld);
  vec3 sky = renderSkyDome_color(up);
  vec3 light = (0.3 + 0.65 * uSkyDaylight) * mix(vec3(0.55), sky, 0.5) * mix(0.12, 1.0, open)
    + open * uSkyGlow * (0.05 + 2.3 * uSkyDaylight) * liquid_bands(max(dot(n, normalize(uSkySun)), 0.0), uRippleSteps) / 3.1416;
  float path = uDepthFlat > 0.5 ? vDepth : vDepth / max(dot(v, up), 0.2);
  float k = liquid_bands(1.0 - exp(-path / max(uAbsorption, 0.01)), uDepthSteps);
  vec3 color = mix(uShallowColor, uDeepColor, k) * light;
  float alpha = mix(uOpacityShallow, uOpacityDeep, k);
  float fresnel = 0.02 + 0.98 * pow(1.0 - max(dot(n, v), 0.0), uFresnelPower);
  float reflected = liquid_bands(clamp(fresnel * uReflection, 0.0, 1.0), uReflectionSteps) * (1.0 - uCrust);
  color = mix(color, sky * open, reflected);
  alpha = mix(alpha, 1.0, reflected);
  color = mix(color, uCrustColor * light, uCrust * 0.6) + uEmissiveColor * uEmissive * (1.0 - uCrust * 0.7);
  alpha = mix(alpha, 1.0, uCrust);
  float foam = uPrimaryFoamWidth > 0.0 ? 1.0 - liquid_step(uPrimaryFoamWidth, vDepth) : 0.0;
  color = mix(color, uPrimaryFoamColor * (light + uPrimaryFoamGlow), foam);
  return vec4(color, clamp(mix(alpha, 1.0, foam), 0.0, 1.0));
}
`;

export const renderLiquidPlain_MAIN = /* glsl */ `
  if (uLiquidPlain > 0.5) {
    gl_FragColor = liquid_plain();
    #include <colorspace_fragment>
    return;
  }`;
