// @file How a sun looks: a ball that shines by itself (white-hot middle, its own color at the rim, slowly boiling grain and spots) and a soft halo round it.
//
// The halo is a see-through quad facing the eye through the ball's middle, so the ball hides its inside and hills, trees,
// ships and planets hide it as they hide the sun (no bloom). Numbers in renderSun.config.json; the glare lab shows it.
// The glare (renderGlare) is apart: it comes on top, only while the sun's middle is in view.
import * as THREE from 'three';
import config from './renderSun.config.json';

export interface RenderSunLook {
  /** Halo radius, times the sun's. */
  haloSpread: number;
  /** The halo's light where it touches the ball (1 = the sun's full color). */
  haloStrength: number;
  /** How fast it fades outward (1 evenly; more: tight round the ball, with a long faint tail). */
  haloFalloff: number;
  /** 0 the halo only adds light … 1 it covers the sky behind it, like paint (keeps its color on a bright day sky). */
  haloCover: number;
  /** How white the middle of the ball is (0 its own color … 1 white). */
  coreWhite: number;
  /** Strength of the grain, how many grains fit in a radius, and strength of the dark spots. */
  grain: number;
  grainSize: number;
  spots: number;
  /** How fast the surface boils. */
  boil: number;
}

/** The loaded numbers (the glare lab edits them in place; a sun made after a change shows it). */
export const renderSun_CONFIG = config as RenderSunLook;
const LOOK = renderSun_CONFIG;
const time = { value: 0 };
/** How white the light is where the ball meets its halo. */
const DEFINES = { RIM_WHITE: '0.3' };

const BALL_VERTEX = /* glsl */ `
varying vec3 vPoint;
varying vec3 vNormal;
varying vec3 vView;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vPoint = position;
  vNormal = mat3(modelMatrix) * position;
  vView = cameraPosition - world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const BALL_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uTime;
uniform float uWhite;
uniform float uGrain;
uniform float uGrainSize;
uniform float uSpots;
varying vec3 vPoint;
varying vec3 vNormal;
varying vec3 vView;
float renderSun_hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float renderSun_noise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(renderSun_hash(i), renderSun_hash(i + vec3(1, 0, 0)), f.x), mix(renderSun_hash(i + vec3(0, 1, 0)), renderSun_hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(renderSun_hash(i + vec3(0, 0, 1)), renderSun_hash(i + vec3(1, 0, 1)), f.x), mix(renderSun_hash(i + vec3(0, 1, 1)), renderSun_hash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
void main() {
  // 1 facing the eye … 0 at the rim: a sun keeps more of its color toward its rim.
  float facing = clamp(dot(normalize(vNormal), normalize(vView)), 0.0, 1.0);
  vec3 p = normalize(vPoint) * uGrainSize + 20.0;
  // Grain bent by a slower, wider noise, so it flows instead of blinking.
  float wide = renderSun_noise(p * 0.4 + uTime * 0.5);
  float grain = renderSun_noise(p + wide * 2.0 + vec3(0.0, uTime, 0.0)) * 0.65 + renderSun_noise(p * 2.3 - wide * 2.0 - uTime) * 0.35;
  float spot = smoothstep(0.7, 0.9, renderSun_noise(p * 0.6 + 40.0 + uTime * 0.1));
  // The rim has the halo's color where they meet, so the ball melts into its halo with no outline.
  vec3 rim = mix(uColor, vec3(1.0), RIM_WHITE);
  vec3 col = mix(rim, mix(uColor, vec3(1.0), uWhite), smoothstep(0.0, 0.9, facing));
  col = mix(col, uColor, clamp(smoothstep(0.45, 0.85, 1.0 - grain) * uGrain + spot * uSpots, 0.0, 1.0));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

const HALO_VERTEX = /* glsl */ `
uniform float uSpread;
varying vec2 vAt;
void main() {
  vec3 center = modelMatrix[3].xyz;
  float radius = length(modelMatrix[0].xyz);
  vec3 toEye = cameraPosition - center;
  float away = max(length(toEye), radius * 1.02);
  toEye = normalize(toEye);
  vec3 side = normalize(cross(vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), toEye));
  vec3 over = cross(toEye, side);
  // From near by, a ball's outline is wider than its middle: the halo starts at the outline.
  float outline = radius / sqrt(1.0 - (radius * radius) / (away * away));
  vAt = position.xy * uSpread;
  gl_Position = projectionMatrix * viewMatrix * vec4(center + (side * vAt.x + over * vAt.y) * outline, 1.0);
}`;

const HALO_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uSpread;
uniform float uStrength;
uniform float uFalloff;
uniform float uCover;
varying vec2 vAt;
void main() {
  float out01 = clamp((length(vAt) - 1.0) / max(uSpread - 1.0, 0.01), 0.0, 1.0);
  float glow = pow(1.0 - out01, uFalloff) * uStrength;
  if (glow <= 0.0) discard;
  // Paler where it is strongest: light so bright it whitens.
  gl_FragColor = vec4(mix(uColor, vec3(1.0), RIM_WHITE * glow), 1.0);
  #include <colorspace_fragment>
  // Faded as the screen shows it, with a grain under one color step, so the wide fade shows no bands.
  float grain = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  gl_FragColor.rgb = max(gl_FragColor.rgb * glow + grain, 0.0);
  gl_FragColor.a = min(glow, 1.0) * uCover;
}`;

/** One ball for all suns: working it out takes long, and suns are made anew between sky and space. Freed with a sun, it is uploaded again. */
const ballGeometry = new THREE.IcosahedronGeometry(1, 12);

/** A sun of radius 1 (scale it) with its halo as its child. */
export function renderSun_create(color: THREE.ColorRepresentation): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const uColor = { value: new THREE.Color(color) };
  const ball = new THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>(ballGeometry, new THREE.ShaderMaterial({
    vertexShader: BALL_VERTEX, fragmentShader: BALL_FRAGMENT, defines: DEFINES,
    uniforms: {
      uColor, uTime: time, uWhite: { value: LOOK.coreWhite }, uGrain: { value: LOOK.grain }, uGrainSize: { value: LOOK.grainSize }, uSpots: { value: LOOK.spots },
    },
  }));
  ball.onBeforeRender = () => {
    time.value = (performance.now() / 1000) * LOOK.boil;
  };
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    vertexShader: HALO_VERTEX, fragmentShader: HALO_FRAGMENT, defines: DEFINES, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uColor, uSpread: { value: LOOK.haloSpread }, uStrength: { value: LOOK.haloStrength }, uFalloff: { value: LOOK.haloFalloff }, uCover: { value: LOOK.haloCover } },
  }));
  halo.name = 'halo';
  halo.frustumCulled = false; // placed by its shader
  ball.add(halo);
  return ball;
}

/** Another color at once (the glare lab). */
export function renderSun_setColor(sun: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>, color: THREE.ColorRepresentation): void {
  (sun.material.uniforms.uColor.value as THREE.Color).set(color); // the halo shares it
}
