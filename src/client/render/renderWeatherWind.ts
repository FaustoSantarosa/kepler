// @file Strong wind made visible: thin white streaks, like level rain, that fade in and out around this browser's player while they blow past. Looks only, each browser its own.
//
// Nothing up to `wind.from` of full wind at the player's cell (as the wind's sound: gameDrone); from there to 100 % more
// of them, faster, longer and clearer (`[at from, at 100 %]`). Each starts at a random spot near the player and then
// stays the world's: it goes with the wind, level over the ground, whatever the player does. Lit like the rain
// (renderWeatherFallLight), so they are dim at night. Numbers: `wind` in renderWeather.config.json (planet lab).
import * as THREE from 'three';
import { renderQuality_on } from './renderQuality';
import { renderUpload_first } from './renderUpload';
import config from './renderWeather.config.json';
import { renderWeatherFallLight_FRAGMENT, renderWeatherFallLight_VERTEX, renderWeatherFallLight_uniforms } from './renderWeatherFallLight';

interface RenderWeatherWindStreak {
  at: THREE.Vector3;
  /** Its distance from the planet's center: kept while it goes. */
  up: number;
  age: number;
  life: number;
  /** Its own share of the wind's speed and length (0.75 … 1.25). */
  pace: number;
}

/** Room in the buffers, whatever the config says. */
const MOST = 400;

const VERTEX = /* glsl */ `
${renderWeatherFallLight_VERTEX}
// aAt: its middle, how clear it is (0 ... 1). aWay: where it goes (unit), its length.
attribute vec4 aAt;
attribute vec4 aWay;
uniform float uWidth;
varying float vAlong;
varying float vClear;
varying vec3 vLit;
varying vec3 vGlow;
void main() {
  vec3 across = normalize(cross(aWay.xyz, normalize(aAt.xyz)));
  vec3 at = aAt.xyz + across * position.x * uWidth + aWay.xyz * position.y * aWay.w + cross(across, aWay.xyz) * position.z * uWidth;
  vAlong = position.y + 0.5;
  vClear = aAt.w;
  fallLight((modelMatrix * vec4(aAt.xyz, 1.0)).xyz, 1.0, vLit, vGlow);
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(at, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
uniform vec3 uColor;
varying float vAlong;
varying float vClear;
varying vec3 vLit;
varying vec3 vGlow;
${renderWeatherFallLight_FRAGMENT}
void main() {
  // Its ends are soft in every quality: it has no cloud or ground to start and end at.
  float ends = smoothstep(0.0, 0.45, vAlong) * smoothstep(1.0, 0.55, vAlong);
  gl_FragColor = fallColor(uColor, vClear * ends, vLit, vGlow * ends * vClear, vAlong, 0.0);
  #include <colorspace_fragment>
}
`;

let mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> | null = null;
let streaks: RenderWeatherWindStreak[] = [];
/** The last wind felt outside: what is still in the air goes on with it. */
const wind = new THREE.Vector3();
const side = new THREE.Vector3();
const way = new THREE.Vector3();

/** For the entered planet, in its frame; the mesh is made once. */
export function renderWeatherWind_build(parent: THREE.Object3D): void {
  mesh ??= renderWeatherWind_mesh();
  parent.add(mesh);
  streaks = [];
  mesh.geometry.instanceCount = 0;
}

/** How much a wind shows, 0 … 1: 0 up to `from` of full wind. */
export function renderWeatherWind_share(strength: number): number {
  const { from } = config.wind;
  return Math.max(0, Math.min(1, (strength - from) / Math.max(0.01, 1 - from)));
}

/** Each frame. `now`: the wind at the player's cell (planet frame, 1 = 100 %); `viewer`: where the player is, null when not outside on the ground: no new ones, the last fade out. */
export function renderWeatherWind_update(now: readonly [number, number, number] | null, viewer: THREE.Vector3 | null, dt: number): void {
  if (!mesh) return;
  const c = config.wind;
  if (now && viewer) wind.set(...now);
  const share = renderWeatherWind_share(wind.length());
  const wanted = now && viewer && share > 0 ? Math.min(MOST, renderWeatherWind_between(c.streaks, share) * (renderQuality_on('richFall') ? 1 : c.lowShare)) : 0;
  const speed = renderWeatherWind_between(c.speed, share);
  // A steady number: as many are born as die. After a calm they come one by one, not all at once.
  let born = Math.min(wanted - streaks.length, (wanted * dt) / ((c.life[0] + c.life[1]) / 2) + Math.random());
  for (; viewer && born >= 1; born--) streaks.push(renderWeatherWind_born(viewer, speed));

  const { aAt, aWay } = mesh.geometry.attributes as Record<string, THREE.InstancedBufferAttribute>;
  const clear = renderWeatherWind_between(c.opacity, share);
  const long = renderWeatherWind_between(c.length, share);
  let n = 0;
  streaks = streaks.filter((streak) => (streak.age += dt) < streak.life);
  for (const { at, up, age, life, pace } of streaks) {
    renderWeatherWind_level(at);
    at.addScaledVector(way, speed * pace * dt).setLength(up);
    const seen = Math.sin((Math.PI * age) / life) ** 2;
    aAt.setXYZW(n, at.x, at.y, at.z, clear * seen);
    aWay.setXYZW(n++, way.x, way.y, way.z, long * pace);
  }
  mesh.geometry.instanceCount = n;
  mesh.material.uniforms.uWidth.value = c.width;
  mesh.material.uniforms.uColor.value.set(c.color);
  renderUpload_first(n, aAt, aWay);
}

const renderWeatherWind_between = ([from, to]: number[], share: number): number => from + (to - from) * share;

/** Into `way`: where the wind goes there, level with the ground. */
function renderWeatherWind_level(at: THREE.Vector3): void {
  side.copy(at).normalize();
  way.copy(wind).addScaledVector(side, -wind.dot(side));
  if (way.lengthSq() < 1e-8) way.set(1, 0, 0).addScaledVector(side, -side.x);
  way.normalize();
}

/** A new one near the player, started upwind by half its way so that it passes by. */
function renderWeatherWind_born(viewer: THREE.Vector3, speed: number): RenderWeatherWindStreak {
  const c = config.wind;
  const life = renderWeatherWind_between(c.life, Math.random());
  const pace = 0.75 + Math.random() * 0.5;
  const up = viewer.length() + renderWeatherWind_between(c.height, Math.random());
  renderWeatherWind_level(viewer);
  side.cross(way);
  const angle = Math.random() * Math.PI * 2;
  const far = Math.sqrt(Math.random()) * c.reach;
  const at = viewer.clone().addScaledVector(way, Math.cos(angle) * far - (speed * pace * life) / 2).addScaledVector(side, Math.sin(angle) * far).setLength(up);
  return { at, up, age: 0, life, pace };
}

function renderWeatherWind_mesh(): THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> {
  const streak = new THREE.CylinderGeometry(0.5, 0.5, 1, 3, 1, true);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex(streak.index);
  geometry.setAttribute('position', streak.getAttribute('position'));
  for (const name of ['aAt', 'aWay']) geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage));
  geometry.instanceCount = 0;
  const uniforms = { ...renderWeatherFallLight_uniforms, uWidth: { value: 0.014 }, uColor: { value: new THREE.Color() } };
  const made = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false }));
  made.name = 'wind';
  made.frustumCulled = false;
  return made;
}
