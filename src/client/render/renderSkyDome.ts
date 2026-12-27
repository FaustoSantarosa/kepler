// @file The sky on a planet: a dome around the eye colored by direction (deep overhead, a middle band, pale at the horizon, a glow round the sun, sunset warmth on its side).
//
// The same sky function (renderSkyDome_GLSL) also decides where stars show (renderStars), so a star fades only where
// its own patch of sky is bright: at dusk the stars come out overhead and away from the sun first.
// Inputs are shared uniforms (renderSkyDome_uniforms), set once a frame by renderSkyDome_update.
import * as THREE from 'three';

/** Big enough to sit behind everything; drawn first with no depth test, so its size does not matter otherwise. */
const RADIUS = 1000;
/** Far bodies (moons, planets) blend into the sky color by up to this share where the sky is bright: a day moon looks faint. */
const BODY_WASH = 0.55;
/** GLSL after renderSkyDome_GLSL: a far thing's own color washed into the bright sky behind it (`dir`: unit, from the eye). */
export const renderSkyDome_WASH_GLSL = /* glsl */ `
vec3 renderSkyDome_wash(vec3 color, vec3 dir) {
  return mix(color, renderSkyDome_color(dir), ${BODY_WASH.toFixed(3)} * smoothstep(0.1, 0.5, renderSkyDome_brightness(dir)) * uSkyOn);
}
`;

/** Space behind the stars: the background color there, and what the dome fades to on the way up. */
export const renderSkyDome_SPACE = new THREE.Color(0x02030a);

/** Shared by the dome and the stars (same objects, so one update reaches both). */
export const renderSkyDome_uniforms = {
  /** The viewer's up (unit). */
  uSkyUp: { value: new THREE.Vector3(0, 1, 0) },
  /** Toward the sun (unit). */
  uSkySun: { value: new THREE.Vector3(0, 1, 0) },
  uSkyDay: { value: new THREE.Color(0x6fa8dc) },
  /** The middle band's day color (per atmosphere, renderSky_middleColor). */
  uSkyMid: { value: new THREE.Color(0x6fa8dc) },
  uSkyNight: { value: new THREE.Color(0x0a0e1e) },
  uSkySunset: { value: new THREE.Color(0xff7a3c) },
  /** Sunlight color: the glow round the sun by day. */
  uSkyGlow: { value: new THREE.Color(0xfff4e0) },
  /** 0 night … 1 day at the viewer (renderLight_daylight). */
  uSkyDaylight: { value: 1 },
  /** How much air there is to light: 0 = none (flat dark sky, no glow), 1 = full. */
  uSkyHaze: { value: 1 },
  /** 1 on a planet's surface … 0 in space (no sky: far bodies keep their own color), fading in between. */
  uSkyOn: { value: 1 },
};

/**
 * GLSL, no uniforms: renderSkyDome_sky(dir, up, sunDir, daylight, day, mid, night, sunset, glow, haze) = the sky's color
 * in a unit world direction, seen from a spot whose up is `up`. For shaders with their own inputs (the clouds light
 * themselves from the sky above each cloud).
 */
export const renderSkyDome_SKY_GLSL = /* glsl */ `
vec3 renderSkyDome_sky(vec3 dir, vec3 upDir, vec3 sunDir, float d, vec3 day, vec3 mid, vec3 night, vec3 sunset, vec3 glow, float haze) {
  float h = dot(dir, upDir);
  float up = max(h, 0.0);
  float sunH = dot(sunDir, upDir);
  float toSun = dot(dir, sunDir);
  // Three bands by height: overhead deeper than the day color, a middle band in the air's own variant color, the
  // horizon paler (more air to look through). With no air the sky stays flat.
  vec3 zenith = mix(night, day * mix(1.0, 0.7, haze), d);
  vec3 middle = mix(night * 1.3, mid, d);
  vec3 horizon = mix(night * 1.7, mix(day, vec3(1.0), 0.4), d);
  vec3 bands = up < 0.3
    ? mix(horizon, middle, smoothstep(0.0, 0.3, up))
    : mix(middle, zenith, smoothstep(0.3, 1.0, up));
  vec3 col = mix(zenith, bands, haze);
  // Twilight: a warm band low on the sun's side, while the sun is near the horizon (also just below it).
  float twilight = smoothstep(-0.35, -0.03, sunH) * (1.0 - smoothstep(0.05, 0.4, sunH)) * haze;
  float sunSide = pow(toSun * 0.5 + 0.5, 3.0);
  float band = pow(1.0 - up, 2.5);
  vec3 warm = sunset * (0.3 + 0.7 * clamp(d * 2.0, 0.0, 1.0));
  col = mix(col, warm, twilight * sunSide * band * 0.85);
  // Light scattered round the sun: tight and white high up, wide and warm when low.
  float halo = pow(max(toSun, 0.0), mix(40.0, 8.0, twilight));
  col += mix(glow, sunset, twilight) * halo * (0.12 + 0.45 * d) * smoothstep(-0.25, 0.05, sunH) * haze;
  // Below the horizon (seen past the planet's curve): darker toward straight down.
  col *= 1.0 - 0.4 * (1.0 - smoothstep(-0.6, 0.0, h));
  return col;
}
`;

/** GLSL with the shared uniforms: renderSkyDome_color(dir) and renderSkyDome_brightness(dir) as seen by the viewer. */
export const renderSkyDome_GLSL = /* glsl */ `
uniform vec3 uSkyUp;
uniform vec3 uSkySun;
uniform vec3 uSkyDay;
uniform vec3 uSkyMid;
uniform vec3 uSkyNight;
uniform vec3 uSkySunset;
uniform vec3 uSkyGlow;
uniform float uSkyDaylight;
uniform float uSkyHaze;
uniform float uSkyOn;
${renderSkyDome_SKY_GLSL}
vec3 renderSkyDome_color(vec3 dir) {
  return renderSkyDome_sky(dir, uSkyUp, uSkySun, uSkyDaylight, uSkyDay, uSkyMid, uSkyNight, uSkySunset, uSkyGlow, uSkyHaze);
}

/** Perceived brightness (square root of luminance), 0 black … ~1 white. */
float renderSkyDome_brightness(vec3 dir) {
  return sqrt(max(dot(renderSkyDome_color(dir), vec3(0.2126, 0.7152, 0.0722)), 0.0));
}
`;

const VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  // At the far end of the depth range: behind everything drawn, however far.
  gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.0)).xyww;
}
`;

const FRAGMENT = /* glsl */ `
${renderSkyDome_GLSL}
uniform vec3 uSkySpace;
varying vec3 vDir;
void main() {
  gl_FragColor = vec4(mix(uSkySpace, renderSkyDome_color(normalize(vDir)), uSkyOn), 1.0);
  #include <colorspace_fragment>
}
`;

export function renderSkyDome_create(): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { ...renderSkyDome_uniforms, uSkySpace: { value: renderSkyDome_SPACE } },
    side: THREE.BackSide,
    depthWrite: false,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(RADIUS, 48, 24), material);
  dome.renderOrder = 1000; // after every solid thing: only the sky really seen is shaded (see-through things come later still)
  dome.frustumCulled = false;
  return dome;
}

/** Each frame: follow the eye, set the sky's light. `space` 0 on the ground … 1 in space: the sky fades to the space color, then hides (every star). */
export function renderSkyDome_update(
  dome: THREE.Mesh, eye: THREE.Vector3, up: THREE.Vector3, sunDir: THREE.Vector3, daylight: number,
  dayColor: THREE.Color, middleColor: THREE.Color, nightColor: THREE.Color, sunColor: THREE.Color, space: number,
): void {
  dome.visible = space < 1;
  dome.position.copy(eye);
  const u = renderSkyDome_uniforms;
  u.uSkyOn.value = 1 - space;
  u.uSkyUp.value.copy(up);
  u.uSkySun.value.copy(sunDir);
  u.uSkyDaylight.value = daylight;
  u.uSkyDay.value.copy(dayColor);
  u.uSkyMid.value.copy(middleColor);
  u.uSkyNight.value.copy(nightColor);
  u.uSkyGlow.value.copy(sunColor);
}

/** Per planet: how much air lights the sky (0 none … 1 full). */
export function renderSkyDome_setHaze(haze: number): void {
  renderSkyDome_uniforms.uSkyHaze.value = haze;
}

/**
 * A far body drawn as it is (renderBodies on the ground: ground, sea, air, clouds, each its own material) blends into a
 * bright sky through one see-through ball round it, the sky's own color at that spot on top by the same share as
 * renderSkyDome_fadeBody. `radius`: past its air and clouds.
 */
export function renderSkyDome_veil(radius: number): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    vertexShader: VEIL_VERTEX,
    fragmentShader: VEIL_FRAGMENT,
    uniforms: renderSkyDome_uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
  });
  const veil = new THREE.Mesh(new THREE.IcosahedronGeometry(radius, 3), material);
  veil.renderOrder = 990; // after the body's sea, air and clouds
  return veil;
}

const VEIL_VERTEX = /* glsl */ `
varying vec3 vSkyDir;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vSkyDir = world.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const VEIL_FRAGMENT = /* glsl */ `
${renderSkyDome_GLSL}
varying vec3 vSkyDir;
void main() {
  vec3 skyDir = normalize(vSkyDir);
  float wash = ${BODY_WASH.toFixed(3)} * smoothstep(0.1, 0.5, renderSkyDome_brightness(skyDir)) * uSkyOn;
  gl_FragColor = vec4(renderSkyDome_color(skyDir), wash);
  #include <colorspace_fragment>
}`;

/**
 * Makes a far body's material (moon, planet; not the star) fade into the sky where the sky is bright, as air in
 * front of it would: faint by day, full at night and in space. Patches three's standard shader once per material.
 */
export function renderSkyDome_fadeBody(material: THREE.MeshStandardMaterial): void {
  material.customProgramCacheKey = () => 'renderSkyDome_fadeBody';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, renderSkyDome_uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'varying vec3 vSkyDir;\nvoid main() {')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vSkyDir = (modelMatrix * vec4(transformed, 1.0)).xyz - cameraPosition;');
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${renderSkyDome_GLSL}\nvarying vec3 vSkyDir;\nvoid main() {`)
      .replace('#include <tonemapping_fragment>', `{
    vec3 skyDir = normalize(vSkyDir);
    float wash = ${BODY_WASH.toFixed(3)} * smoothstep(0.1, 0.5, renderSkyDome_brightness(skyDir)) * uSkyOn;
    gl_FragColor.rgb = mix(gl_FragColor.rgb, renderSkyDome_color(skyDir), wash);
  }
  #include <tonemapping_fragment>`);
  };
}
