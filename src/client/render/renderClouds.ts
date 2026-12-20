// @file Clouds: clusters of flattened spheres floating over the planet, drifting and casting shadows.
//
// Drawing only (they do not touch the rules): placed from a seed so every crew member sees the same sky.
// Each cloud is a row of flattened spheres (puffs; ranges in renderClouds.config.json). Normals are projected from a sphere around each cloud's
// center (not each puff's surface), so a cloud shades as one soft, flat mass. Its own small shader tints it by the light where the cloud is: sunlight (warm near sunset), sky
// color from below, dark at night. All clouds are one mesh (one draw call).
import * as THREE from 'three';
import config from './renderClouds.config.json';

export interface RenderCloudsLook {
  /** How many clouds (0 = clear sky). */
  count: number;
  /** Any integer: the same seed gives the same clouds. */
  seed: number;
  /** Height above the planet's radius (world units). */
  altitude: number;
  color: number;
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
interface RenderCloudsCloud {
  puffs: { r: number; at: THREE.Vector3 }[];
  center: THREE.Vector3;
  turn: THREE.Quaternion;
}

/** Degrees per second the cloud shell turns. */
const DRIFT = 0.6;
/** Sphere detail of each puff (2 = 320 triangles). */
const DETAIL = 2;

let group: THREE.Group | null = null;
let axis = new THREE.Vector3(0, 1, 0);

const uniforms = {
  uColor: { value: new THREE.Color(0xffffff) },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uSunColor: { value: new THREE.Color(0xfff4e0) },
  uSunsetColor: { value: new THREE.Color(0xff8a4a) },
  uSkyColor: { value: new THREE.Color(0x6fa8dc) },
  uNightColor: { value: new THREE.Color(0x0a0e1e) },
  /** 1 inside the air, 0 in the space view (no sky light, only the star). */
  uAir: { value: 1 },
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
uniform vec3 uColor;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSunsetColor;
uniform vec3 uSkyColor;
uniform vec3 uNightColor;
uniform float uAir;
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
  vec3 sky = mix(uNightColor * 2.5, uSkyColor, daylight) * uAir + vec3(0.12) * (1.0 - uAir);
  vec3 ambient = sky * (0.3 + 0.65 * daylight) * skyward * 1.6;
  vec3 light = sun * wrap + ambient;
  gl_FragColor = vec4(uColor * light * 0.42, uOpacity);
  #include <colorspace_fragment>
}
`;

/** Builds the clouds for a planet (replacing the previous ones). */
export function renderClouds_build(parent: THREE.Object3D, radius: number, look: RenderCloudsLook | null): void {
  if (group) {
    parent.remove(group);
    group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
  }
  group = null;
  if (!look || look.count <= 0) return;
  let seed = (Math.abs(look.seed) % 2147483646) + 1;
  const renderClouds_rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  uniforms.uColor.value.set(look.color);

  const c = renderClouds_CONFIG;
  // Each cloud: a row of flattened spheres (puffs).
  const clouds = Array.from({ length: look.count }, (): RenderCloudsCloud => {
    const size = c.size[0] + renderClouds_rand() * (c.size[1] - c.size[0]);
    const puffs = renderClouds_puffs(size, c.puffs[0] + Math.floor(renderClouds_rand() * (c.puffs[1] - c.puffs[0] + 1)), renderClouds_rand, c);
    const up = new THREE.Vector3(renderClouds_rand() * 2 - 1, renderClouds_rand() * 2 - 1, renderClouds_rand() * 2 - 1).normalize();
    const center = up.clone().multiplyScalar(radius + look.altitude + renderClouds_rand() * c.altitudeSpread);
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up)
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), renderClouds_rand() * Math.PI * 2));
    return { puffs, center, turn };
  });
  group = new THREE.Group();
  group.add(renderClouds_mesh(clouds, c));
  axis = new THREE.Vector3(renderClouds_rand() - 0.5, 1, renderClouds_rand() - 0.5).normalize();
  parent.add(group);
}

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

/** A cloud's puffs in a row, each a random size, height and offset. */
function renderClouds_puffs(size: number, count: number, rand: () => number, c: RenderCloudsConfig): RenderCloudsCloud['puffs'] {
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
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader }));
  mesh.castShadow = true;
  return mesh;
}

/** Gas puffs of an instanced mesh (renderGas) shaded like clouds: each puff's normals point away from `center` (an
 * instanced attribute: the middle of its plume, in the mesh's frame, whose origin is the planet's center). */
const gasVertexShader = /* glsl */ `
attribute vec3 center;
varying vec3 vNormal;
varying vec3 vUp;
void main() {
  vec3 local = (instanceMatrix * vec4(position, 1.0)).xyz;
  vNormal = normalize(mat3(modelMatrix) * (local - center));
  vec3 planet = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vUp = normalize((modelMatrix * vec4(center, 1.0)).xyz - planet);
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(local, 1.0);
}
`;

/** The cloud look for gas (same light, own color and see-through). */
export function renderClouds_gasMaterial(color: number, opacity: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity } },
    vertexShader: gasVertexShader, fragmentShader, transparent: true, depthWrite: false,
  });
}

/** Each frame: the clouds drift around the planet. */
export function renderClouds_update(dt: number): void {
  if (group) group.rotateOnAxis(axis, THREE.MathUtils.degToRad(DRIFT) * dt);
}

/** Each frame: the light the clouds take their tint from (world sun direction, sky colors; space = no air light). */
export function renderClouds_setLight(sunDir: THREE.Vector3, sunColor: THREE.Color, skyColor: THREE.Color, nightColor: THREE.Color, space: boolean): void {
  uniforms.uSunDir.value.copy(sunDir).normalize();
  uniforms.uSunColor.value.copy(sunColor);
  uniforms.uSkyColor.value.copy(skyColor);
  uniforms.uNightColor.value.copy(nightColor);
  uniforms.uAir.value = space ? 0 : 1;
}
