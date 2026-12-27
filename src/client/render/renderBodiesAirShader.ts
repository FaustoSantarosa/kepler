// @file The one shader of every atmosphere sphere: a lit shell, thicker at the rim, with slow swirls of different
// opacities. Bodies differ only by uniforms (color, swirl size, morph, seed). The noise is read from one small 3D
// texture shared by all, a third of the cost of working it out per pixel (dev/docs/PERFORMANCE.md).
import * as THREE from 'three';

/** Texels along each side of the noise block (it repeats): 32³ × 4 bytes = 128 KB. */
const SIZE = 32;
/** Big round swirls per body. */
const SWIRLS = 5;
/** Drift of the noise per game tick (texels; one second = 20 ticks). */
const DRIFT = 0.002;

let noise: THREE.Data3DTexture | null = null;

function renderBodiesAirShader_noise(): THREE.Data3DTexture {
  if (noise) return noise;
  const data = new Uint8Array(SIZE ** 3 * 4);
  let s = 12345;
  for (let i = 0; i < data.length; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    data[i] = s >>> 24;
  }
  noise = new THREE.Data3DTexture(data, SIZE, SIZE, SIZE);
  noise.wrapS = noise.wrapT = noise.wrapR = THREE.RepeatWrapping;
  noise.minFilter = noise.magFilter = THREE.LinearFilter;
  noise.needsUpdate = true;
  return noise;
}

const VERTEX = /* glsl */ `
varying vec3 vNormal;
varying vec3 vView;
varying vec3 vAt;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vAt = position;
  vNormal = normalize(mat3(modelMatrix) * normal);
  vView = normalize(cameraPosition - world.xyz);
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const FRAGMENT = /* glsl */ `
precision highp sampler3D;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uColor;
uniform float uFace;
uniform float uEdge;
uniform float uRimPower;
uniform float uNight;
uniform float uNightAlpha;
uniform float uContrast;
uniform float uShade;
uniform float uTime;
uniform float uScale;
uniform float uMorph;
uniform float uSteps;
uniform vec4 uSwirl[${SWIRLS}];
uniform sampler3D uNoise;
varying vec3 vNormal;
varying vec3 vView;
varying vec3 vAt;
// A fixed mip level: a plain read may not stand inside a branch.
vec4 airNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  return textureLod(uNoise, (i + f * f * (3.0 - 2.0 * f) + 0.5) / ${SIZE}.0, 0.0);
}
// x (0…1) in uSteps flat levels from 0 to 1 (under 2: unchanged), edges one pixel soft; bands finer than a pixel stay smooth.
float airBands(float x) {
  if (uSteps < 2.0) return x;
  float f = clamp(x, 0.0, 1.0) * uSteps;
  float i = floor(f);
  float w = fwidth(f);
  float level = min(i + smoothstep(1.0 - min(w, 1.0), 1.0, f - i), uSteps - 1.0) / (uSteps - 1.0);
  return mix(level, x, smoothstep(1.0, 3.0, w));
}
// How thick the air is here: -1 thinnest … 1 thickest.
float airSwirls(vec3 d) {
  float turned = 0.0;
  // The air is turned round each big swirl's center, more toward its middle; each has its own strength (w).
  for (int k = 0; k < ${SWIRLS}; k++) {
    vec3 c = uSwirl[k].xyz;
    float close = exp(-(1.0 - dot(d, c)) * 14.0);
    float a = close * uMorph * 5.0 * sign(uSwirl[k].w);
    d = d * cos(a) + cross(c, d) * sin(a) + c * dot(c, d) * (1.0 - cos(a));
    turned += close * uSwirl[k].w;
  }
  // Long bands round the axis (morph 0) to even swirls (1); noise bends the place where the noise is read.
  vec3 p = d * uScale * mix(vec3(0.35, 2.2, 0.35), vec3(1.0), uMorph) + uSwirl[0].xyz * 17.0;
  vec3 bend = airNoise(p * 0.7 + vec3(0.0, uTime, 0.0)).xyz - 0.5;
  bend = airNoise(p + bend * 2.0 - vec3(uTime, 0.0, uTime)).xyz - 0.5;
  float v = airNoise(p * 1.3 + bend * 3.0).x * 0.65 + airNoise(p * 3.1 + bend * 4.0).y * 0.35;
  return clamp(smoothstep(0.25, 0.75, v) * 2.0 - 1.0 + turned * 0.6 * uMorph, -1.0, 1.0);
}
void main() {
  vec3 n = normalize(vNormal);
  vec3 d = normalize(vAt);
  // Seen small, swirls finer than a pixel would flicker: they fade out first.
  float fine = 1.0 - smoothstep(0.3, 1.0, length(fwidth(d)) * uScale);
  float raw = 0.0;
  if (uShade + uContrast > 0.0 && fine > 0.0) raw = airSwirls(d);
  float thick = (airBands(raw * 0.5 + 0.5) * 2.0 - 1.0) * fine;
  // Thicker where the eye looks along the shell (the rim), faint across the face; dark on the night side.
  float rim = airBands(pow(1.0 - abs(dot(n, normalize(vView))), uRimPower));
  float lit = airBands(smoothstep(-0.3, 0.35, dot(n, uSunDir)));
  // uFace, uEdge and uContrast already follow the distance (the closer, the more see-through).
  float alpha = min(1.0, (uFace * (1.0 + uContrast * thick) + uEdge * rim) * mix(uNightAlpha, 1.0, lit));
  // Lit by the sun: its color on the day side, dimmer toward the night side.
  vec3 light = uSunColor * mix(uNight, 1.0, lit);
  gl_FragColor = vec4(uColor * (0.7 + 0.6 * rim) * (1.0 + uShade * thick) * light, alpha);
}`;

/** What makes one body's air its own. */
export interface RenderBodiesAirShaderLook {
  /** 0 long calm bands … 1 tight round swirls. */
  morph: number;
  /** Any whole number: where its swirls are. */
  seed: number;
}

/** The big swirls: spread from pole to pole, placed, sized and turning by the seed. */
function renderBodiesAirShader_swirls(seed: number): THREE.Vector4[] {
  const start = (seed % 1000) * 1.7;
  return Array.from({ length: SWIRLS }, (_, k) => {
    const y = (((k + 0.5) / SWIRLS) * 2 - 1) * 0.75;
    const turn = start + k * 2.4;
    const flat = Math.sqrt(1 - y * y);
    return new THREE.Vector4(Math.cos(turn) * flat, y, Math.sin(turn) * flat, (k % 2 ? -1 : 1) * (0.5 + 0.5 * Math.abs(Math.sin(turn * 3))));
  });
}

/** One body's material; `shared`: the uniforms every sphere has in common (the sun's). The rest is set before each draw. */
export function renderBodiesAirShader_material(look: RenderBodiesAirShaderLook, shared: { uSunDir: THREE.IUniform; uSunColor: THREE.IUniform }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      ...shared, uTime: { value: 0 }, uNoise: { value: renderBodiesAirShader_noise() }, uColor: { value: new THREE.Color() },
      uFace: { value: 0 }, uEdge: { value: 0 }, uRimPower: { value: 1 }, uNight: { value: 0 }, uNightAlpha: { value: 1 },
      uContrast: { value: 0 }, uShade: { value: 0 }, uScale: { value: 1 }, uMorph: { value: look.morph }, uSteps: { value: 0 }, uSwirl: { value: renderBodiesAirShader_swirls(look.seed) },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
  });
}

/** How far swirls have drifted at this game tick (`uTime`): by the game's clock, so they stop with a pause and the whole
 * crew sees the same. It starts over after a whole noise block, where the noise repeats. */
export function renderBodiesAirShader_drift(tick: number, speed: number): number {
  return (tick * DRIFT * speed) % SIZE;
}
