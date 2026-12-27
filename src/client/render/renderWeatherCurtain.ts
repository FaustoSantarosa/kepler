// @file The look of far precipitation faked (low quality): scrolling rain streaks or drifting snow dots on one see-through curtain per far raining cloud.
//
// A curtain goes from the cloud's center level to the ground along the fall's way (leaning with the wind like the real
// drops), as wide as its footprint, turned round that way to face the viewer; denser in a storm or blizzard, fading at
// the edges, lit by the sky and lightning's flash. It is one instance of the body's one fall object
// (renderWeatherFallShader places it, decision 0058). Numbers in renderWeather.config.json (`curtain*`).

/** Fragment shader piece: curtainColor(snow or rain, color, opacity, place 0 ... 1 across and down, (density, seed, width, length)). */
export const renderWeatherCurtain_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uCurtainOpacity;
uniform float uRainSpeed;
uniform float uSnowSpeed;
uniform float uColumns;
uniform float uDots;
uniform vec3 kSky;
uniform float kFlash;
uniform vec3 kBoltColor;
float curtain_hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec4 curtainColor(bool snow, vec3 tint, float solid, vec2 uv, vec4 sheet) {
  float amount = clamp(sheet.x, 0.0, 2.0);
  vec2 world = uv * sheet.zw;
  // Soft sides, a short fade in under the cloud and out at the ground.
  float edge = smoothstep(0.0, 0.25, uv.x) * smoothstep(1.0, 0.75, uv.x) * smoothstep(0.0, 0.06, uv.y) * smoothstep(1.0, 0.9, uv.y);
  float a = 0.0;
  if (!snow) {
    // Two layers of thin streaks, one streak per column every 1.6 units, scrolling down.
    for (int layer = 0; layer < 2; layer++) {
      float cols = uColumns * (1.0 + float(layer) * 0.6);
      float col = floor(world.x * cols);
      float h = curtain_hash(vec2(col, sheet.y + float(layer) * 17.0));
      if (h > 0.45 * amount + 0.1) continue;
      float thin = 1.0 - smoothstep(0.08, 0.18, abs(fract(world.x * cols) - 0.5));
      float run = fract((world.y - uTime * uRainSpeed) / 1.6 + h * 7.0);
      a += thin * smoothstep(0.0, 0.05, run) * (1.0 - smoothstep(0.2, 0.3, run));
    }
  } else {
    // Dots in cells drifting down and swaying.
    for (int layer = 0; layer < 2; layer++) {
      float cells = uDots * (1.0 + float(layer) * 0.7);
      vec2 p = vec2(world.x + 0.15 * sin(uTime * 1.7 + world.y * 2.0 + float(layer)), world.y - uTime * uSnowSpeed * (0.8 + 0.3 * float(layer))) * cells;
      vec2 cell = floor(p);
      float h = curtain_hash(cell + sheet.y + float(layer) * 31.0);
      if (h > 0.35 * amount + 0.1) continue;
      vec2 spot = vec2(curtain_hash(cell + 3.1), curtain_hash(cell + 7.7)) * 0.6 + 0.2;
      a += 1.0 - smoothstep(0.08, 0.16, length(fract(p) - spot));
    }
  }
  vec3 lit = kSky + kBoltColor * kFlash;
  float alpha = min(1.0, a) * solid * uCurtainOpacity * edge * mix(kNightAlpha, 1.0, clamp(max(lit.r, max(lit.g, lit.b)), 0.0, 1.0));
  if (alpha < 0.01) discard;
  return vec4(tint * lit, alpha);
}
`;
