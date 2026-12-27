// @file The cloud look: a cloud is a row of flattened spheres (puffs), lit by its own shader; shared by the weather's
// clouds (drawn by renderCloudsField), the jetpack gas (renderGas) and the parametric lab's single cloud.
//
// Each cloud is a row of flattened spheres (puffs; ranges in renderClouds.config.json). Normals are projected from a sphere around each cloud's
// center (not each puff's surface), so a cloud shades as one soft, flat mass. Its own small shader tints it by the light where the cloud is: sunlight (warm near sunset), and sky
// light from the same sky function as the dome (renderSkyDome_SKY_GLSL) in the direction each side faces, from the cloud's own spot. All clouds are one mesh (one draw call).
import * as THREE from 'three';
import { renderSkyDome_SKY_GLSL } from './renderSkyDome';
import config from './renderClouds.config.json';

export interface RenderCloudsLook {
  /** Height of the cloud shell above the planet's radius (world units). */
  altitude: number;
  /** Clouds rise up to this much over `altitude` (world units); default the config's altitudeSpread. */
  spread?: number;
  color: number;
  /** The biggest cloud's size (world units; the weather's top size); default the config's top size. */
  maxSize?: number;
}

/** Cloud shape ranges ([min, max]; size in world units): tuned in the parametric lab. */
export const renderClouds_CONFIG = config as unknown as RenderCloudsConfig;
export interface RenderCloudsConfig {
  size: [number, number];
  puffs: [number, number];
  /** Each puff's radius, times the cloud's size. */
  puffRadius: [number, number];
  /** Puff height over its width. */
  flatten: number;
  /** Puff spacing along the row, how high a puff may rise and how far it may sit off the row, times the size. */
  spacing: number;
  rise: number;
  depth: number;
  /** Extra height, up to this, over the layer's altitude. */
  altitudeSpread: number;
}

/** One cloud as built: its puffs (around its own middle), where its center sits and how it is turned. */
export interface RenderCloudsCloud {
  puffs: { r: number; at: THREE.Vector3 }[];
  center: THREE.Vector3;
  turn: THREE.Quaternion;
}

/** Sphere detail of each puff (2 = 320 triangles). */
const DETAIL = 2;

/** The light every cloud-like shader reads. */
export const renderClouds_UNIFORMS = {
  uColor: { value: new THREE.Color(0xffffff) },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uSunColor: { value: new THREE.Color(0xfff4e0) },
  uSunsetColor: { value: new THREE.Color(0xff8a4a) },
  uSkyColor: { value: new THREE.Color(0x6fa8dc) },
  /** The sky's middle band color by day (renderSkyDome). */
  uSkyMid: { value: new THREE.Color(0x6fa8dc) },
  uNightColor: { value: new THREE.Color(0x0a0e1e) },
  /** 1 inside the air, 0 in the space view (no sky light, only the star). */
  uAir: { value: 1 },
  /** How much air lights the sky (renderSkyDome haze): 0 = flat dark sky, 1 = pale horizon, sunset band. */
  uHaze: { value: 1 },
  /** See-through gas (renderGas); clouds are solid. */
  uOpacity: { value: 1 },
};

const vertexShader = /* glsl */ `
attribute vec3 center;
varying vec3 vNormal;
varying vec3 vUp;
void main() {
  vNormal = normalize(mat3(modelMatrix) * normal);
  vec3 planet = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vUp = normalize((modelMatrix * vec4(center, 1.0)).xyz - planet);
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;

const fragmentShader = /* glsl */ `
${renderSkyDome_SKY_GLSL}
uniform vec3 uColor;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSunsetColor;
uniform vec3 uSkyColor;
uniform vec3 uSkyMid;
uniform vec3 uNightColor;
uniform float uAir;
uniform float uHaze;
uniform float uOpacity;
varying vec3 vNormal;
varying vec3 vUp;
void main() {
  vec3 n = normalize(vNormal);
  float height = dot(vUp, uSunDir);
  // Same day curve as the ground under the cloud (renderWorld), so a cloud is as lit as the land below it.
  float daylight = clamp(height * 3.0 + 0.3, 0.0, 1.0);
  float sunset = smoothstep(-0.2, 0.0, height) * (1.0 - smoothstep(0.0, 0.3, height)) * uAir;
  vec3 sun = mix(uSunColor, uSunsetColor, sunset) * mix(2.4, 0.05 + 2.3 * daylight, uAir);
  // Wrapped light: the side away from the sun still gets some, as light goes through a cloud.
  float wrap = 0.35 + 0.65 * max(dot(n, uSunDir) * 0.5 + 0.5, 0.0);
  float skyward = 0.55 + 0.45 * dot(n, vUp);
  // Sky light: the sky's color (renderSkyDome) in the direction this side faces, seen from the cloud's own spot, so
  // the side toward a sunset takes its warm band and the top the deep blue overhead. Night sky brightened to stay visible.
  vec3 skyLight = renderSkyDome_sky(n, vUp, uSunDir, daylight, uSkyColor, uSkyMid, uNightColor, uSunsetColor, uSunColor, uHaze);
  vec3 sky = skyLight * mix(2.0, 1.0, daylight) * uAir + vec3(0.12) * (1.0 - uAir);
  vec3 ambient = sky * (0.3 + 0.65 * daylight) * skyward * 1.6;
  vec3 light = sun * wrap + ambient;
  gl_FragColor = vec4(uColor * light * 0.42, uOpacity);
  #include <colorspace_fragment>
}
`;

/**
 * One cloud standing alone (parametric lab): `size` world units, `puffs` puffs, the rest drawn from the seed.
 * Its origin is its bottom middle; lit by renderClouds_setLight as if the sky were straight above.
 */
export function renderClouds_one(seed: number, size: number, puffs: number, c: RenderCloudsConfig = renderClouds_CONFIG): THREE.Object3D {
  let s = (Math.abs(seed) % 2147483646) + 1;
  const renderClouds_rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  // The shader takes "up" from the mesh's origin to the cloud's center, so the origin sits far below it.
  const far = 1000;
  const cloud: RenderCloudsCloud = { puffs: renderClouds_puffs(size, puffs, renderClouds_rand, c), center: new THREE.Vector3(0, far, 0), turn: new THREE.Quaternion() };
  const mesh = renderClouds_mesh([cloud], c);
  mesh.position.y = -far + size * c.puffRadius[1] * c.flatten;
  mesh.name = 'cloud';
  const holder = new THREE.Group();
  holder.add(mesh);
  return holder;
}

/** A cloud's puffs in a row, each a random size, height and offset (x along the row, y up, z across). */
export function renderClouds_puffs(size: number, count: number, rand: () => number, c: RenderCloudsConfig): RenderCloudsCloud['puffs'] {
  return Array.from({ length: count }, (_, k) => {
    const r = size * (c.puffRadius[0] + rand() * (c.puffRadius[1] - c.puffRadius[0]));
    const at = new THREE.Vector3((k - count / 2) * size * c.spacing, rand() * size * c.rise, (rand() - 0.5) * size * c.depth);
    return { r, at };
  });
}

/** All the given clouds as one mesh (one draw call) with the cloud shader. */
function renderClouds_mesh(clouds: RenderCloudsCloud[], c: RenderCloudsConfig): THREE.Mesh {
  const sphere = new THREE.IcosahedronGeometry(1, DETAIL);
  const base = sphere.getAttribute('position');
  const perPuff = base.count;
  const flatten = c.flatten;
  const total = clouds.reduce((sum, cl) => sum + cl.puffs.length, 0) * perPuff;
  const positions = new Float32Array(total * 3);
  const normals = new Float32Array(positions.length);
  const centers = new Float32Array(positions.length);
  const d = new THREE.Vector3();
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  let k = 0;
  for (const cloud of clouds) {
    // The middle of the puffs: normals point away from it.
    const mid = cloud.puffs.reduce((m, puff) => m.add(puff.at), new THREE.Vector3()).divideScalar(cloud.puffs.length);
    for (const puff of cloud.puffs) {
      for (let v = 0; v < perPuff; v++) {
        d.fromBufferAttribute(base, v);
        p.set(d.x * puff.r, d.y * puff.r * flatten, d.z * puff.r).add(puff.at);
        // Normal projected from a sphere around the cloud's center: soft and flat, no bumps shown.
        n.copy(p).sub(mid).normalize().applyQuaternion(cloud.turn);
        p.applyQuaternion(cloud.turn).add(cloud.center);
        positions.set([p.x, p.y, p.z], k);
        normals.set([n.x, n.y, n.z], k);
        centers.set([cloud.center.x, cloud.center.y, cloud.center.z], k);
        k += 3;
      }
    }
  }
  sphere.dispose();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('center', new THREE.BufferAttribute(centers, 3));
  geometry.computeBoundingSphere();
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ uniforms: renderClouds_UNIFORMS, vertexShader, fragmentShader }));
  mesh.castShadow = true;
  return mesh;
}

/** Particles of an instanced mesh (renderParticles) shaded like clouds: each one's normals point away from `center` (an
 * instanced attribute: the middle of its plume, in the mesh's frame, whose origin is the planet's center); `tint` is its
 * color and opacity at its age. */
const gasVertexShader = /* glsl */ `
attribute vec3 center;
attribute vec4 tint;
varying vec3 vNormal;
varying vec3 vUp;
varying vec4 vTint;
void main() {
  vTint = tint;
  vec3 local = (instanceMatrix * vec4(position, 1.0)).xyz;
  vNormal = normalize(mat3(modelMatrix) * (local - center));
  vec3 planet = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vUp = normalize((modelMatrix * vec4(center, 1.0)).xyz - planet);
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(local, 1.0);
}
`;

/** Also the weather's clouds' (renderCloudsField). */
export const renderClouds_GAS_FRAGMENT = fragmentShader
  .replace('varying vec3 vUp;', 'varying vec3 vUp;\nvarying vec4 vTint;')
  .replace('gl_FragColor = vec4(uColor * light * 0.42, uOpacity);', 'gl_FragColor = vec4(vTint.rgb * light * 0.42, vTint.a);');

/** The cloud look for particles (same light; color and see-through per particle, from its `tint`). */
export function renderClouds_gasMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ uniforms: renderClouds_UNIFORMS, vertexShader: gasVertexShader, fragmentShader: renderClouds_GAS_FRAGMENT, transparent: true, depthWrite: false });
}

/** The cloud shell's height and base color (renderWeather reads them). */
export const renderClouds_DEFAULT_LOOK: RenderCloudsLook = { altitude: 4.5, color: 0xffffff };

/** Each frame: the light the clouds take their tint from (world sun direction, sky colors; space = no air light). */
export function renderClouds_setLight(sunDir: THREE.Vector3, sunColor: THREE.Color, skyColor: THREE.Color, nightColor: THREE.Color, space: number, haze = 1, middleColor = skyColor): void {
  renderClouds_UNIFORMS.uSkyMid.value.copy(middleColor);
  renderClouds_UNIFORMS.uHaze.value = haze;
  renderClouds_UNIFORMS.uSunDir.value.copy(sunDir).normalize();
  renderClouds_UNIFORMS.uSunColor.value.copy(sunColor);
  renderClouds_UNIFORMS.uSkyColor.value.copy(skyColor);
  renderClouds_UNIFORMS.uNightColor.value.copy(nightColor);
  renderClouds_UNIFORMS.uAir.value = 1 - space;
}
