// @file Clouds: clusters of flattened spheres floating over the planet, drifting and casting shadows.
//
// Drawing only (they do not touch the rules): placed from a seed so every crew member sees the same sky.
// Each cloud is a row of 3-6 flattened spheres (puffs). Normals are projected from a sphere around each cloud's
// center (not each puff's surface), so a cloud shades as one soft, flat mass. Its own small shader tints it by the light where the cloud is: sunlight (warm near sunset), sky
// color from below, dark at night. All clouds are one mesh (one draw call).
import * as THREE from 'three';

export interface RenderCloudsLook {
  /** How many clouds (0 = clear sky). */
  count: number;
  /** Any integer: the same seed gives the same clouds. */
  seed: number;
  /** Height above the planet's radius (world units). */
  altitude: number;
  color: number;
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
  gl_FragColor = vec4(uColor * light * 0.42, 1.0);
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

  const sphere = new THREE.IcosahedronGeometry(1, DETAIL);
  const base = sphere.getAttribute('position');
  const perPuff = base.count;
  // Each cloud: a row of 3-6 flattened spheres (puffs), the same layout as the first clouds.
  const clouds = Array.from({ length: look.count }, () => {
    const size = 0.7 + renderClouds_rand() * 1.1;
    const count = 3 + Math.floor(renderClouds_rand() * 4);
    const puffs = Array.from({ length: count }, (_, k) => {
      const r = size * (0.45 + renderClouds_rand() * 0.4);
      const at = new THREE.Vector3((k - count / 2) * size * 0.55, renderClouds_rand() * size * 0.25, (renderClouds_rand() - 0.5) * size * 0.6);
      return { r, at };
    });
    const up = new THREE.Vector3(renderClouds_rand() * 2 - 1, renderClouds_rand() * 2 - 1, renderClouds_rand() * 2 - 1).normalize();
    const center = up.clone().multiplyScalar(radius + look.altitude + renderClouds_rand() * 1.5);
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up)
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), renderClouds_rand() * Math.PI * 2));
    return { puffs, center, turn };
  });
  const total = clouds.reduce((sum, c) => sum + c.puffs.length, 0) * perPuff;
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
        p.set(d.x * puff.r, d.y * puff.r * 0.6, d.z * puff.r).add(puff.at);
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
  group = new THREE.Group();
  group.add(mesh);
  axis = new THREE.Vector3(renderClouds_rand() - 0.5, 1, renderClouds_rand() - 0.5).normalize();
  parent.add(group);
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
