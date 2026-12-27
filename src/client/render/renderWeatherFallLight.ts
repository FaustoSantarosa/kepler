// @file Rain and snow lit with no real lights: shader pieces for the fall's one material (renderWeatherFallShader), fed a few numbers each frame.
//
// Each drop or flake takes the sky's light (dim at night, so unlit rain all but disappears in the dark), glows near a
// lightning bolt (distance to the bolt's line from its cloud to its ground ends: a lit cylinder of rain that fades over
// `boltFade` s after the bolt is gone, with a weak planet-wide flash), shows in the crew's chest-lamp beams, glints when
// seen toward the sun (flakes sparkle); streaks fade out at both ends. Worked out once per drop in the vertex shader
// (at its middle): no JavaScript per drop, no extra pass. Low quality (renderQuality 'richFall' off) keeps
// the sky light and the nearest bolt only: lamps, glints and soft ends are skipped by uniform branches (no second
// shader, nothing to compile when quality switches). Far curtains (renderWeatherCurtain) read the sky light and flash.
// Numbers in renderWeatherFallLight.config.json (storm lab).
import * as THREE from 'three';
import config from './renderWeatherFallLight.config.json';

export type RenderWeatherFallLightConfig = typeof config;
export const renderWeatherFallLight_CONFIG: RenderWeatherFallLightConfig = config;

/** Most bolts and lamps lighting the rain at once (fixed: the shader is compiled once). */
const MAX_BOLTS = 4;
const MAX_LAMPS = 4;

/** One bolt as light for the rain: its line (world), strength 0 … 1+. */
export interface RenderWeatherFallLightBolt {
  a: THREE.Vector3;
  b: THREE.Vector3;
  strength: number;
}

/** One lamp as light for the rain: where it is and points (world), its cone's half-angle, strength 0 … 1. */
export interface RenderWeatherFallLightLamp {
  at: THREE.Vector3;
  dir: THREE.Vector3;
  angle: number;
  strength: number;
  /** Shining red: its astronaut is hurt. */
  red?: boolean;
}

/** What the rain is lit by this frame (world frame). */
export interface RenderWeatherFallLightFrame {
  /** The sky's light where the viewer is (its color times how bright). */
  sky: THREE.Color;
  /** Toward the sun, its color, and 0 night … 1 day. */
  sunDir: THREE.Vector3;
  sunColor: THREE.Color;
  daylight: number;
  bolts: readonly RenderWeatherFallLightBolt[];
  lamps: readonly RenderWeatherFallLightLamp[];
  /** Low quality: the nearest bolt only, no lamps, glints or soft ends. */
  rich: boolean;
}

/** Shared by every drop and flake material (the entered planet's and other bodies'). */
export const renderWeatherFallLight_uniforms = {
  kSky: { value: new THREE.Color(1, 1, 1) },
  kSunDir: { value: new THREE.Vector3(0, 1, 0) },
  kSunColor: { value: new THREE.Color(1, 1, 1) },
  kGlint: { value: 0 },
  kSparkle: { value: 0 },
  kTime: { value: 0 },
  kBoltA: { value: Array.from({ length: MAX_BOLTS }, () => new THREE.Vector4()) },
  kBoltB: { value: Array.from({ length: MAX_BOLTS }, () => new THREE.Vector4()) },
  kBoltCount: { value: 0 },
  kBoltColor: { value: new THREE.Color(1, 1, 1) },
  kFlash: { value: 0 },
  kLampAt: { value: Array.from({ length: MAX_LAMPS }, () => new THREE.Vector4()) },
  kLampDir: { value: Array.from({ length: MAX_LAMPS }, () => new THREE.Vector4()) },
  kLampTint: { value: Array.from({ length: MAX_LAMPS }, () => new THREE.Vector3(1, 1, 1)) },
  kLampCount: { value: 0 },
  kLampColor: { value: new THREE.Color(1, 0.95, 0.86) },
  kLampReach: { value: 6 },
  kRich: { value: 1 },
  kNightAlpha: { value: 0.3 },
};

/** Vertex shader piece: fallLight(world place, streak 1 or flake 0, out sky light, out glow). */
export const renderWeatherFallLight_VERTEX = /* glsl */ `
uniform vec3 kSky;
uniform vec3 kSunDir;
uniform vec3 kSunColor;
uniform float kGlint;
uniform float kSparkle;
uniform float kTime;
uniform vec4 kBoltA[${MAX_BOLTS}];
uniform vec4 kBoltB[${MAX_BOLTS}];
uniform int kBoltCount;
uniform vec3 kBoltColor;
uniform float kFlash;
uniform vec4 kLampAt[${MAX_LAMPS}];
uniform vec4 kLampDir[${MAX_LAMPS}];
uniform vec3 kLampTint[${MAX_LAMPS}];
uniform int kLampCount;
uniform vec3 kLampColor;
uniform float kLampReach;
uniform float kRich;
void fallLight(vec3 kAt, float kStreak, out vec3 kLit, out vec3 kAdd) {
  kLit = kSky + kBoltColor * kFlash;
  kAdd = vec3(0.0);
  for (int i = 0; i < ${MAX_BOLTS}; i++) {
    if (i >= kBoltCount) break;
    vec3 ab = kBoltB[i].xyz - kBoltA[i].xyz;
    float h = clamp(dot(kAt - kBoltA[i].xyz, ab) / max(1e-4, dot(ab, ab)), 0.0, 1.0);
    float d = length(kAt - kBoltA[i].xyz - ab * h);
    float near = max(0.0, 1.0 - d / kBoltB[i].w);
    kAdd += kBoltColor * kBoltA[i].w * near * near;
  }
  if (kRich > 0.5) {
    for (int i = 0; i < ${MAX_LAMPS}; i++) {
      if (i >= kLampCount) break;
      vec3 to = kAt - kLampAt[i].xyz;
      float dist = length(to);
      float inCone = smoothstep(kLampDir[i].w, mix(kLampDir[i].w, 1.0, 0.35), dot(to / max(1e-4, dist), kLampDir[i].xyz));
      float fall = max(0.0, 1.0 - dist / kLampReach);
      kAdd += kLampColor * kLampTint[i] * kLampAt[i].w * inCone * fall * fall;
    }
    // Seen toward the sun: lit from behind. Flakes now and then catch it (sparkle).
    float toward = max(0.0, dot(normalize(kAt - cameraPosition), kSunDir));
    float glint = pow(toward, 6.0) * kGlint;
    if (kStreak < 0.5) {
      float twinkle = fract(sin(dot(kAt, vec3(12.99, 78.23, 37.71)) + kTime * 3.0) * 43758.55);
      glint += step(0.96, twinkle) * kSparkle;
    }
    kAdd += kSunColor * glint;
  }
}
`;

/** Fragment shader piece: fallColor(color, opacity, sky light, glow, place along the streak, streak 1 or flake 0). */
export const renderWeatherFallLight_FRAGMENT = /* glsl */ `
uniform float kRich;
uniform float kNightAlpha;
vec4 fallColor(vec3 diffuse, float opacity, vec3 kLight, vec3 kGlow, float kAlong, float kStreak) {
  // Dim light, faint drop: unlit rain all but disappears at night. A bolt, lamp or glint near it adds its own light on
  // top (toward white: clear water lit brightly) and makes it more opaque, so it glows against the dark.
  float kBright = clamp(max(kLight.r, max(kLight.g, kLight.b)), 0.0, 1.0);
  float kLift = clamp(max(kGlow.r, max(kGlow.g, kGlow.b)), 0.0, 1.0);
  float kEnds = (kRich > 0.5 && kStreak > 0.5) ? smoothstep(0.0, 0.3, kAlong) * smoothstep(1.0, 0.7, kAlong) : 1.0;
  float kAlpha = mix(opacity * mix(kNightAlpha, 1.0, kBright), 1.0, kLift * 0.75);
  return vec4(diffuse * kLight + kGlow * mix(diffuse, vec3(1.0), 0.6), kAlpha * kEnds);
}
`;

/** Each frame, before drawing: the rain's light from the sky, sun, bolts and lamps. */
export function renderWeatherFallLight_set(frame: RenderWeatherFallLightFrame, dt: number): void {
  const c = config;
  const u = renderWeatherFallLight_uniforms;
  u.kSky.value.copy(frame.sky);
  u.kSunDir.value.copy(frame.sunDir);
  u.kSunColor.value.copy(frame.sunColor);
  u.kGlint.value = c.glint * frame.daylight;
  u.kSparkle.value = c.sparkle * frame.daylight;
  u.kTime.value += dt;
  u.kRich.value = frame.rich ? 1 : 0;
  u.kNightAlpha.value = c.lightNightAlpha;
  u.kLampReach.value = c.lampReach;
  const bolts = Math.min(frame.bolts.length, frame.rich ? MAX_BOLTS : 1);
  let flash = 0;
  for (const bolt of frame.bolts) flash += bolt.strength;
  for (let i = 0; i < bolts; i++) {
    const bolt = frame.bolts[i];
    u.kBoltA.value[i].set(bolt.a.x, bolt.a.y, bolt.a.z, bolt.strength * c.boltLight);
    u.kBoltB.value[i].set(bolt.b.x, bolt.b.y, bolt.b.z, c.boltReach);
  }
  u.kBoltCount.value = bolts;
  u.kFlash.value = Math.min(1, flash) * c.boltFlash;
  const lamps = frame.rich ? Math.min(frame.lamps.length, MAX_LAMPS) : 0;
  for (let i = 0; i < lamps; i++) {
    const lamp = frame.lamps[i];
    u.kLampAt.value[i].set(lamp.at.x, lamp.at.y, lamp.at.z, lamp.strength * c.lampLight);
    u.kLampDir.value[i].set(lamp.dir.x, lamp.dir.y, lamp.dir.z, Math.cos(lamp.angle));
    u.kLampTint.value[i].set(1, lamp.red ? 0.06 : 1, lamp.red ? 0.04 : 1);
  }
  u.kLampCount.value = lamps;
}

/** The bolt's light color (from renderWeatherBolt, set once a frame). */
export function renderWeatherFallLight_boltColor(color: THREE.Color): void {
  renderWeatherFallLight_uniforms.kBoltColor.value.copy(color);
}
